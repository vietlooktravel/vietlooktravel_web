"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Captcha Cloudflare Turnstile cho form công khai + đăng nhập CMS (chống spam / dò mật khẩu).
 * - Luôn hiện ô xác minh, đặt ngay TRÊN nút gửi, rộng bằng các ô nhập của form (trông như một ô của form).
 * - Giữ sẵn chỗ đúng chiều cao ô Cloudflare (65px) ngay từ đầu → tải xong không làm form nhảy.
 * - Khung quá hẹp (< 300px, vd. điện thoại rất nhỏ) → dùng cỡ gọn của Cloudflare để không tràn khung.
 * - Token nằm trong ô ẩn `cf-turnstile-response` của form. Khi gửi, gọi `waitForCaptcha(form)` để chờ token
 *   (khách bấm gửi sớm hơn lúc Cloudflare kiểm tra xong vẫn gửi được, không báo lỗi oan).
 * Chưa đặt NEXT_PUBLIC_TURNSTILE_SITE_KEY → không hiện gì, form gửi như thường (máy dev).
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const MIN_FLEXIBLE = 300; // Cloudflare: cỡ "flexible" cần tối thiểu 300px

let loading = null;
let scriptFailed = false;
function loadScript() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  return (loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.defer = true;
    s.onload = resolve;
    s.onerror = () => {
      scriptFailed = true; // bị chặn (trình chặn quảng cáo, mạng) → không chờ token vô ích
      loading = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(s);
  }));
}

const widgetLang = (l) => (l.startsWith("zh") ? "zh-cn" : l.slice(0, 2));

export default function Captcha({ lang, className }) {
  const ref = useRef(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    let id;
    let cancelled = false;
    loadScript()
      .then(() => {
        const el = ref.current;
        if (cancelled || !el || !window.turnstile) return;
        const small = el.offsetWidth > 0 && el.offsetWidth < MIN_FLEXIBLE;
        setCompact(small);
        id = window.turnstile.render(el, {
          sitekey: SITE_KEY,
          appearance: "always",
          size: small ? "compact" : "flexible",
          theme: "light",
          "refresh-expired": "auto",
          language: widgetLang(lang || document.documentElement.lang || "en"),
          "error-callback": () => {
            el.setAttribute("data-failed", "1");
          },
          callback: () => el.removeAttribute("data-failed"),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (id !== undefined) window.turnstile?.remove(id);
    };
  }, [lang]);

  if (!SITE_KEY) return null;
  return (
    <div
      className={cn(
        "flex w-full justify-center",
        compact ? "min-h-[140px]" : "min-h-[65px]",
        className,
      )}
    >
      {/* Ô Cloudflare: cỡ "flexible" giãn đủ chiều ngang (như ô nhập); cỡ gọn thì căn giữa */}
      <div ref={ref} className={cn("cf-captcha", compact ? "w-auto" : "w-full")} />
    </div>
  );
}

const tokenIn = (formEl) =>
  formEl?.querySelector?.('.cf-captcha [name="cf-turnstile-response"]')?.value || "";

/**
 * Chờ token captcha của form (tối đa `timeout` ms; khách đang bấm xác minh thì chờ thêm).
 * Không bật captcha / script bị chặn / Cloudflare báo lỗi → trả "" ngay để máy chủ báo câu dễ hiểu.
 */
export async function waitForCaptcha(formEl, timeout = 45_000) {
  if (!SITE_KEY || typeof window === "undefined") return "";
  const box = formEl?.querySelector?.(".cf-captcha");
  if (!box) return "";
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const token = tokenIn(formEl);
    if (token) return token;
    if (scriptFailed || box.hasAttribute("data-failed")) return "";
    await new Promise((r) => setTimeout(r, 150));
  }
  return "";
}

/** Đặt lại captcha sau mỗi lần gửi (token chỉ dùng được 1 lần) */
export function resetCaptcha(formEl) {
  const el = formEl?.querySelector?.(".cf-captcha");
  if (el && window.turnstile) {
    el.removeAttribute("data-failed");
    window.turnstile.reset(el);
  }
}
