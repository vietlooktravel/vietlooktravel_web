import Image from "next/image";
import { CheckCircle2, Clock } from "lucide-react";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata, seoField } from "@/lib/seo";
import { Breadcrumbs, Container } from "@/components/ui";
import TripPlannerForm from "@/components/forms/TripPlannerForm";
import { href } from "@/i18n/config";
import { getCatalog } from "@/lib/catalog";
import { getPageSeo, getPageText } from "@/lib/page-copy/server";

export async function generateMetadata({ params }) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  const p = await getPageText("plan-your-trip", lang, dict);
  const seo = await getPageSeo("plan-your-trip"); // CMS → Giao diện trang → Hiển thị trên Google
  return pageMetadata({
    lang,
    path: "/plan-your-trip",
    title: seoField(seo, lang, "title") || p.title,
    description:
      seoField(seo, lang, "description") || `${p.subtitle} ${p.points.slice(0, 3).join(" · ")}`,
    image: p.heroImage,
  });
}

export default async function PlanYourTripPage({ params }) {
  const { plannerOptions } = await getCatalog();
  const { lang } = await params;
  const dict = await getDictionary(lang);
  // Chữ / ảnh sửa được trong CMS → Giao diện trang → Lên kế hoạch chuyến đi (ô của form giữ trong từ điển)
  const p = await getPageText("plan-your-trip", lang, dict);
  return (
    <section className="relative isolate overflow-clip bg-brand-950 pt-28 pb-16 lg:flex lg:min-h-[min(100svh,960px)] lg:items-center lg:pt-[120px] lg:pb-12">
      <Image
        src={p.heroImage}
        alt=""
        fill
        preload
        fetchPriority="high"
        sizes="100vw"
        className="-z-10 object-cover opacity-50"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-950 via-brand-950/80 to-brand-900/40" />
      <Container className="grid items-start gap-10 lg:grid-cols-[0.75fr_1.25fr]">
        <div className="text-white lg:sticky lg:top-32">
          <Breadcrumbs
            light
            items={[{ label: "Vietlook", href: href(lang) }, { label: p.crumb }]}
          />
          <h1 className="heading-xl mt-6">{p.title}</h1>
          <p className="mt-4 text-lg whitespace-pre-line text-white/80">{p.subtitle}</p>
          <ul className="mt-8 space-y-3">
            {p.points.map((point, i) => (
              <li key={i} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-amber-brand" /> {point}
              </li>
            ))}
          </ul>
          <p className="mt-8 flex items-center gap-2 text-sm text-white/70">
            <Clock className="size-4" /> {p.replyNote}
          </p>
        </div>
        <TripPlannerForm
          lang={lang}
          t={{
            ...dict.planner,
            fullName: dict.tour.fullName,
            phone: dict.tour.phone,
            nationality: dict.tour.nationality,
          }}
          c={dict.common}
          destinationOptions={plannerOptions(lang)}
        />
      </Container>
    </section>
  );
}
