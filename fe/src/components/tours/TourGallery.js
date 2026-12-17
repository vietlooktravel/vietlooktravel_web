"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Images } from "lucide-react";
import { cn } from "@/lib/utils";

const loadLightbox = () => import("@/components/ui/Lightbox");
const Lightbox = dynamic(loadLightbox, { ssr: false });
/** Rê chuột / chạm vào ảnh → tải trước ảnh lớn của popup (bấm là hiện ngay) */
const warm = (src) => loadLightbox().then((m) => m.preloadLightbox(src, true));

/** Album ảnh tour: lưới 1 ảnh lớn + 4 ảnh nhỏ, bấm để mở lightbox (ảnh lớn có logo Vietlook in chìm). */
export default function TourGallery({ images, title, label }) {
  const [open, setOpen] = useState(null);
  const grid = images.slice(0, 5);
  // Lúc rảnh: tải sẵn mã của popup xem ảnh (nhỏ) → lần bấm đầu không phải chờ tải mã
  useEffect(() => {
    const ric = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 1500));
    const id = ric(() => loadLightbox());
    return () => (window.cancelIdleCallback ?? clearTimeout)(id);
  }, []);

  return (
    <>
      <div className="grid h-[300px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-3xl sm:h-[440px]">
        {grid.map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => setOpen(i)}
            onPointerEnter={() => warm(src)}
            onFocus={() => warm(src)}
            className={cn(
              "group relative cursor-zoom-in overflow-hidden",
              i === 0 ? "col-span-4 row-span-2 sm:col-span-2" : "hidden sm:block",
              grid.length === 1 && "sm:col-span-4",
            )}
          >
            <Image
              src={src}
              alt={`${title} ${i + 1}`}
              fill
              preload={i === 0}
              fetchPriority={i === 0 ? "high" : undefined}
              sizes={i === 0 ? "(min-width: 640px) 50vw, 100vw" : "25vw"}
              className="object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/10" />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOpen(0)}
        onPointerEnter={() => warm(images[0])}
        className="relative z-10 -mt-14 mr-4 ml-auto flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-ink shadow-lg"
      >
        <Images className="size-4" /> {label} ({images.length})
      </button>

      {open != null && (
        <Lightbox
          images={images}
          index={open}
          onChange={setOpen}
          onClose={() => setOpen(null)}
          alt={title}
          watermark
        />
      )}
    </>
  );
}
