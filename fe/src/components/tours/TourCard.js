import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Eye, Flame, MapPin, Star } from "lucide-react";
import { cn, formatUSD } from "@/lib/utils";
import { lp } from "@/i18n/config";
import { subgrid } from "@/lib/subgrid";

export function durationLabel(card, labels) {
  if (card.days <= 1) return card.halfDay ? labels.halfDay : `1 ${labels.day}`;
  const n = card.nights === 1 ? labels.night || labels.nights : labels.nights;
  return `${card.days} ${labels.days}${card.nights ? ` / ${card.nights} ${n}` : ""}`;
}

/** Thẻ tour kiểu localvietnam: ảnh bo tròn, số ngày, tiêu đề đậm, nút viền "View tour". */
// Nhãn nổi bật do CMS bật cho từng tour (thứ tự hiển thị: Độc quyền trước)
const TOUR_LABELS = [
  { key: "exclusive", Icon: Star, className: "bg-amber-brand text-ink" },
  { key: "bestseller", Icon: Flame, className: "bg-clay-500 text-white" },
];

/**
 * `alignAt`: thẻ nằm trong lưới → subgrid từ mốc màn hình này ("" mọi màn hình · "sm" mặc định), các thẻ
 * cùng hàng thẳng hàng ảnh · điểm đến · tiêu đề · mô tả · giá. `false` (dải trượt Carousel – cha không phải
 * lưới): giữ chỗ cố định 2 dòng cho tiêu đề và mô tả, điểm đến 1 dòng → các thẻ vẫn thẳng hàng.
 */
