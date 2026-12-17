import {
  articleRepository,
  authorRepository,
  carAreaRepository,
  carRepository,
  categoryRepository,
  destinationRepository,
  fastTrackRepository,
  pageRepository,
  reviewRepository,
  themeRepository,
  tourRepository,
  visaTypeRepository,
} from "../repositories/content.repository.js";
import { trusted } from "../repositories/base.repository.js";
import { PAGE_KEYS } from "../constants/content.js";
import { ApiError } from "../utils/ApiError.js";
import { settingsService } from "./settings.service.js";

/**
 * Dữ liệu công khai cho website (Next.js đọc ở server, cache theo thẻ — CMS lưu xong website cập nhật ngay).
 * Chỉ trả nội dung ĐANG HIỂN THỊ; không trả trường nội bộ (ghi chú, người sửa…).
 */
const PUBLIC_OMIT = "-__v -createdAt";
const LANGS = ["en", "zh", "vi"];

/** Thẻ tour gọn cho danh sách / bộ lọc (không gồm lịch trình, bảng giá…) */
function tourCard(t) {
  const pick = (k, map = (v) => v) =>
    Object.fromEntries(LANGS.map((l) => [l, map(t.content?.[l]?.[k])]));
  return {
    slug: t.slug,
    code: t.code,
    days: t.days,
    nights: t.nights,
    halfDay: t.halfDay,
    regions: t.regions,
    destinations: t.destinations,
    themes: t.themes,
    cruise: t.cruise,
    tourType: t.tourType ?? "private",
    price: t.price,
    originalPrice: t.originalPrice,
    image: t.image,
    rank: t.rank,
    featured: t.featured,
    featuredLong: t.featuredLong,
    labels: t.labels ?? [], // nhãn "Bán chạy" / "Độc quyền" trên thẻ tour
    departure: t.departure,
    // dùng để tự chọn "Tour nổi bật" / "Hành trình dài ngày" trang chủ (fe/src/lib/tour-picks.js)
    photos: t.photoCount ?? 0,
    reviewCount: t.reviewCount ?? 0,
    rating: t.reviewCount ? Math.round(t.ratingAvg * 10) / 10 : null,
    title: pick("title", (v) => v ?? ""),
    summary: pick("summary", (v) => v ?? ""),
    route: pick("route", (v) => (v ?? []).slice(0, 8)),
    updatedAt: t.updatedAt,
  };
}

// photoCount / reviewCount / ratingAvg tính sẵn trong DB (tourRepository.listCards)
const CARD_FIELDS =
  "slug code days nights halfDay regions destinations themes cruise tourType price originalPrice image rank featured featuredLong labels departure updatedAt content.en.title content.zh.title content.vi.title content.en.summary content.zh.summary content.vi.summary content.en.route content.zh.route content.vi.route".split(
    " ",
  );

export const publicService = {
  async tours() {
    const list = await tourRepository.listCards(CARD_FIELDS, { rank: 1, createdAt: -1 });
    return list.map(tourCard);
  },

  async tour(slug) {
    const t = await tourRepository.findBySlugOrOld(slug);
    if (!t || !t.isActive) throw ApiError.notFound("Tour not found");
    const { _id, __v, sourceUrl, ...rest } = t; // eslint-disable-line no-unused-vars
    return rest;
  },

  async destinations() {
    return destinationRepository.listActive({ select: "-__v -createdAt -keywords" });
  },

  async themes() {
    return themeRepository.listActive({ select: PUBLIC_OMIT });
  },

  async articles() {
    // danh sách không kèm nội dung bài (nhẹ) — nội dung lấy ở trang chi tiết
    return articleRepository.listActive({
      sort: { publishedAt: -1 },
      select: "slug title excerpt image category author destination month publishedAt updatedAt",
    });
  },

  async article(slug) {
    const a = await articleRepository.findBySlugOrOld(slug);
    if (!a || !a.isActive) throw ApiError.notFound("Article not found");
    const { _id, __v, sourceUrl, ...rest } = a; // eslint-disable-line no-unused-vars
    return rest;
  },

  async taxonomy() {
    const [categories, authors] = await Promise.all([
      categoryRepository.listActive({ select: PUBLIC_OMIT }),
      authorRepository.listActive({ select: PUBLIC_OMIT }),
    ]);
    return { categories, authors };
  },

  async services() {
    const [cars, carAreas, visaTypes, fastTrack] = await Promise.all([
      carRepository.listActive({ select: PUBLIC_OMIT }),
      carAreaRepository.listActive({ select: PUBLIC_OMIT }),
      visaTypeRepository.listActive({ select: PUBLIC_OMIT }),
      fastTrackRepository.listActive({ select: PUBLIC_OMIT }),
    ]);
    return { cars, carAreas, visaTypes, fastTrack };
  },

  async pages() {
    return pageRepository.listActive({
      sort: { key: 1 },
      select: "-__v -createdAt -updatedBy",
      filter: { key: trusted({ $in: PAGE_KEYS }) },
    });
  },

  /** Đánh giá khách đang hiện, theo thứ tự trong CMS (website lọc theo trang qua showOn) */
  async reviews() {
    const list = await reviewRepository.listActive({
      sort: { order: 1, createdAt: 1 },
      select: "name title text rating source url date trip photo language showOn",
    });
    return list.map(({ _id, trip, ...r }) => ({
      id: String(_id),
      ...r,
      trip: Object.fromEntries(LANGS.map((l) => [l, trip?.[l] ?? ""])),
    }));
  },

  async home() {
    return settingsService.getHome();
  },

  /**
   * Slug hợp lệ của mọi trang động (website kiểm tra 404 thật & chuyển hướng slug cũ → slug mới).
   * tour / bài viết kèm slug cũ (old) khi CMS đổi đường dẫn.
   */
  async slugs() {
    const [tours, tourRedirects, articles, destinations, themes, categories, authors, pages] =
      await Promise.all([
        tourRepository.listActive({ select: "slug oldSlugs", sort: { _id: 1 } }),
        // Tour đã ẩn + chọn "chuyển về trang chủ" → website trả 301 thay vì 404
        tourRepository.find(
          { isActive: false, redirectTo: "/" },
          { select: "slug oldSlugs redirectTo", sort: { _id: 1 } },
        ),
        articleRepository.listActive({ select: "slug oldSlugs", sort: { _id: 1 } }),
        destinationRepository.listActive({ select: "slug" }),
        themeRepository.listActive({ select: "slug" }),
        categoryRepository.listActive({ select: "slug" }),
        authorRepository.listActive({ select: "slug" }),
        pageRepository.listActive({ select: "key", filter: { key: trusted({ $in: PAGE_KEYS }) } }),
      ]);
    const withOld = (l) => l.map((d) => ({ slug: d.slug, old: d.oldSlugs ?? [] }));
    const plain = (l) => l.map((d) => d.slug);
    return {
      tours: withOld(tours),
      tourRedirects: tourRedirects.map((d) => ({
        slug: d.slug,
        old: d.oldSlugs ?? [],
        to: d.redirectTo,
      })),
      articles: withOld(articles),
      destinations: plain(destinations),
      themes: plain(themes),
      categories: plain(categories),
      authors: plain(authors),
      policies: pages.map((p) => p.key).filter((k) => k !== "about"),
    };
  },
};
