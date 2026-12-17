import { Suspense } from "react";
import PageSkeleton from "@/components/ui/PageSkeleton";
import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n/dictionaries";
import { fill, href, locales, lp, tr } from "@/i18n/config";
import { pageMetadata, notFoundMetadata, seoField } from "@/lib/seo";
import { Container, SectionHeading } from "@/components/ui";
import { AdviceBox, BlobHero } from "@/components/ui/PageHero";
import TourListing from "@/components/tours/TourListing";
import { DestinationTile } from "@/components/tours/TourCard";
import PostCard from "@/components/guide/PostCard";
import { getCatalog } from "@/lib/catalog";
import { getPageText } from "@/lib/page-copy/server";
import { PHOTO_LABEL, photoCredit } from "@/data/photo-credits";

export async function generateStaticParams() {
  const { regions, destinations } = await getCatalog();
  return locales.flatMap((lang) =>
    [...regions, ...destinations].map((d) => ({ lang, slug: d.slug })),
  );
}

const isRegionSlug = (slug, regions) => regions.some((x) => x.slug === slug);

function resolve(slug, { getRegion, getDestination }) {
  const region = getRegion(slug);
  if (region) return { item: region, isRegion: true };
  const dest = getDestination(slug);
  return dest ? { item: dest, isRegion: false } : null;
}

export async function generateMetadata({ params }) {
  const { lang, slug } = await params;
  const [catalog, dict] = await Promise.all([getCatalog(), getDictionary(lang)]);
  const r = resolve(slug, catalog);
  if (!r) return notFoundMetadata();
  const p = await getPageText("detail", lang, dict);
  const name = tr(r.item.name, lang);
  return pageMetadata({
    lang,
    path: `/destinations/${slug}`,
    // Tiêu đề / mô tả Google nhập trong CMS (Điểm đến → Hiển thị trên Google) được ưu tiên; trống = tự tạo
    title: seoField(r.item.seo, lang, "title") || fill(p.destBestTours, { name }),
    // Mô tả ngắn → thêm câu ngữ cảnh để đủ ý cho kết quả tìm kiếm
    description:
      seoField(r.item.seo, lang, "description") ||
      (lang === "zh"
        ? `${tr(r.item.intro, lang)}${name}私人线路与定制行程，由本地地接社 Vietlook Travel 安排。`
        : lang === "vi"
          ? `${tr(r.item.intro, lang)} Tour riêng ${name} và hành trình thiết kế theo yêu cầu do công ty lữ hành địa phương Vietlook Travel tổ chức.`
          : `${tr(r.item.intro, lang)} Private ${name} tours and tailor-made trips by local operator Vietlook Travel.`),
    image: r.item.hero || r.item.image,
  });
}

