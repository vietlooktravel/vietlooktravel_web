import { createApp } from "./app.js";
import { configureCloudinary } from "./config/cloudinary.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { ensureFirstAdmin } from "./services/admin-bootstrap.service.js";
import { scheduleDailySweep } from "./services/media-cleanup.service.js";
import { scheduleDailyReviewSync } from "./services/review-stats.service.js";
import { scheduleDailyTrashPurge } from "./services/trash.service.js";

/** Điểm khởi động: kết nối dịch vụ ngoài → mở cổng → tắt êm khi nhận tín hiệu dừng. */
async function bootstrap() {
  configureCloudinary();
  if (!env.captcha.enabled && env.isProd)
    logger.warn("TURNSTILE_SECRET_KEY chưa đặt — form công khai KHÔNG có captcha");
  if (!env.mail.enabled)
    logger.warn("RESEND_API_KEY chưa đặt — không gửi email thông báo (đơn vẫn lưu trong CMS)");
  if (env.demoLogin)
    logger.warn(
      `DEMO_LOGIN=true — AI CŨNG vào được CMS bằng tài khoản ${env.admin.username} không cần mật khẩu. Chỉ dùng cho bản demo!`,
    );
  if (env.isProd && !env.proxySecret)
    logger.warn(
      "PROXY_SECRET chưa đặt — API nhận request gọi thẳng, IP khách lấy theo TRUST_PROXY",
    );
  if (env.isProd && env.siteUrlNeedsSetup)
    logger.warn(
      `PUBLIC_SITE_URL chưa đặt đúng (đang là "${env.siteUrl}") — cần tên miền chính thức dạng https://…, nếu không link trong email, nút "Mở trong CMS" và trang quay về sau thanh toán 9Pay sẽ trỏ sai`,
    );
  await connectDatabase();
  await ensureFirstAdmin(); // tạo tài khoản admin đầu tiên từ .env nếu chưa có
  // dọn ảnh không dùng ~03:00 giờ VN mỗi ngày (bật mặc định ở production)
  if (env.cloudinary.enabled && env.cloudinary.dailyCleanup) scheduleDailySweep();
  // Thùng rác: xoá hẳn tour / bài viết / đơn đã xoá quá 30 ngày (~03:30 giờ VN mỗi ngày)
  scheduleDailyTrashPurge();
  // điểm & số lượt đánh giá Tripadvisor / Google ~06:00 giờ VN (chưa có khoá API → bỏ qua, dùng số nhập tay)
  if (env.reviews.daily) scheduleDailyReviewSync();

  const server = createApp().listen(env.port, () =>
    logger.info(`Vietlook API listening on http://localhost:${env.port}/api/v1 (${env.nodeEnv})`),
  );
  // Chống request treo / slowloris (keepAliveTimeout > 60s để tái sử dụng kết nối với proxy/Next.js)
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 60_000;

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} received - shutting down...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref(); // quá 10s thì buộc dừng
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

process.on("unhandledRejection", (err) => {
  logger.fatal({ err }, "Unhandled rejection");
  process.exit(1);
});
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception");
  process.exit(1);
});

bootstrap().catch((err) => {
  logger.fatal({ err }, "Startup failed");
  process.exit(1);
});
