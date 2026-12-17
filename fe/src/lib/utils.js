import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Gộp className có điều kiện và xử lý xung đột class Tailwind. */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Chuẩn hoá chữ để tìm kiếm: bỏ dấu tiếng Việt (đ → d), chữ thường, bỏ khoảng trắng & ký tự phân cách
 * → "ha noi" = "Hà Nội" = "hanoi". Dùng chung cho tìm tour trên website và các ô tìm trong CMS
 * (backend có bản tương ứng ở be/src/utils/search.js).
 */
export const foldSearch = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9一-鿿]+/g, "");

/**
 * Giá hiển thị bằng USD (khách quốc tế): 1120 → "1,120 USD" — ghi chữ "USD", không dùng ký hiệu "$"
 * (khách yêu cầu). cents: giữ tối đa 2 số lẻ (số tiền thanh toán, phí) — mặc định làm tròn tới đô.
 */
export function formatUSD(value, { cents = false } = {}) {
  if (value == null || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: cents ? 2 : 0 }).format(n);
  return `${num}\u00a0USD`;
}

/**
 * Chữ có giá ghi bằng ký hiệu "$" (nội dung chép từ website cũ) → ghi "USD":
 * "$40" / "40$" / "US$ 40" → "40 USD"; "$70–90" → "70–90 USD"; "$95 USD" → "95 USD".
 * Không có "$" → trả nguyên văn. Dùng khi HIỂN THỊ (bảng giá…); dữ liệu gốc sửa bằng công cụ quét riêng.
 */
const NUM = String.raw`\d(?:[\d.,]*\d)?`;
const USD_BEFORE = new RegExp(
  String.raw`(?:US)?\$\s?(${NUM})(?:(\s?[–-]\s?)(?:US)?\$?\s?(${NUM}))?(?:\s?USD\b)?`,
  "g",
);
const USD_AFTER = new RegExp(String.raw`(${NUM})\s?\$(?![\d{])`, "g");
export function usdText(s) {
  if (typeof s !== "string" || !s.includes("$")) return s;
  return s
    .replace(USD_BEFORE, (_, a, dash, b) => `${a}${b ? `${dash}${b}` : ""}\u00a0USD`)
    .replace(USD_AFTER, "$1\u00a0USD");
}

/* Định dạng ngày: dùng lib/dates.js (theo ngôn ngữ: en mm/dd/yyyy · vi dd/mm/yyyy · zh yyyy年m月d日). */

export function slugify(text) {
  return String(text)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
