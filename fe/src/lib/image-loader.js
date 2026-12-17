/**
 * Loader ảnh cho next/image — KHÔNG dùng bộ tối ưu ảnh của Vercel (/_next/image) để tránh hết hạn mức.
 * Mọi ảnh tải THẲNG từ CDN Cloudinary, Cloudinary tự đổi kích thước + định dạng (AVIF/WebP) + nén:
 *   - Ảnh upload trong CMS (URL res.cloudinary.com/…/image/upload/…) → chèn tham số biến đổi.
 *   - Ảnh có sẵn trong /public/images/… → đã đưa lên Cloudinary bằng `npm run images:upload` (be/) với public_id
 *     theo đúng đường dẫn file → đổi sang URL Cloudinary bằng quy tắc cố định (sitePublicId), không cần bảng tra.
 *   - SVG, poster video, ảnh ngoài (YouTube…) → giữ nguyên.
 * Tên cloud là thông tin công khai (có sẵn trong mọi URL ảnh).
 */
const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "zkvwftc9";
const FOLDER = process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER || "vietlook";
const UPLOAD = "/image/upload/";
const BASE = `https://res.cloudinary.com/${CLOUD}${UPLOAD}`;
const RASTER = /^\/images\/.+\.(jpe?g|png|webp|avif|gif)$/i;

/** PHẢI giống sitePublicId trong be/scripts/upload-site-images.js */
export const sitePublicId = (webPath) =>
  `${FOLDER}/site/${webPath
    .replace(/^\//, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^A-Za-z0-9/_-]/g, "_")}`;

export const isCloudinary = (src) =>
  typeof src === "string" && src.startsWith("https://res.cloudinary.com/") && src.includes(UPLOAD);

/** Chuỗi biến đổi: f_auto (AVIF/WebP), chất lượng, thu nhỏ đúng bề ngang cần (không phóng to) */
const transform = (width, quality) => {
  const q = quality && quality > 75 ? `q_${quality}` : quality && quality <= 65 ? "q_auto:eco" : "q_auto";
  return `f_auto,${q},c_limit,w_${width}`;
};

/**
 * Logo Vietlook in chìm (góc dưới phải, ~12% bề ngang ảnh, mờ 70%) — CHỈ cho ảnh hành trình / album tour.
 * Logo trắng: /public/images/logo/vietlook-watermark.png, đã đưa lên Cloudinary bằng `npm run images:upload` (be/)
 * → public_id theo sitePublicId, trong lớp phủ Cloudinary viết "/" thành ":".
 */
const WATERMARK_ID = sitePublicId("/images/logo/vietlook-watermark.png").replaceAll("/", ":");
const WATERMARK = `l_${WATERMARK_ID},fl_relative,w_0.12,o_70/fl_layer_apply,g_south_east,x_0.025,y_0.035`;

/**
 * URL ảnh đã tối ưu (dùng được cả ngoài next/image: CSS background, <img> trong HTML bài viết…).
 * opts.watermark: thêm logo Vietlook in chìm (ảnh hành trình / album tour — không dùng cho ảnh bìa, thẻ tour, logo).
 */
export function cdnImage(src, width = 1600, quality, { watermark = false } = {}) {
  if (!src || typeof src !== "string") return src;
  const t = `${transform(width, quality)}${watermark ? `/${WATERMARK}` : ""}`;
  if (isCloudinary(src)) {
    if (/\/image\/upload\/(f_|q_|c_|w_|l_)/.test(src)) return src; // đã có tham số
    return src.replace(UPLOAD, `${UPLOAD}${t}/`);
  }
  const path = src.split("?")[0];
  if (RASTER.test(path))
    // v1/: public_id có đoạn dạng "v2" (vd. /images/tours/v2/…) sẽ bị Cloudinary hiểu nhầm là số phiên bản → ghi rõ phiên bản
    return `${BASE}${t}/v1/${encodeURI(sitePublicId(path))}`;
  return src;
}

/** Loader cho next/image có logo in chìm: <Image loader={watermarkLoader} …> (chỉ trong client component) */
export function watermarkLoader({ src, width, quality }) {
  const out = cdnImage(src, width, quality, { watermark: true });
  return out === src ? `${src}${src.includes("?") ? "&" : "?"}w=${width}` : out;
}

/**
 * HTML hành trình (từ CMS): ảnh Cloudinary trong <img src="…"> → bản thu nhỏ vừa khung + logo in chìm.
 * Ảnh ngoài / SVG giữ nguyên. Không có ảnh → trả nguyên văn.
 */
export function watermarkHtml(html, width = 1200) {
  if (!html || typeof html !== "string" || !html.includes("<img")) return html;
  return html.replace(/(<img\b[^>]*?\ssrc=)(["'])(.*?)\2/gi, (m, pre, q, url) => {
    const raw = url.replace(/&amp;/g, "&");
    const out = cdnImage(raw, width, undefined, { watermark: true });
    return out === raw ? m : `${pre}${q}${out}${q}`;
  });
}

export default function imageLoader({ src, width, quality }) {
  const out = cdnImage(src, width, quality);
  // ảnh không qua Cloudinary (svg, ảnh ngoài): gắn w để Next không cảnh báo loader bỏ qua bề ngang
  return out === src ? `${src}${src.includes("?") ? "&" : "?"}w=${width}` : out;
}