async function DestinationPageContent({ params }) {
  const { lang, slug } = await params;
  const [catalog, dict] = await Promise.all([getCatalog(), getDictionary(lang)]);
  const {
    destinations,
    regions,
    destinationsByRegion,
    getRegion,
    countFor,
    toursByDestination,
    allPosts,
    getGuideCategory,
  } = catalog;
  const r = resolve(slug, catalog);
  if (!r) notFound();
  // Chữ chung (CMS → Giao diện trang → Chữ chung trên trang chi tiết) + lời giới thiệu miền dùng chung với
  // trang Tất cả điểm đến (CMS → Giao diện trang → Tất cả điểm đến) — chưa sửa = từ điển / data/regions.js
  const [p, all] = await Promise.all([
    getPageText("detail", lang, dict),
    isRegionSlug(slug, regions) ? getPageText("destinations", lang, dict) : null,
  ]);
  const { item, isRegion } = r;
  const credit = photoCredit(item.hero || item.image);
  const name = tr(item.name, lang);
  const tours = toursByDestination(slug);
  const region = isRegion ? item : getRegion(item.region);
  const places = destinationsByRegion(region.slug).filter((d) => d.slug !== slug);
  const guides = allPosts
    .filter((p) =>
      isRegion ? places.some((d) => d.slug === p.destination) : p.destination === slug,
    )
    .slice(0, 3);

  return (
    <>
      <BlobHero
        title={
          isRegion
            ? fill(p.destRegionTours, { name })
            : lang === "vi"
              ? `Tour ${name}`
              : lang === "zh"
                ? `${name}线路`
                : `${name} Tours`
        }
        text={
          (isRegion && all?.regionIntros[regions.findIndex((x) => x.slug === slug)]?.intro) ||
          tr(item.intro, lang)
        }
        images={[item.hero || item.image]}
        // Khung ảnh ghép kiểu localvietnam (màn hình lớn): ảnh điểm đến + ảnh 2 tour đầu danh sách
        collage={[item.hero || item.image, ...tours.slice(0, 4).map((t) => t.image)]}
        link={{ href: "#tours", label: p.destViewTours }}
        breadcrumbs={[
          { label: "Vietlook", href: href(lang) },
          ...(isRegion
            ? []
            : [{ label: tr(region.name, lang), href: `${lp(lang)}/destinations/${region.slug}` }]),
          { label: name },
        ]}
      >
        {credit && (
          // Ghi nguồn ảnh CC BY / CC BY-SA: dòng chữ nhỏ góc dưới phải banner
          <a
            href={credit.url}
            target="_blank"
            rel="noopener noreferrer license"
            className="absolute right-3 bottom-2 text-[11px] text-white/70 drop-shadow transition hover:text-white hover:underline"
          >
            {PHOTO_LABEL[lang] ?? PHOTO_LABEL.en}: {credit.author} · {credit.license}
          </a>
        )}
      </BlobHero>

      <section id="tours" className="bg-surface pb-14 lg:pb-[4.5rem]">
        <Container>
          <div className="mb-8 rounded-2xl bg-white px-6 py-5 shadow-sm ring-1 ring-border sm:px-8">
            <h2 className="text-center text-2xl font-extrabold tracking-tight text-ink sm:text-[2rem]">
              {fill(p.destBestTours, { name })}
            </h2>
          </div>
          <TourListing
            lang={lang}
            dict={dict}
            tours={tours}
            hide={isRegion ? [] : ["destination"]}
          />

          <div className="mt-10">
            <AdviceBox
              title={p.adviceTitle}
              text={p.adviceText}
              cta={p.adviceCta}
              href={`${lp(lang)}/plan-your-trip`}
            />
          </div>
        </Container>
      </section>

      <section className="py-14 lg:py-[4.5rem]">
        <Container>
          <SectionHeading title={fill(p.destPlaces, { name: tr(region.name, lang) })} />
          {/* hàng cuối thiếu ô → căn giữa */}
          <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
            {places.map((d) => (
              <DestinationTile
                key={d.slug}
                href={`${lp(lang)}/destinations/${d.slug}`}
                name={tr(d.name, lang)}
                count={countFor(d.slug)}
                image={d.image}
                tripsLabel={dict.common.trips}
                className="aspect-[4/3] w-[calc(50%-0.5rem)] sm:w-[calc(50%-0.75rem)] lg:w-[calc(25%-1.125rem)]"
              />
            ))}
          </div>
        </Container>
      </section>

      {guides.length > 0 && (
        <section className="bg-brand-50 py-14 lg:py-[4.5rem]">
          <Container>
            <SectionHeading title={fill(p.destGuide, { name })} />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((p) => (
                <PostCard
                  key={p.slug}
                  post={p}
                  lang={lang}
                  categoryName={tr(getGuideCategory(p.category)?.name, lang)}
                />
              ))}
            </div>
          </Container>
        </section>
      )}
    </>
  );
}

// Đọc params bên trong <Suspense> để điều hướng hiển thị tức thì (khung chờ),
// nội dung vẫn được prerender sẵn nhờ generateStaticParams.
export default function DestinationPage(props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DestinationPageContent {...props} />
    </Suspense>
  );
}
