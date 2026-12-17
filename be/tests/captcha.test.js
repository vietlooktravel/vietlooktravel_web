import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { captchaService } from "../src/services/captcha.service.js";

/**
 * Captcha Cloudflare Turnstile: form công khai + đăng nhập CMS.
 * Không gọi Cloudflare thật: thay tạm verify() hoặc fetch.
 */
const app = createApp();
let ip = 0;
const nextIp = () => `10.77.0.${++ip}`;

const realVerify = captchaService.verify;
const realFetch = globalThis.fetch;
const realCaptcha = { ...env.captcha };
afterEach(() => {
  captchaService.verify = realVerify;
  globalThis.fetch = realFetch;
  Object.assign(env.captcha, realCaptcha);
});

describe("captcha — chặn trước khi xử lý", () => {
  it("form công khai: token sai → 400 CAPTCHA_FAILED, câu theo ngôn ngữ khách", async () => {
    captchaService.verify = async () => false;
    const res = await request(app)
      .post("/api/v1/enquiries")
      .set("X-Requested-With", "fetch")
      .set("X-Forwarded-For", nextIp())
      .send({ type: "contact", lang: "vi", name: "QA", email: "qa@example.com", consent: true });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "CAPTCHA_FAILED");
    assert.equal(res.body.error.message, "Vui lòng hoàn tất bước xác minh rồi gửi lại.");
  });

  it("đăng nhập CMS: token sai → 400 CAPTCHA_FAILED (tiếng Việt), không chạm tới kiểm tra mật khẩu", async () => {
    let seen;
    captchaService.verify = async (token) => ((seen = token), false);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("X-Requested-With", "fetch")
      .set("X-Forwarded-For", nextIp())
      .set("X-Captcha-Token", "tok-123")
      .send({ username: "qa-captcha", password: "whatever" });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "CAPTCHA_FAILED");
    assert.match(res.body.error.message, /xác minh bảo mật/);
    assert.equal(seen, "tok-123");
  });
});

describe("captchaService.verify", () => {
  it("chưa đặt TURNSTILE_SECRET_KEY → luôn cho qua (máy dev)", async () => {
    env.captcha.enabled = false;
    assert.equal(await captchaService.verify(undefined, "1.1.1.1"), true);
  });

  it("đã bật: thiếu token → từ chối, không gọi Cloudflare", async () => {
    Object.assign(env.captcha, { enabled: true, secret: "s" });
    let called = false;
    globalThis.fetch = async () => ((called = true), new Response("{}"));
    assert.equal(await captchaService.verify("", "1.1.1.1"), false);
    assert.equal(called, false);
  });

  it("đã bật: Cloudflare trả success → cho qua; lỗi mạng → từ chối", async () => {
    Object.assign(env.captcha, { enabled: true, secret: "s" });
    globalThis.fetch = async () => Response.json({ success: true });
    assert.equal(await captchaService.verify("tok", "1.1.1.1"), true);
    globalThis.fetch = async () => {
      throw new Error("down");
    };
    assert.equal(await captchaService.verify("tok", "1.1.1.1"), false);
  });
});
