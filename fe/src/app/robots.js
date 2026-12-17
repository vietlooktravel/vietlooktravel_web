import { siteConfig } from "@/constants/site";

// Không ghi /admin, /login vào đây: robots.txt ai cũng đọc được → không "chỉ đường" tới khu quản trị.
// Các trang đó đã gửi X-Robots-Tag: noindex, nofollow và không có trong sitemap.
const HEAVY_BOTS = [
  "AhrefsBot",
  "SemrushBot",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
  "DataForSeoBot",
  "PetalBot",
  "Bytespider",
  "CCBot",
  "serpstatbot",
  "Barkrowler",
];

export default function robots() {
  // Tên miền tạm / bản preview (xem siteConfig.allowIndexing): chặn toàn bộ, không khai báo sitemap
  // (sitemap chứa link của tên miền đang chạy thử — không muốn Google thu thập).
  if (!siteConfig.allowIndexing) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/"] },
      // Bot SEO / cào dữ liệu quét hàng nghìn trang liên tục mà không đem khách: chặn để đỡ tốn tài nguyên
      // (Google, Bing và trợ lý AI tìm kiếm vẫn được thu thập bình thường).
      { userAgent: HEAVY_BOTS, disallow: "/" },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