// Link tới trang tour đặt prefetch (= true): Next 16 + partialPrefetching mặc định chỉ tải trước khung chung,
// nội dung riêng của tour chờ tới lúc bấm (chậm 0,3–3 giây). Trang tour đã dựng sẵn (generateStaticParams)
// → bản tải trước lấy từ bộ nhớ đệm tĩnh, không tốn thêm máy chủ; bấm vào là chuyển ngay.
export default function TourCard({
  card,
  lang,
  labels,
  badge,
  className,
  priority,
  compact,
  alignAt = "sm",
}) {
  const url = `${lp(lang)}/tours/${card.slug}`;
  const tags = TOUR_LABELS.filter((l) => card.labels?.includes(l.key) && labels?.[l.key]);
  const exclusive = card.labels?.includes("exclusive");
  const fixed = alignAt === false;
  return (
    <article
      className={cn(
        // Khung bo vòm (arch) nền kem theo yêu cầu khách – đồng bộ với ô điểm đến
        "group arch-frame relative flex flex-col transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-20px_rgba(60,40,10,0.45)]",
        // Tour độc quyền: viền vàng nhấn nhẹ (cùng kích thước thẻ, không phá lưới)
        exclusive && "ring-2 ring-amber-brand",
        !fixed && subgrid(compact ? 4 : 5, alignAt),
        className,
      )}
    >
      <Link
        href={url}
        prefetch
        className={cn(
          "arch relative block overflow-hidden bg-sand-300/40",
          // compact: ảnh vuông để lưới 8 tour trên trang chủ gọn trong 2 hàng
          compact ? "aspect-square" : "aspect-[5/4] sm:aspect-[4/5]",
        )}
        tabIndex={-1}
        aria-hidden
      >
        <Image
          src={card.image}
          alt=""
          fill
          preload={priority}
          fetchPriority={priority ? "high" : undefined}
          // Ảnh nguồn đa số ngang 3:2 mà khung dọc (4:5) / vuông → object-cover phóng ảnh theo
          // chiều cao: bề rộng ảnh cần ≈ 1.9× (vuông: 1.5×) bề rộng thẻ, nếu không sẽ bị mờ.
          // Điện thoại (< 640px) khung NGANG 5:4 → chỉ cần ≈ 1.2× bề rộng thẻ (không tải ảnh 1280px).
          sizes={
            compact
              ? "(min-width: 1280px) 600px, (min-width: 768px) 70vw, 75vw" // điện thoại: lưới 2 cột
              : "(min-width: 1280px) 760px, (min-width: 640px) 90vw, 110vw"
          }
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
        {tags.length > 0 && (
          // Giữa mép trên (khung vòm bo tròn 2 góc trên → đặt ở góc sẽ bị cắt)
          <span className="absolute top-6 left-1/2 flex -translate-x-1/2 gap-1.5 whitespace-nowrap">
            {tags.map(({ key, Icon, className: tone }) => (
              <span
                key={key}
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold shadow",
                  tone,
                )}
              >
                <Icon className="size-3.5 fill-current" aria-hidden />
                {labels[key]}
              </span>
            ))}
          </span>
        )}
        {badge && (
          <span className="absolute top-4 right-4 rounded-full bg-clay-500 px-2.5 py-1 text-xs font-semibold text-white shadow">
            {badge}
          </span>
        )}
        {/* Nhãn số ngày dưới ảnh (mẫu arch của khách) */}
        <span className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-cream-50/95 px-3 py-1 text-xs font-semibold whitespace-nowrap text-clay-600 shadow">
          <Clock className="size-3.5" />
          {durationLabel(card, labels)}
        </span>
      </Link>

      {/* Mỗi phần tử con dưới đây = 1 hàng của subgrid (điểm đến · tiêu đề · mô tả · giá) */}
      <div
        className={cn(
          "flex items-center gap-x-3 gap-y-1 px-3 pt-4 text-[0.8rem] text-muted",
          fixed ? "min-h-[calc(1lh+1rem)] flex-nowrap" : "flex-wrap",
        )}
      >
        {card.destinationNames?.length > 0 && (
          <span className="flex min-w-0 items-center gap-1">
            <MapPin className="size-3.5 shrink-0 text-forest-700" />
            <span className={cn(fixed && "truncate")}>
              {card.destinationNames.slice(0, 2).join(", ")}
            </span>
          </span>
        )}
      </div>
      <h3
        className={cn(
          "mt-1.5 line-clamp-2 px-3 text-[1.05rem] leading-snug font-bold text-ink transition-colors group-hover:text-clay-600",
          fixed && "min-h-[2lh]",
        )}
      >
        <Link href={url} prefetch className="after:absolute after:inset-0">
          {card.title}
        </Link>
      </h3>
      {!compact &&
        (card.summary ? (
          <p
            className={cn(
              "mt-2 line-clamp-2 px-3 text-sm leading-relaxed text-muted",
              fixed && "min-h-[2lh]",
            )}
          >
            {card.summary}
          </p>
        ) : (
          <span aria-hidden />
        ))}
      <div className="mt-auto flex items-end justify-between gap-3 px-3 pt-4 pb-3">
        <div className="min-w-0 leading-tight">
          {card.price ? (
            <>
              <span className="block text-xs text-muted">{labels.from}</span>
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                {card.originalPrice && (
                  <span className="text-xs text-muted line-through">
                    {formatUSD(card.originalPrice)}
                  </span>
                )}
                <span className="text-xl font-bold text-sun-500">{formatUSD(card.price)}</span>
              </span>
            </>
          ) : (
            <span className="text-sm font-semibold text-clay-600">{labels.contactPrice}</span>
          )}
        </div>
        <span
          className={cn(
            "shrink-0 items-center gap-1.5 rounded-full border-2 border-clay-500 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-clay-600 transition-colors group-hover:bg-clay-500 group-hover:text-white",
            // lưới 2 cột trên mobile hẹp → ẩn nút, cả thẻ vẫn bấm được
            compact ? "hidden sm:inline-flex" : "inline-flex",
          )}
        >
          <Eye className="size-4" />
          {labels.viewTour}
        </span>
      </div>
    </article>
  );
}

