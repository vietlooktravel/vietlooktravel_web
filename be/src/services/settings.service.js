import { env } from "../config/env.js";
import {
  destinationRepository,
  settingRepository,
  themeRepository,
  tourRepository,
} from "../repositories/content.repository.js";
import { afterSave as cleanupMedia } from "./media-cleanup.service.js";
import { uploadService } from "./upload.service.js";
import { ApiError } from "../utils/ApiError.js";
import { decryptSecret, encryptSecret, maskSecret } from "../utils/crypto.js";
import { SMALL_GROUP_DEFAULT } from "../utils/pricing.js";
import { CONTACT_KEY, emailCompany, mergeContact } from "../constants/contact.js";
import { actorName, assertFresh, revisionService } from "./revision.service.js";

const KEYS = {
  home: "home",
  notifications: "notifications",
  payment: "payment",
  tracking: "tracking",
  smallGroup: "smallGroup",
  contact: CONTACT_KEY,
};

/** % phụ thu nhóm nhỏ đã lưu → số nguyên 0–200; thiếu / sai → mặc định */
const pctOr = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 200 ? v : d);

const EMPTY_HOME = {
  banner: { slides: [] },
  featuredTours: [],
  longTours: [],
  homeThemes: [],
  featuredDestinations: [],
  copy: {},
  statValues: [],
  images: {},
  starLabels: [],
  hidden: {}, // khối đang tắt trên website: { reviews: true, … }
  seo: {}, // tiêu đề + mô tả trên Google theo ngôn ngữ (trống = câu mặc định của website)
};

/**
 * Chỉ giữ slug còn tồn tại. Mục đã bị xoá (hoặc dữ liệu cũ trước khi có đồng bộ đổi đường dẫn) → tự bỏ,
 * không chặn lưu: nhân viên không thấy mục đó trong ô chọn nên không tự gỡ được.
 */
async function existingSlugs(repo, slugs) {
  if (!slugs.length) return slugs;
  const found = new Set((await repo.findByIdents(slugs, { select: "slug" })).map((d) => d.slug));
  return slugs.filter((s) => found.has(s));
}

/** Các danh sách chọn ở trang chủ theo loại nội dung (đồng bộ khi đổi đường dẫn / xoá) */
export const HOME_REFS = Object.freeze({
  tour: ["featuredTours", "longTours"],
  theme: ["homeThemes"],
  destination: ["featuredDestinations"],
});

/** 3 mã 9Pay — đổi / xoá mã nào cũng phải xác nhận mật khẩu + ghi nhật ký (không kèm giá trị) */
export const PAYMENT_KEYS = ["merchantKey", "secretKey", "checksumKey"];

/** Thiếu bước xác nhận mật khẩu → không cho đổi mã (an toàn mặc định nếu nơi gọi quên truyền) */
const NO_REAUTH = async () => {
  throw ApiError.forbidden("Cần xác nhận mật khẩu trước khi đổi mã 9Pay");
};

/** Tỷ lệ đặt cọc (%) khi thanh toán online: 100 = trả đủ (mặc định) */
const depositOf = (v) => {
  const n = Number(v?.depositPercent);
  return Number.isInteger(n) && n >= 10 && n <= 100 ? n : 100;
};

/** Phí thanh toán online cộng vào số tiền khách trả qua 9Pay: % (0–10) + phí cố định (USD, 0–50); thiếu / sai → 0 */
const numIn = (v, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : 0;
};
export const FEE_MAX = Object.freeze({ percent: 10, fixedUsd: 50 });
const feeOf = (v) => ({
  feePercent: numIn(v?.feePercent, FEE_MAX.percent),
  feeFixedUsd: numIn(v?.feeFixedUsd, FEE_MAX.fixedUsd),
});

