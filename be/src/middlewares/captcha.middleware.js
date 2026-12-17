import { captchaService } from "../services/captcha.service.js";
import { ApiError } from "../utils/ApiError.js";
import { formLang, formMessage } from "../utils/form-messages.js";

/**
 * Bắt buộc captcha (Cloudflare Turnstile).
 * Frontend gửi token qua header `X-Captcha-Token` (hoặc body.captchaToken).
 * Chưa đặt TURNSTILE_SECRET_KEY → bỏ qua (form vẫn chạy).
 */
function captchaGuard(messageOf) {
  return async function (req, _res, next) {
    const token = req.get("x-captcha-token") ?? req.body?.captchaToken;
    if (await captchaService.verify(token, req.ip)) return next();
    const message = messageOf(req);
    next(
      new ApiError(400, message, {
        code: "CAPTCHA_FAILED",
        details: [{ field: "captcha", message }],
      }),
    );
  };
}

/**
 * Form công khai trên website (đặt tour, liên hệ, báo giá…):
 *   router.post("/enquiries", publicFormLimiter, requireCaptcha, validate(...), controller.create)
 * Website hiện thẳng câu lỗi cho khách → theo ngôn ngữ trang, không dùng chữ kỹ thuật.
 */
export const requireCaptcha = captchaGuard((req) => formMessage(formLang(req), "captcha"));

/** Đăng nhập CMS (chống dò mật khẩu tự động) — nhân viên dùng tiếng Việt. */
export const requireLoginCaptcha = captchaGuard(
  () => "Vui lòng hoàn tất bước xác minh bảo mật rồi đăng nhập lại.",
);
