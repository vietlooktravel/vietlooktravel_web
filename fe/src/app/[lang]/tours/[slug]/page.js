import { Suspense } from "react";
import PageSkeleton from "@/components/ui/PageSkeleton";
import { notFound } from "next/navigation";
import {
  Accessibility,
  BedDouble,
  CarFront,
  Check,
  Clock,
  Coffee,
  Compass,
  Ear,
  Flag,
  Headphones,
  MapPin,
  MessageCircle,
  Plane,
  Soup,
  UserRound,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { getDictionary } from "@/i18n/dictionaries";
import { fill, href, locales, lp, tr } from "@/i18n/config";
import { cardLabels } from "@/lib/labels";
import { cn, formatUSD } from "@/lib/utils";
import { watermarkHtml } from "@/lib/image-loader";
import { subgrid } from "@/lib/subgrid";
import { formatCount, formatScore } from "@/lib/review-stats";
import { fmtDayChip, fmtMonthYear } from "@/lib/dates";
import { JsonLd, pageMetadata, notFoundMetadata, seoField, tourLangs } from "@/lib/seo";
import { siteConfig } from "@/constants/site";
import { Breadcrumbs, Container, SectionHeading, Stars } from "@/components/ui";
import TourCard from "@/components/tours/TourCard";
import TourGallery from "@/components/tours/TourGallery";
import StickyTabs from "@/components/tours/StickyTabs";
import BookingWidget from "@/components/tours/BookingWidget";
import TourSide from "@/components/tours/TourSide";
import { PriceTables, PricingGrid, hasStructuredPricing } from "@/components/tours/PriceTable";
import MobileBookBar from "@/components/tours/MobileBookBar";
import VideoEmbed from "@/components/ui/VideoEmbed";
import { parseVideo } from "@/lib/video";
import { GoogleIcon, TripAdvisorIcon, WeChatIcon, WhatsAppIcon } from "@/components/ui/BrandIcons";
import {
  getCatalog,
  getContactInfo,
  getPaymentConfig,
  getSmallGroup,
  getTour,
  tourText,
} from "@/lib/catalog";
import { getPageText } from "@/lib/page-copy/server";

/**
 * Dựng sẵn lúc build CHỈ các tour quan trọng (nổi bật + dài ngày ở trang chủ + 40 tour đầu danh sách) × 3 ngôn ngữ
 * — dựng sẵn cả ~315 tour × 3 làm mỗi lần deploy mất ~10 phút. Tour còn lại: lượt xem đầu hiện khung trang ngay
 * rồi tự dựng & lưu vào bộ nhớ đệm (ISR + Partial Prefetching), các lượt sau mở nhanh như trang dựng sẵn.
 */
const PRERENDER_TOURS = 40;
export async function generateStaticParams() {
  const { allTours, featuredTours, longTours } = await getCatalog();
  const slugs = [
    ...new Set([
      ...featuredTours().map((t) => t.slug),
      ...longTours().map((t) => t.slug),
      ...allTours.slice(0, PRERENDER_TOURS).map((t) => t.slug),
    ]),
  ];
  return locales.flatMap((lang) => slugs.map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }) {
  const { lang, slug } = await params;
  const tour = await getTour(slug);
  if (!tour) return notFoundMetadata();
  const tx = tourText(tour, lang);
  const title = tr(tour.title, lang);
  const meta = pageMetadata({
    lang,
    path: `/tours/${slug}`,
    title: seoField(tour.seo, lang, "title") || title,
    description:
      seoField(tour.seo, lang, "description") ||
      tourDescription(tour, tx, lang, (await getCatalog()).toCard),
    image: tour.image,
    langs: tourLangs(tour),
  });
  return meta;
}

/**
 * Description cho Google: dùng phần tóm tắt nếu đủ ý; nếu tóm tắt quá ngắn hoặc chỉ là dòng giờ giấc
 * ("Departure time: 12:30…") thì ghép từ dữ liệu thật của tour: số ngày, điểm đến, điểm nổi bật.
 */
function tourDescription(tour, tx, lang, toCard) {
  const summary = String(tx.summary || "").trim();
  const weak =
    summary.length < 80 || /^(\d{1,2}[:h.]\d{2}|departure|check-in|出发|\d{1,2}：)/i.test(summary);
  if (!weak) return summary;
  const card = toCard(tour, lang);
  const dest = card.destinationNames.slice(0, 4);
  // Bỏ các dòng chỉ là tiêu đề mục (vd. "Course Information")
  const hl = (tx.highlights || []).filter((h) => h.length >= 20 && !/[:：]$/.test(h)).slice(0, 2);
  if (lang === "zh") {
    return `${tx.title}——${tour.days > 1 ? `${tour.days}天` : "一日"}私人线路${
      dest.length ? `，途经${dest.join("、")}` : ""
    }。${hl.length ? `${hl.join("；")}。` : ""}由 Vietlook Travel 本地地接社安排。`;
  }
  if (lang === "vi") {
    return `${tx.title} – tour riêng ${tour.days > 1 ? `${tour.days} ngày` : "1 ngày"}${
      dest.length ? ` tại ${dest.join(", ")}` : ""
    }. ${hl.length ? `${hl.join("; ")}. ` : ""}Do Vietlook Travel – công ty lữ hành địa phương từ năm 2009 – tổ chức.`;
  }
  return `${tx.title} – ${tour.days > 1 ? `${tour.days}-day` : "1-day"} private tour${
    dest.length ? ` in ${dest.join(", ")}` : ""
  }. ${hl.length ? `${hl.join("; ")}. ` : ""}Arranged by Vietlook Travel, local tour operator since 2009.`;
}

function Card({ id, eyebrow, title, children }) {
  return (
    <section
      id={id}
      className="scroll-mt-40 rounded-2xl bg-white p-6 shadow-[0_2px_20px_-10px_rgba(15,62,95,0.25)] ring-1 ring-border sm:p-8"
    >
      <p className="text-xs font-bold tracking-[0.18em] text-clay-600 uppercase">{eyebrow}</p>
      <h2 className="mt-2 mb-6 text-3xl font-bold tracking-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

// Nhãn cho các mục theo "Mẫu thông tin tour": loại tour, bữa ăn, nghỉ đêm, lịch khởi hành theo thứ
const TOUR_L = {
  group: { en: "Shared group tour", zh: "拼团游", vi: "Tour ghép đoàn" },
  groupSub: { en: "Join other travellers", zh: "与其他旅客同行", vi: "Đi cùng các khách khác" },
  meals: { en: "Meals", zh: "餐食", vi: "Bữa ăn" },
  B: { en: "Breakfast", zh: "早餐", vi: "Sáng" },
  L: { en: "Lunch", zh: "午餐", vi: "Trưa" },
  D: { en: "Dinner", zh: "晚餐", vi: "Tối" },
  overnight: { en: "Overnight", zh: "住宿", vi: "Nghỉ đêm" },
  every: { en: "Every", zh: "每", vi: "Thứ" },
  groupDaily: {
    en: "Shared group tour – join on any day.",
    zh: "拼团游——每天均可加入。",
    vi: "Tour ghép đoàn – khởi hành mỗi ngày.",
  },
  fixedNote: {
    en: "Pick one of these departures when you book – a private start date is available on request.",
    zh: "预订时请选择以上出发日期；如需其他日期可单独咨询。",
    vi: "Chọn một ngày khởi hành ở trên khi đặt – muốn đi ngày khác vui lòng liên hệ.",
  },
};
const WEEKDAY_LOCALE = { en: "en-GB", zh: "zh-CN", vi: "vi-VN" };
/** 0 = Chủ nhật … 6 = Thứ bảy → tên thứ theo ngôn ngữ */
const weekdayName = (n, lang) =>
  new Intl.DateTimeFormat(WEEKDAY_LOCALE[lang] ?? "en-GB", { weekday: "long" }).format(
    new Date(Date.UTC(2024, 0, 7 + n)),
  );

// Bảng "Tóm tắt lịch trình": biểu tượng cho bữa ăn & người đi kèm (nhãn chữ lấy từ từ điển / TOUR_L)
const MEAL_ICON = { B: Coffee, L: UtensilsCrossed, D: Soup };
const SUPPORT_ICON = { "guide-car": Flag, driver: CarFront, guide: UserRound, none: Compass };
/** Tiêu đề ngày kiểu cũ "Đồng Văn (B, L, D)" / "(ĂN SÁNG, TRƯA, TỐI)" / "（含早、午、晚餐）": đã có cột / nhãn
 *  bữa ăn → bỏ phần ghi bữa ăn lặp lại ở cuối (chỉ khi ngày đó có nhập bữa ăn, để không mất thông tin) */
const MEAL_SUFFIX = [
  /\s*\((?:\s*[BLD]\s*[,/&]?)+\)\s*$/,
  /\s*\(\s*(?:ăn\s*)?(?:(?:sáng|trưa|chiều|tối)\s*[,/&-]?\s*)+\)\s*$/iu,
  /\s*[（(]\s*含?\s*[早午晚餐、,，及和\s]+[）)]\s*$/u,
];
const stripMealCodes = (title, meals) =>
  meals?.length ? MEAL_SUFFIX.reduce((s, re) => s.replace(re, ""), title) : title;

const dayTag =
  "inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 ring-1 ring-border/70";
function SupportIcon({ support }) {
  const Icon = SUPPORT_ICON[support];
  return Icon ? <Icon className="size-3.5 shrink-0 text-brand-600" aria-hidden /> : null;
}

/** Bữa ăn dạng chữ có biểu tượng nhỏ: "☕ Breakfast  🍴 Lunch" */
function MealList({ meals, lang, className }) {
  return (
    <span className={cn("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {meals.map((m) => {
        const Icon = MEAL_ICON[m];
        return (
          <span key={m} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Icon className="size-3.5 shrink-0 text-brand-600" aria-hidden />
            {tr(TOUR_L[m], lang)}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Bảng tóm tắt lịch trình (Ngày | Lịch trình | Đi kèm | Bữa ăn | Nghỉ đêm) ở đầu mục Lịch trình.
 * Cột nào không ngày nào có dữ liệu → ẩn cả cột. Khung hẹp (điện thoại, cột trái màn hình vừa) → các dòng
 * xếp chồng gọn; chỉ đổi thành bảng khi CHÍNH khung đủ rộng (container query), không theo bề rộng màn hình.
 */
function ItineraryGlance({ days, lang, t, c }) {
  const has = {
    support: days.some((d) => d.support),
    meals: days.some((d) => d.meals?.length),
    stay: days.some((d) => d.overnight),
  };
  const cols = 2 + has.support + has.meals + has.stay;
  const dayLabel = (d) => (lang === "zh" ? `第${d.day}天` : `${c.day} ${d.day}`);
  const supportLabel = (d) => (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <SupportIcon support={d.support} />
      {t.support[d.support]}
    </span>
  );
  const empty = <span className="text-muted/70">—</span>;
  const dayChip =
    "grid h-6 w-[4.5rem] shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold whitespace-nowrap text-brand-700 capitalize tabular-nums";
  return (
    <div className="@container">
      {/* Bảng (khung đủ rộng) */}
      <table
        className={cn(
          "hidden w-full border-separate border-spacing-0 overflow-hidden rounded-xl text-left text-sm ring-1 ring-border",
          cols >= 5 ? "@2xl:table" : "@xl:table",
        )}
      >
        <thead>
          <tr className="bg-surface text-xs font-bold tracking-wide whitespace-nowrap text-brand-700 uppercase">
            <th scope="col" className="w-[6.25rem] px-4 py-3 text-center">
              {t.colDay}
            </th>
            <th scope="col" className="px-3 py-3">
              {t.colItinerary}
            </th>
            {has.support && (
              <th scope="col" className="px-3 py-3 text-center">
                {t.colSupport}
              </th>
            )}
            {has.meals && (
              <th scope="col" className="px-3 py-3 text-center">
                {t.colMeals}
              </th>
            )}
            {has.stay && (
              <th scope="col" className="px-3 py-3 pr-4 text-center">
                {t.colStay}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={i} className="align-top [&>*]:border-t [&>*]:border-border">
              <td className="px-4 py-3">
                <span className={cn(dayChip, "mx-auto")}>{dayLabel(d)}</span>
              </td>
              <th scope="row" className="px-3 py-3 leading-snug font-semibold text-ink">
                {stripMealCodes(d.title, d.meals) || empty}
              </th>
              {has.support && (
                <td className="px-3 py-3 text-center text-ink/85">
                  {d.support ? supportLabel(d) : empty}
                </td>
              )}
              {has.meals && (
                <td className="px-3 py-3 text-center text-ink/85">
                  {/* mỗi bữa 1 dòng, căn giữa ngay dưới tên cột */}
                  {d.meals?.length ? (
                    <MealList
                      meals={d.meals}
                      lang={lang}
                      className="flex-col flex-nowrap items-center"
                    />
                  ) : (
                    empty
                  )}
                </td>
              )}
              {has.stay && (
                <td className="min-w-[8.5rem] px-3 py-3 pr-4 text-center text-ink/85">
                  {d.overnight ? (
                    <span className="inline-flex items-start gap-1.5 text-left">
                      <BedDouble className="mt-0.5 size-3.5 shrink-0 text-brand-600" aria-hidden />
                      {d.overnight}
                    </span>
                  ) : (
                    empty
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {/* Dòng xếp chồng (khung hẹp) — chỉ hiện mục có dữ liệu */}
      <ol
        className={cn(
          "divide-y divide-border overflow-hidden rounded-xl ring-1 ring-border",
          cols >= 5 ? "@2xl:hidden" : "@xl:hidden",
        )}
      >
        {days.map((d, i) => (
          <li key={i} className="flex items-start gap-3 px-3.5 py-3">
            <span className={cn(dayChip, "mt-0.5")}>{dayLabel(d)}</span>
            <div className="min-w-0 flex-1">
              <p className="leading-snug font-semibold text-ink">
                {stripMealCodes(d.title, d.meals)}
              </p>
              {(d.support || d.meals?.length > 0 || d.overnight) && (
                <dl className="mt-1.5 space-y-1 text-[0.85rem] text-ink/80">
                  {d.support && (
                    <div className="flex gap-1.5">
                      <dt className="sr-only">{t.colSupport}</dt>
                      <dd>{supportLabel(d)}</dd>
                    </div>
                  )}
                  {d.meals?.length > 0 && (
                    <div className="flex gap-1.5">
                      <dt className="sr-only">{t.colMeals}</dt>
                      <dd>
                        <MealList meals={d.meals} lang={lang} />
                      </dd>
                    </div>
                  )}
                  {d.overnight && (
                    <div className="flex gap-1.5">
                      <dt className="sr-only">{t.colStay}</dt>
                      <dd className="inline-flex items-start gap-1.5">
                        <BedDouble
                          className="mt-0.5 size-3.5 shrink-0 text-brand-600"
                          aria-hidden
                        />
                        {d.overnight}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

async function TourPageContent({ params }) {
  const { lang, slug } = await params;
  const [
    { getDestination, getTheme, relatedTours, toCard },
    tour,
    dict,
    paymentConfig,
    smallGroup,
    info,
  ] = await Promise.all([
    getCatalog(),
    getTour(slug),
    getDictionary(lang),
    getPaymentConfig(),
    getSmallGroup(),
    getContactInfo(),
  ]);
  if (!tour) notFound();
  const t = dict.tour;
  const c = dict.common;
  // Điểm Tripadvisor của công ty: CMS → Đánh giá → Điểm & số lượt đánh giá (lib/review-stats.js)
  const ta = dict.reviewStats.tripadvisor;
  const tx = tourText(tour, lang);
  // Chữ chung sửa được trong CMS → Giao diện trang → Chữ chung trên trang chi tiết (chưa sửa = từ điển)
  const p = await getPageText("detail", lang, dict);
  const title = tx.title;
  const destNames = tour.destinations.map((d) => tr(getDestination(d)?.name, lang)).filter(Boolean);
  const duration =
    tour.days <= 1
      ? tour.halfDay
        ? c.halfDay
        : `1 ${c.day}`
      : `${tour.days} ${c.days} / ${tour.nights} ${c.nights}`;

  // Tour có nhập riêng trong CMS không (không có → ẩn khối + mục lục tương ứng)
  const hasFaq = (tx.faqs ?? []).some((f) => f.q && f.a);
  const hasReviews = (tour.reviews ?? []).some((r) => r.text);
  const hasVideo = (tour.videos ?? []).some((v) => parseVideo(v));
  const structured = hasStructuredPricing(tour.pricing);
  const tabs = [
    { id: "overview", label: t.overview },
    tx.itinerary.length > 0 && { id: "itinerary", label: t.itinerary },
    { id: "included", label: t.included },
    (tx.priceTables.length > 0 || structured) && { id: "prices", label: t.pricing },
    { id: "departures", label: t.departures },
    // 3 khối dưới chỉ có khi tour được nhập riêng trong CMS (trống → ẩn cả khối lẫn mục lục)
    hasFaq && { id: "faq", label: t.faqTitle },
    hasReviews && { id: "reviews", label: t.reviewsTitle },
    hasVideo && { id: "video", label: t.video },
  ].filter(Boolean);

  // FAQ / Đánh giá / Video: CHỈ nội dung nhập riêng cho tour trong CMS — trống thì ẩn khối (không dùng nội dung chung)
  const ownFaq = (tx.faqs ?? []).filter((f) => f.q && f.a);
  const faq = ownFaq.map((f) => ({
    q: f.q,
    a: f.a
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
    own: true,
  }));
  const ownReviews = (tour.reviews ?? [])
    .filter((r) => r.text)
    .map((r) => ({
      title: r.name || "Vietlook guest",
      trip: [r.country, fmtMonthYear(r.date, lang)].filter(Boolean).join(" · "),
      text: r.text,
      rating: r.rating || 5,
      source: /google/i.test(r.source) ? "google" : "tripadvisor",
    }));
  const tourReviews = ownReviews.slice(0, 6);
  // Video nhập trong CMS (YouTube / Google Drive, bỏ link hỏng)
  const videos = (tour.videos ?? []).filter((v) => parseVideo(v));
  const absUrl = (u) => (/^https?:\/\//.test(u) ? u : `${siteConfig.url}${u}`);
  // Ngày khởi hành cụ thể (CMS) — chỉ ngày từ hôm nay trở đi
  const upcoming = tour.departure === "dates" ? (tour.departureDates ?? []).slice(0, 12) : [];
  // Khởi hành các thứ trong tuần (CMS: "Các thứ trong tuần")
  const weekly =
    tour.departure === "weekly" && tour.departureDays?.length
      ? [...tour.departureDays]
          .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
          .map((n) => weekdayName(n, lang))
      : [];

  // Bảng tóm tắt chỉ khi ít nhất 1 ngày có bữa ăn / nghỉ đêm / đi kèm (tour cũ chưa nhập → chỉ hiện danh sách ngày)
  // Bảng tóm tắt chỉ có ích khi tour từ 2 ngày (tour 1 ngày: trùng y phần chi tiết ngày ngay bên dưới)
  const showGlance =
    tour.showGlance !== false &&
    tx.itinerary.length > 1 &&
    tx.itinerary.some((d) => d.meals?.length || d.overnight || d.support);

  const related = relatedTours(tour, 4).map((x) => toCard(x, lang));
  const labels = cardLabels(dict);

  // album trống → hiện ảnh bìa (không để khung ảnh trống đầu trang)
  const photos = tour.gallery?.length ? tour.gallery : [tour.image].filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: title,
    description: tx.summary,
    image: photos.map(absUrl),
    touristType: tour.themes,
    itinerary: {
      "@type": "ItemList",
      itemListElement: tx.itinerary.map((d, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: d.title,
      })),
    },
    provider: { "@type": "TravelAgency", name: info.legalName, url: siteConfig.url },
    ...(tour.price && {
      offers: {
        "@type": "Offer",
        price: tour.price,
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: `${siteConfig.url}${lp(lang)}/tours/${slug}`,
      },
    }),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      {/* Dữ liệu cấu trúc FAQ chỉ khi tour có FAQ riêng nhập trong CMS — bộ câu hỏi mẫu chung
          (vẫn hiện trên trang) lặp lại ở hàng trăm tour nên không khai báo cho Google */}
      {ownFaq.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          }}
        />
      )}

      <Container className="pt-6 sm:pt-8">
        <Breadcrumbs
          baseUrl={siteConfig.url}
          className="mb-5"
          items={[
            { label: "Vietlook", href: href(lang) },
            { label: dict.nav.tours, href: `${lp(lang)}/tours` },
            ...(tour.destinations[0]
              ? [{ label: destNames[0], href: `${lp(lang)}/destinations/${tour.destinations[0]}` }]
              : []),
            { label: title },
          ]}
        />
        <TourGallery images={photos} title={title} label={t.gallery} />
      </Container>

      <Container className="grid gap-8 py-8 lg:grid-cols-[1fr_400px] lg:items-center lg:py-10">
        <div>
          <div className="flex flex-wrap gap-2">
            {tour.themes.slice(0, 3).map((th) => (
              <a
                key={th}
                href={`${lp(lang)}/themes/${th}`}
                className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
              >
                {tr(getTheme(th)?.name, lang)}
              </a>
            ))}
          </div>
          <h1 className="mt-4 text-4xl leading-[1.08] font-bold tracking-[-0.03em] text-ink sm:text-5xl">
            {title}
          </h1>
          <div className="mt-7 grid gap-5 sm:grid-cols-3">
            {[
              { icon: Clock, a: duration, b: c.duration },
              tour.tourType === "group"
                ? { icon: UserRound, a: tr(TOUR_L.group, lang), b: tr(TOUR_L.groupSub, lang) }
                : { icon: UserRound, a: t.privateTour, b: t.fullyCustom },
              { icon: Headphones, a: t.localSupport, b: t.viaWhatsApp },
            ].map((f) => (
              // Từ sm: subgrid 2 hàng (nhãn · chú thích), biểu tượng chiếm cả 2 hàng → 3 ô thẳng hàng
              <div
                key={f.b}
                className="flex items-center gap-3 sm:row-span-2 sm:grid sm:grid-cols-[auto_1fr] sm:grid-rows-subgrid sm:items-start sm:gap-y-0"
              >
                <span className="grid size-11 place-items-center rounded-full bg-brand-50 text-brand-600 sm:row-span-2 sm:self-center">
                  <f.icon className="size-5" />
                </span>
                <span className="leading-tight sm:contents">
                  <span className="block font-semibold text-ink">{f.a}</span>
                  <span className="text-sm text-muted">{f.b}</span>
                </span>
              </div>
            ))}
          </div>
          {/* Du lịch không rào cản: dòng nhấn gọn trên MỌI tour (hỗ trợ theo yêu cầu, ghi chú khi đặt tour) */}
          <p className="mt-6 flex items-center gap-3 rounded-xl bg-brand-50/70 px-4 py-2.5 text-sm ring-1 ring-brand-100">
            <span className="flex shrink-0 items-center gap-1 text-brand-600" aria-hidden>
              <Accessibility className="size-5" />
              <Ear className="size-4" />
            </span>
            <span className="min-w-0 leading-snug">
              <span className="font-semibold text-ink">{p.tourAccessBadge}</span>
              <a
                href="#book"
                className="ml-2 inline-block font-semibold whitespace-nowrap text-brand-600 hover:text-sun-500 hover:underline"
              >
                {p.tourAccessCta} →
              </a>
            </span>
          </p>
          {destNames.length > 0 && (
            /* Dòng điểm đến căn giữa theo chiều ngang của cột trái */
            <p className="mt-7 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted">
              <MapPin className="size-5 text-sun-500" />
              {tour.destinations.map((d, i) => (
                <a
                  key={d}
                  href={`${lp(lang)}/destinations/${d}`}
                  className="font-medium text-ink hover:text-brand-600"
                >
                  {destNames[i]}
                  {i < destNames.length - 1 && <span className="ml-2 text-muted">·</span>}
                </a>
              ))}
            </p>
          )}
        </div>

        {/* Thẻ giá kiểu localvietnam */}
        <aside className="rounded-2xl bg-surface p-6 ring-1 ring-border">
          <div className="flex items-start justify-between">
            <div>
              {/* Giá gốc gạch ngang nằm cùng dòng "From" → không tăng chiều cao khối */}
              <p className="text-sm text-muted">
                {c.from}
                {tour.price && tour.originalPrice && (
                  <span className="ml-2 text-base font-medium text-muted/80 line-through decoration-sun-500/70 decoration-2">
                    {formatUSD(tour.originalPrice)}
                  </span>
                )}
              </p>
              {tour.price ? (
                <>
                  <p className="text-4xl font-extrabold tracking-tight text-sun-500">
                    {formatUSD(tour.price)}
                  </p>
                  <p className="text-sm text-muted">{c.perPerson}</p>
                </>
              ) : (
                <p className="mt-1 text-2xl font-bold text-brand-700">{c.priceOnRequest}</p>
              )}
            </div>
            <div className="flex flex-col items-center text-center">
              <TripAdvisorIcon className="size-10 text-[#00af87]" />
              <span className="text-[0.65rem] leading-tight font-semibold text-ink">
                {t.tripadvisor}
              </span>
            </div>
          </div>
          {/* Đánh giá của CÔNG TY trên Tripadvisor (không phải đánh giá riêng từng tour) – ghi rõ & dẫn link */}
          <a
            href={ta.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-4 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm"
          >
            <Stars value={ta.rating} className="text-[#34E0A1]" />
            <span className="font-semibold text-ink group-hover:underline">
              {tr(
                {
                  en: "Vietlook on Tripadvisor",
                  zh: "Vietlook 猫途鹰评分",
                  vi: "Đánh giá Vietlook trên Tripadvisor",
                },
                lang,
              )}
            </span>
            <span className="text-muted">
              {fill(
                tr(
                  {
                    en: "{score}/5 · {n} reviews",
                    zh: "{score}/5 · {n}条评价",
                    vi: "{score}/5 · {n} đánh giá",
                  },
                  lang,
                ),
                {
                  score: formatScore(ta.rating),
                  n: formatCount(ta.count, lang),
                },
              )}
            </span>
          </a>
          <a
            href="#book"
            className="mt-5 flex h-12 items-center justify-center rounded-md bg-sun-500 font-semibold text-white shadow-md transition hover:bg-sun-600"
          >
            {c.bookNow}
          </a>
          <a
            href={`${info.messaging.whatsapp}?text=${encodeURIComponent(`Hi Vietlook, I'm interested in: ${title}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-12 items-center justify-center gap-2 rounded-md border-2 border-brand-600 font-semibold text-brand-700 transition hover:bg-brand-600 hover:text-white"
          >
            <MessageCircle className="size-4" /> {c.quickAdvice}
          </a>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
            <WhatsAppIcon className="size-4 text-[#25d366]" />
            <WeChatIcon className="size-4 text-[#07c160]" /> {p.tourAskTitle}
          </p>
        </aside>
      </Container>

      <StickyTabs tabs={tabs} cta={{ href: "#book", label: c.bookNow }} />

      <div className="bg-gradient-to-b from-surface to-white">
        <Container className="grid gap-8 py-10 lg:grid-cols-[1fr_400px]">
          <div className="min-w-0 space-y-6">
            <Card id="overview" eyebrow={t.overviewEyebrow} title={t.overview}>
              <p className="text-lg leading-relaxed text-ink/85">{tx.summary}</p>
              {tx.route.length > 1 && (
                <div className="mt-8">
                  <p className="text-xs font-bold tracking-[0.18em] text-brand-600 uppercase">
                    {t.yourJourney}
                  </p>
                  <h3 className="mt-1 mb-4 text-2xl font-bold text-ink">{t.route}</h3>
                  {/* 2 cột trên màn rộng để lộ trình dài không kéo dài trang */}
                  <ol className="grid gap-x-8 sm:grid-cols-2">
                    {tx.route.map((r, i) => (
                      <li key={i} className="flex items-start gap-3 border-b border-border py-2.5">
                        {/* Ô "Ngày N" cùng một bề rộng (đủ cho số 2 chữ số) → chữ lộ trình thẳng hàng */}
                        <span className="mt-0.5 grid h-6 w-[4.5rem] shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold whitespace-nowrap text-brand-700 capitalize tabular-nums">
                          {lang === "zh" ? `第${i + 1}天` : `${c.day} ${i + 1}`}
                        </span>
                        <span className="text-[0.95rem] leading-snug text-ink/85">{r}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {tx.highlights.length > 0 && (
                <div className="mt-8">
                  <h3 className="mb-3 text-2xl font-bold text-ink">{t.highlights}</h3>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {tx.highlights.map((h) => (
                      <li key={h} className="flex gap-2.5 text-ink/85">
                        <Check className="mt-1 size-4 shrink-0 text-brand-500" /> {h}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>

            {tx.itinerary.length > 0 && (
              <Card id="itinerary" eyebrow={t.yourJourney} title={t.itinerary}>
                {showGlance && (
                  <>
                    <h3 className="mb-3 text-lg font-bold text-ink">{t.glanceTitle}</h3>
                    <ItineraryGlance days={tx.itinerary} lang={lang} t={t} c={c} />
                    <h3 className="mt-8 mb-3 text-lg font-bold text-ink">{t.dayDetails}</h3>
                  </>
                )}
                <div className="space-y-3">
                  {tx.itinerary.map((d, i) => (
                    <details
                      key={i}
                      className="group rounded-xl ring-1 ring-border open:ring-brand-200"
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-4 p-3.5 sm:px-5 sm:py-4">
                        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-600 text-center text-white">
                          <span className="text-[0.6rem] leading-none font-semibold uppercase">
                            {c.day}
                          </span>
                          <span className="-mt-2 text-lg leading-none font-bold">{d.day}</span>
                        </span>
                        <span className="flex-1">
                          <span className="block font-semibold text-ink">
                            {stripMealCodes(d.title, d.meals)}
                          </span>
                          {/* Nhãn nhỏ: đi kèm · bữa ăn · nghỉ đêm (ngày nào có mới hiện) */}
                          {(d.support || d.meals?.length > 0 || d.overnight) && (
                            <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-ink/75">
                              {d.support && (
                                <span className={dayTag} title={t.colSupport}>
                                  <SupportIcon support={d.support} />
                                  {t.support[d.support]}
                                </span>
                              )}
                              {d.meals?.length > 0 && (
                                <span className={dayTag} title={tr(TOUR_L.meals, lang)}>
                                  <UtensilsCrossed
                                    className="size-3.5 text-brand-600"
                                    aria-hidden
                                  />
                                  {d.meals.map((m) => tr(TOUR_L[m], lang)).join(" · ")}
                                </span>
                              )}
                              {d.overnight && (
                                <span className={dayTag} title={tr(TOUR_L.overnight, lang)}>
                                  <BedDouble className="size-3.5 text-brand-600" aria-hidden />
                                  {d.overnight}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                        <span className="grid size-8 place-items-center rounded-full bg-surface text-lg text-brand-600 transition group-open:rotate-45">
                          +
                        </span>
                      </summary>
                      {d.html && (
                        <div
                          className="prose-guide border-t border-border px-5 pt-1 pb-5 text-base sm:px-6"
                          dangerouslySetInnerHTML={{ __html: watermarkHtml(d.html) }}
                        />
                      )}
                    </details>
                  ))}
                </div>
              </Card>
            )}

            <Card id="included" eyebrow={t.includedEyebrow} title={t.included}>
              {tx.included.length || tx.excluded.length ? (
                <div className="grid gap-8 sm:grid-cols-2">
                  <div className={subgrid(2, "sm")}>
                    <h3 className="mb-3 font-bold text-brand-700">{t.includes}</h3>
                    <ul className="space-y-2.5">
                      {tx.included.map((x) => (
                        <li key={x} className="flex gap-2.5 text-ink/85">
                          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600">
                            <Check className="size-3.5" />
                          </span>
                          {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className={subgrid(2, "sm")}>
                    <h3 className="mb-3 font-bold text-sun-600">{t.excludes}</h3>
                    <ul className="space-y-2.5">
                      {tx.excluded.map((x) => (
                        <li key={x} className="flex gap-2.5 text-ink/85">
                          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-sun-100 text-sun-600">
                            <X className="size-3.5" />
                          </span>
                          {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="text-ink/80">{t.inclusionsOnRequest}</p>
              )}
              {(tx.childPolicy || tx.notes) && (
                // Có cả "Chính sách trẻ em" và "Ghi chú" → 2 cột; chỉ có 1 khối → trải ngang hết bề rộng.
                // whitespace-pre-line: giữ xuống dòng như khi nhập trong CMS (mỗi mức tuổi 1 dòng)
                <div
                  className={cn("mt-8 grid gap-4", tx.childPolicy && tx.notes && "sm:grid-cols-2")}
                >
                  {tx.childPolicy && (
                    <div className="rounded-xl bg-surface p-4 text-sm leading-relaxed whitespace-pre-line text-ink/80">
                      <p className="mb-1 font-bold text-ink">{t.childPolicyTitle}</p>
                      {tx.childPolicy}
                    </div>
                  )}
                  {tx.notes && (
                    <div className="rounded-xl bg-surface p-4 text-sm leading-relaxed whitespace-pre-line text-ink/80">
                      <p className="mb-1 font-bold text-ink">{t.notesTitle}</p>
                      {tx.notes}
                    </div>
                  )}
                </div>
              )}
            </Card>

            {(tx.priceTables.length > 0 || structured) && (
              <Card id="prices" eyebrow={t.pricingEyebrow} title={t.pricing}>
                <div className="space-y-6">
                  {structured && <PricingGrid pricing={tour.pricing} lang={lang} />}
                  <PriceTables tables={tx.priceTables} />
                  {!structured && <p className="text-sm text-muted">{t.holidaySurcharge}</p>}
                </div>
              </Card>
            )}

            <Card id="departures" eyebrow={t.departuresEyebrow} title={t.departures}>
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex items-center gap-3 rounded-xl bg-brand-50 px-5 py-4">
                  <Plane className="size-6 text-brand-600" />
                  <span>
                    <span className="block font-bold text-ink">
                      {upcoming.length
                        ? upcoming.map((d) => fmtDayChip(d, lang)).join(", ")
                        : weekly.length
                          ? weekly.join(" · ")
                          : t.dailyDeparture}
                    </span>
                    <span className="text-sm text-muted">
                      {upcoming.length || weekly.length
                        ? tr(TOUR_L.fixedNote, lang)
                        : tour.tourType === "group"
                          ? tr(TOUR_L.groupDaily, lang)
                          : t.departureCardNote}
                    </span>
                  </span>
                </span>
                <a href="#book" className="font-semibold text-sun-500 hover:underline">
                  {c.bookNow}
                </a>
              </div>
            </Card>

            {hasFaq && (
              <Card id="faq" eyebrow={t.faqEyebrow} title={t.faqTitle}>
                <div className="divide-y divide-sand-300/60 overflow-hidden rounded-xl ring-1 ring-sand-300/60">
                  {faq.map((f, i) => (
                    <details key={f.q} open={i === 0} className="group bg-cream-50/60">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-semibold text-ink">
                        {f.q}
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-clay-600 ring-1 ring-sand-300/70 transition group-open:rotate-45">
                          +
                        </span>
                      </summary>
                      <p className="px-5 pb-5 leading-relaxed text-muted">
                        {f.a}
                        {!f.own && i === 3 && (
                          <a
                            href={`${lp(lang)}/policies/payment`}
                            className="ml-1 font-semibold text-clay-600 hover:underline"
                          >
                            →
                          </a>
                        )}
                        {!f.own && i === 4 && (
                          <a
                            href={`${lp(lang)}/policies/cancellation`}
                            className="ml-1 font-semibold text-clay-600 hover:underline"
                          >
                            →
                          </a>
                        )}
                      </p>
                    </details>
                  ))}
                </div>
              </Card>
            )}

            {hasReviews && (
              <Card id="reviews" eyebrow={t.reviewsEyebrow} title={t.reviewsTitle}>
                <div className="grid gap-4 md:grid-cols-3">
                  {tourReviews.map((r) => (
                    <figure
                      key={tr(r.title, "en") + tr(r.text, "en").slice(0, 20)}
                      className={cn(
                        "flex flex-col rounded-2xl border border-sand-300/70 bg-cream-50 p-5",
                        subgrid(4, "md"),
                      )}
                    >
                      <Stars value={r.rating} size={14} />
                      <p className="mt-2 font-bold text-forest-700">{tr(r.title, lang)}</p>
                      <blockquote className="mt-2 line-clamp-5 flex-1 text-sm leading-relaxed text-ink/80">
                        {tr(r.text, lang)}
                      </blockquote>
                      <figcaption className="mt-4 flex items-center justify-between gap-2 border-t border-sand-300/60 pt-3 text-xs text-muted">
                        <span className="truncate">{tr(r.trip, lang)}</span>
                        {r.source === "google" ? (
                          <GoogleIcon className="size-4 shrink-0" />
                        ) : (
                          <TripAdvisorIcon className="size-5 shrink-0 text-[#00af87]" />
                        )}
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <a
                  href={ta.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-2 font-semibold text-clay-600 hover:underline"
                >
                  <TripAdvisorIcon className="size-5 text-[#00af87]" /> {t.reviewsMore}
                </a>
              </Card>
            )}

            {hasVideo && (
              <Card id="video" eyebrow={t.watchDream} title={t.videoTitle}>
                <div className="overflow-hidden rounded-xl">
                  <VideoEmbed url={videos[0]} title={title} />
                </div>
                {/* Các video còn lại nhập trong CMS */}
                {videos.length > 1 && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {videos.slice(1).map((v, i) => (
                      <div key={v} className="overflow-hidden rounded-xl">
                        <VideoEmbed url={v} title={`${title} (${i + 2})`} />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>

          {/* Khối đặt tour dính bên phải */}
          <div id="book" className="relative min-w-0 scroll-mt-36 lg:flex lg:flex-col">
            {/* Dính ngay dưới header (108px + 12px). Khung không cuộn bên trong: cao hơn màn hình thì StickySide cho cả
                khung cuộn theo trang tới khi lộ hết phần đáy rồi mới dính → mọi ô, dòng đồng ý, captcha luôn thấy đủ.
                BookingWidget tự đo và đặt data-density (roomy / mid / compact) lên khung này: rộng rãi nhất mà vẫn vừa.
                Khối "Liên hệ trực tiếp" xếp dưới khung khi màn hình còn chỗ, không thì nằm cuối cột (TourSide) */}
            <TourSide
              cardClassName="rounded-2xl bg-white p-5 shadow-[0_24px_60px_-30px_rgba(15,62,95,0.5)] ring-1 ring-border lg:flex lg:flex-col xl:p-6 bk-mid:p-5 bk-compact:p-4"
              contact={{
                title: p.tourAskTitle,
                text: p.tourContactText,
                signoff: p.tourContactSignoff,
                team: p.tourContactTeam,
                emailLabel: p.tourContactEmail,
                channelsNote: tr(info.contact.channels.hotline, lang),
                labels: {
                  whatsapp: dict.floating.whatsapp,
                  zalo: dict.floating.zalo,
                  wechat: dict.floating.wechat,
                  line: dict.floating.line,
                },
                hotline: info.contact.hotline,
                hotlineRaw: info.contact.hotlineRaw,
                email: info.contact.email,
                whatsapp: info.messaging.whatsapp,
                zalo: info.messaging.zalo,
              }}
            >
              {/* leading-none: bỏ khoảng trống dòng chữ thừa → lề trên (tới chữ) bằng lề dưới (dưới nút đặt) */}
              <h2 className="mt-0.5 mb-4 shrink-0 text-xl leading-none font-bold tracking-tight text-ink bk-mid:mb-3.5 bk-compact:mb-3 bk-compact:text-lg">
                {t.bookTitle}
              </h2>
              <BookingWidget
                lang={lang}
                tour={{
                  slug: tour.slug,
                  title,
                  code: tour.code,
                  tourType: tour.tourType,
                  price: tour.price,
                  originalPrice: tour.originalPrice,
                  days: tour.days,
                  pricing: tour.pricing,
                  departure: tour.departure,
                  departureDates: tour.departureDates,
                  departureDays: tour.departureDays,
                }}
                t={t}
                c={c}
                payment={{ ...paymentConfig, labels: dict.payment }}
                smallGroup={smallGroup}
              />
            </TourSide>
          </div>
        </Container>
      </div>

      <MobileBookBar
        price={tour.price}
        originalPrice={tour.originalPrice}
        labels={{
          from: c.from,
          perPerson: c.perPerson,
          contactPrice: c.contactPrice,
          bookNow: c.bookNow,
        }}
      />

      {/* "Có thể bạn thích": luôn có dưới mọi tour (relatedTours tự bù tour phổ biến khi không có tour cùng điểm đến) */}
      <section className="py-14 lg:py-[4.5rem]">
        <Container>
          <SectionHeading title={p.tourRelated} />
          <div className="rail grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((card) => (
              <TourCard key={card.slug} card={card} lang={lang} labels={labels} />
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}

// Đọc params bên trong <Suspense> để điều hướng hiển thị tức thì (khung chờ),
// nội dung vẫn được prerender sẵn nhờ generateStaticParams.
// Tour vừa ẩn: đúng 1 lượt mở đầu có thể trả 200 + noindex (khung đã gửi), sau đó 404 thật. Kiểm tour ngoài
// <Suspense> không chữa được (Next vẫn gửi khung dự phòng của route) mà làm trang 404 mất nội dung → giữ nguyên.
export default function TourPage(props) {
  return (
    <>
      {/* Chừa chỗ cho header nền trắng ngay trong khung tĩnh (header dựng sẵn chưa biết đường dẫn) */}
      <div aria-hidden className="h-16 lg:h-[108px]" />
      <Suspense fallback={<PageSkeleton />}>
        <TourPageContent {...props} />
      </Suspense>
    </>
  );
}