export const settingsService = {
  /* ----- Trang chủ: banner + tour nổi bật / dài ngày + chủ đề hiện ở trang chủ ----- */
  async getHome() {
    return { ...EMPTY_HOME, ...((await settingRepository.get(KEYS.home)) ?? {}) };
  },

  /** CMS: như getHome + lúc lưu gần nhất (updatedAt) — trình sửa gửi lại khi lưu để chống ghi đè */
  async getHomeAdmin() {
    const entry = await settingRepository.getEntry(KEYS.home);
    return { ...EMPTY_HOME, ...(entry?.value ?? {}), updatedAt: entry?.updatedAt ?? null };
  },

  /**
   * Lưu trang chủ; bản cũ được cất vào lịch sử phiên bản (khôi phục được).
   * @param {{ baseUpdatedAt?: string, reason?: "save" | "restore" }} [opts] baseUpdatedAt: lúc bản đang sửa
   *   được lưu — có người lưu sau đó → 409 CONTENT_CONFLICT, không ghi gì
   */
  async saveHome(input, actor, { baseUpdatedAt, reason = "save" } = {}) {
    const [featuredTours, longTours, homeThemes, featuredDestinations] = await Promise.all([
      existingSlugs(tourRepository, input.featuredTours),
      existingSlugs(tourRepository, input.longTours),
      existingSlugs(themeRepository, input.homeThemes),
      existingSlugs(destinationRepository, input.featuredDestinations),
    ]);
    const entry = await settingRepository.getEntry(KEYS.home);
    assertFresh(entry, baseUpdatedAt);
    const before = entry?.value ?? null;
    const data = { ...input, featuredTours, longTours, homeThemes, featuredDestinations };
    delete data.baseUpdatedAt;
    // không gửi cờ ẩn khối → giữ nguyên như lần lưu trước (khối đang tắt không tự bật lại)
    if (data.hidden === undefined) data.hidden = before?.hidden ?? {};
    // không gửi phần "Hiển thị trên Google" → giữ nguyên như lần lưu trước
    if (data.seo === undefined) data.seo = before?.seo ?? {};
    await revisionService.snapshot(
      KEYS.home,
      before && { data: before, savedAt: entry.updatedAt, savedBy: entry.updatedBy },
      data,
      { actor, reason },
    );
    await settingRepository.set(KEYS.home, data, actorName(actor));
    // Video nền đã chép từ Drive mà banner không còn dùng (kể cả trong lịch sử phiên bản) → xoá khỏi Cloudinary
    // (chạy nền, chỉ thư mục banner)
    const slideVideos = (home) =>
      (home?.banner?.slides ?? []).flatMap((s) => [s.video, s.videoMobile]);
    const kept = [...slideVideos(data), ...(await revisionService.homeVideos())].filter(Boolean);
    uploadService.deleteBannerVideos(slideVideos(before), { keep: kept });
    cleanupMedia(before, data); // ảnh slide bị thay / bỏ → dọn nền nếu không còn chỗ nào dùng
    return this.getHomeAdmin();
  },

  /**
   * Tour / chủ đề / điểm đến đổi đường dẫn (to = slug mới) hoặc bị xoá (to = null) → cập nhật các ô chọn
   * ở trang chủ, nếu không mục đó biến mất khỏi trang chủ.
   * @param {keyof typeof HOME_REFS} type
   */
  async renameHomeRef(type, from, to = null) {
    if (!from || from === to) return; // lưu mà không đổi đường dẫn → không cần đọc DB
    const home = await settingRepository.get(KEYS.home);
    if (!home) return;
    let changed = false;
    for (const field of HOME_REFS[type] ?? []) {
      if (!Array.isArray(home[field]) || !home[field].includes(from)) continue;
      home[field] = [...new Set(home[field].map((s) => (s === from ? to : s)).filter(Boolean))];
      changed = true;
    }
    if (changed) await settingRepository.set(KEYS.home, home, "system");
  },

  /* ----- Email nhận thông báo đơn / form ----- */
  async getNotifications() {
    const v = (await settingRepository.get(KEYS.notifications)) ?? {};
    return {
      recipients: v.recipients ?? [],
      replyTo: v.replyTo ?? "",
      sendCustomerConfirmation: v.sendCustomerConfirmation ?? true,
      mailConfigured: env.mail.enabled, // máy chủ đã có RESEND_API_KEY chưa
    };
  },

  /**
   * Người nhận thư báo đơn mới: CHỈ lấy từ CMS (Cài đặt → Email thông báo). Trống → không gửi thư cho công ty
   * (mailService bỏ qua, đơn đánh dấu "chưa gửi email") nhưng đơn vẫn lưu đủ trong CMS; Cài đặt + Tổng quan cảnh báo.
   */
  async recipients() {
    const { recipients } = await this.getNotifications();
    return recipients;
  },

  async saveNotifications(data, actor) {
    await settingRepository.set(KEYS.notifications, data, actor?.username);
    return this.getNotifications();
  },

  /* ----- Mã đo lường Google (GTM / GA4 / Google Ads) — website tự gắn theo mã nhập ở đây ----- */
  async getTracking() {
    const v = (await settingRepository.get(KEYS.tracking)) ?? {};
    return { gtmId: v.gtmId ?? "", ga4Id: v.ga4Id ?? "", adsId: v.adsId ?? "" };
  },

  async saveTracking(data, actor) {
    await settingRepository.set(KEYS.tracking, data, actor?.username);
    return this.getTracking();
  },

  /* ----- Thông tin liên hệ công ty (điện thoại, email, địa chỉ, mạng xã hội…) — website + email dùng chung ----- */
  /** Đủ mọi ô: ô chưa lưu = mặc định (đúng thông tin đang có trên website, constants/contact.js) */
  async getContact() {
    return mergeContact(await settingRepository.get(KEYS.contact));
  },

  async saveContact(data, actor) {
    await settingRepository.set(KEYS.contact, data, actor?.username);
    return this.getContact();
  },

  /** Thông tin công ty cho mẫu email — đọc lại mỗi lần gửi (sửa trong CMS áp dụng ngay); lỗi → mặc định */
  async emailCompany() {
    try {
      return emailCompany(await settingRepository.get(KEYS.contact));
    } catch {
      return emailCompany(null);
    }
  },

  /* ----- Phụ thu nhóm nhỏ: % cộng thêm khi đoàn ít khách — CHỈ tour chưa có bảng giá theo số khách ----- */
  async getSmallGroup() {
    const v = (await settingRepository.get(KEYS.smallGroup)) ?? {};
    const d = SMALL_GROUP_DEFAULT;
    return {
      enabled: v.enabled ?? d.enabled,
      one: pctOr(v.one, d.one),
      two: pctOr(v.two, d.two),
      threeFour: pctOr(v.threeFour, d.threeFour),
      fivePlus: pctOr(v.fivePlus, d.fivePlus),
    };
  },

  async saveSmallGroup(data, actor) {
    await settingRepository.set(KEYS.smallGroup, data, actor?.username);
    return this.getSmallGroup();
  },

  /* ----- 9Pay: chỉ admin; secret mã hoá AES-256-GCM, không bao giờ trả nguyên văn ra ngoài ----- */
  async getPayment() {
    const v = (await settingRepository.get(KEYS.payment)) ?? {};
    // lần đổi gần nhất của từng mã + người đổi (không kèm giá trị)
    const keyInfo = Object.fromEntries(
      PAYMENT_KEYS.map((k) => [k, { at: v.keys?.[k]?.at ?? null, by: v.keys?.[k]?.by ?? "" }]),
    );
    return {
      provider: "9pay",
      enabled: Boolean(v.enabled),
      environment: "production",
      merchantKey: v.merchantKey ?? "",
      accountName: v.accountName ?? "",
      secretKeySet: Boolean(v.secretKey),
      secretKeyMasked: maskSecret(decryptSecret(v.secretKey)),
      checksumKeySet: Boolean(v.checksumKey),
      checksumKeyMasked: maskSecret(decryptSecret(v.checksumKey)),
      depositPercent: depositOf(v),
      ...feeOf(v),
      // bật + đủ 3 mã → khách thấy bước thanh toán sau khi đặt tour
      ready: Boolean(v.enabled && v.merchantKey && v.secretKey && v.checksumKey),
      updatedAt: v.updatedAt ?? null,
      keyInfo,
    };
  },

  /**
   * Đổi tài khoản nhận tiền áp dụng ngay cho đơn mới (tài khoản cũ ngừng nhận vì key cũ bị ghi đè).
   * Ô secret để trống = giữ secret đã lưu; clearSecretKey / clearChecksumKey = xoá.
   * Đổi Merchant key hoặc đổi / xoá Secret / Checksum key → gọi opts.reauth() (xác nhận mật khẩu) trước khi ghi;
   * chỉ bật / tắt, đổi tên tài khoản, tỷ lệ cọc, phí thanh toán online thì không cần.
   * @param {{ reauth?: () => Promise<unknown> }} [opts]
   * @returns {Promise<{ data: object, keyChanges: { field: string, op: "replace" | "clear" }[] }>}
   */
  async savePayment(data, actor, { reauth = NO_REAUTH } = {}) {
    const prev = (await settingRepository.get(KEYS.payment)) ?? {};
    const now = new Date().toISOString();
    const keyChanges = [];
    const secret = (field, clear) => {
      const old = prev[field] ?? "";
      if (clear) {
        if (old) keyChanges.push({ field, op: "clear" });
        return "";
      }
      if (data[field] && data[field] !== decryptSecret(old)) {
        keyChanges.push({ field, op: "replace" });
        return encryptSecret(data[field]);
      }
      return old;
    };
    const next = {
      provider: "9pay",
      enabled: data.enabled,
      environment: "production",
      merchantKey: data.merchantKey,
      accountName: data.accountName,
      secretKey: secret("secretKey", data.clearSecretKey),
      checksumKey: secret("checksumKey", data.clearChecksumKey),
      depositPercent: data.depositPercent ?? depositOf(prev),
      feePercent: data.feePercent ?? feeOf(prev).feePercent,
      feeFixedUsd: data.feeFixedUsd ?? feeOf(prev).feeFixedUsd,
      updatedAt: now,
      keys: { ...prev.keys },
    };
    if (data.merchantKey !== (prev.merchantKey ?? ""))
      keyChanges.unshift({ field: "merchantKey", op: data.merchantKey ? "replace" : "clear" });
    for (const { field } of keyChanges) next.keys[field] = { at: now, by: actor?.username ?? "" };
    if (next.enabled && (!next.merchantKey || !next.secretKey || !next.checksumKey))
      throw ApiError.badRequest(
        "Cần đủ Merchant key, Secret key và Checksum key trước khi bật thanh toán",
      );
    if (keyChanges.length) await reauth(); // sai mật khẩu → ném lỗi, không ghi gì
    await settingRepository.set(KEYS.payment, next, actor?.username);
    return { data: await this.getPayment(), keyChanges };
  },

  /**
   * Dùng nội bộ (services/payment) — giải mã key, đọc lại MỖI lần dùng → đổi key trong CMS áp dụng ngay,
   * key cũ không còn được dùng để tạo link hay xác nhận kết quả.
   * enabled: admin đã bật. Kết quả 9Pay gửi về vẫn kiểm tra được khi đã tắt (giao dịch đang dở).
   */
  async paymentCredentials() {
    const v = (await settingRepository.get(KEYS.payment)) ?? {};
    return {
      enabled: Boolean(v.enabled),
      merchantKey: v.merchantKey ?? "",
      secretKey: decryptSecret(v.secretKey),
      checksumKey: decryptSecret(v.checksumKey),
      depositPercent: depositOf(v),
      ...feeOf(v),
    };
  },

  /** Kiểm tra nhanh cấu hình thanh toán công khai — không giải mã secretKey/checksumKey */
  async paymentPublicMeta() {
    const v = (await settingRepository.get(KEYS.payment)) ?? {};
    return {
      enabled: Boolean(v.enabled),
      hasCreds: Boolean(v.merchantKey && v.secretKey && v.checksumKey),
      depositPercent: depositOf(v),
      ...feeOf(v),
    };
  },
};