/** Thẻ tour dài ngày kiểu lilystravelagency.com: giá gạch + giá khuyến mãi + nút "Book now". */
export function LongTourCard({ card, lang, labels }) {
  const url = `${lp(lang)}/tours/${card.slug}`;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-white shadow-sm transition hover:shadow-xl">
      <div className="relative aspect-[16/11] overflow-hidden">
        <Image
          src={card.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 85vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-forest-700 shadow">
          {card.days} {labels.days} · {card.nights} {labels.nights}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-3 text-[1.02rem] leading-snug font-semibold tracking-wide text-ink">
          <Link href={url} prefetch className="after:absolute after:inset-0 hover:text-forest-700">
            {card.title}
          </Link>
        </h3>
        {card.route?.length > 0 && (
          <p className="mt-2 line-clamp-1 text-xs text-muted">
            {card.destinationNames.join(" · ")}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="flex items-baseline gap-1.5">
            {card.originalPrice && (
              <span className="text-sm text-muted line-through">
                {formatUSD(card.originalPrice)}
              </span>
            )}
            <span className="text-xl font-bold text-sun-600">{formatUSD(card.price)}</span>
          </span>
          <span className="rounded-md border border-sun-500 px-4 py-2 text-sm font-medium text-sun-600 transition-colors group-hover:bg-sun-500 group-hover:text-white">
            {labels.bookNow}
          </span>
        </div>
      </div>
    </article>
  );
}

/** Thẻ tour kiểu auroratravel.asia (trang chủ đề): ảnh, tiêu đề in hoa có vạch vàng bên trái, gạch đậm dưới. */
export function AuroraTourCard({ card, lang, labels }) {
  const url = `${lp(lang)}/tours/${card.slug}`;
  return (
    // Thẻ cao bằng nhau trong cùng hàng: tiêu đề luôn chiếm đúng 2 dòng, gạch dưới bám đáy thẻ
    <article className="group flex h-full flex-col">
      <Link
        href={url}
        prefetch
        className="relative block aspect-[350/205] shrink-0 overflow-hidden"
      >
        <Image
          src={card.image}
          alt={card.title}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
      </Link>
      <div className="flex flex-1 flex-col justify-between border-b-[3px] border-ink/80 pt-5 pb-4">
        <h3 className="border-l-[6px] border-amber-brand pl-5 text-lg leading-snug font-medium text-ink uppercase">
          <Link
            href={url}
            prefetch
            title={card.title}
            className="line-clamp-2 min-h-[2lh] hover:text-[#c98a0a]"
          >
            {card.title}
          </Link>
        </h3>
        <p className="mt-2 pl-[1.6rem] text-sm text-muted">
          {durationLabel(card, labels)} ·{" "}
          {card.price ? (
            <span className="font-semibold text-ink">
              {labels.from}{" "}
              {card.originalPrice && (
                <span className="mr-1 font-normal text-muted line-through">
                  {formatUSD(card.originalPrice)}
                </span>
              )}
              <span className="text-sun-500">{formatUSD(card.price)}</span>
            </span>
          ) : (
            labels.contactPrice
          )}
        </p>
      </div>
    </article>
  );
}

/** Ô điểm đến kiểu localvietnam: "Hanoi (12 Trips) →" với nút mũi tên tròn trắng. */
export function DestinationTile({ href, name, count, image, tripsLabel, className, sizes }) {
  return (
    <Link
      href={href}
      className={cn("group arch relative block overflow-hidden bg-forest-900 shadow-md", className)}
    >
      <Image
        src={image}
        alt=""
        fill
        sizes={sizes || "(min-width: 1024px) 25vw, 50vw"}
        className="object-cover transition-transform duration-700 group-hover:scale-110"
      />
      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4 text-white sm:p-5">
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-tight font-bold sm:text-xl">{name}</span>
          {count != null && (
            <span className="mt-0.5 block text-sm font-medium text-white/85">
              {count} {tripsLabel}
            </span>
          )}
        </span>
        <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-white text-forest-700 shadow transition-transform group-hover:translate-x-1 sm:grid">
          <ArrowRight className="size-4" />
        </span>
      </span>
    </Link>
  );
}
