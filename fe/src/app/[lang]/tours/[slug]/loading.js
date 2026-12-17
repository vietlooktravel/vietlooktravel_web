import { Container } from "@/components/ui";

// Khung chờ hiện NGAY khi bấm vào một tour (trước khi nội dung trang tải xong):
// cùng bố cục với trang thật (breadcrumb → lưới ảnh → tiêu đề + khung đặt tour)
// để lúc nội dung thay vào không bị nhảy. Tĩnh, nhẹ, không cần dữ liệu.
const bar = "rounded-md bg-slate-200/70";

export default function TourLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <Container className="pt-6 sm:pt-8">
        <div className="mb-5 flex gap-2">
          <div className={`${bar} h-4 w-16`} />
          <div className={`${bar} h-4 w-12`} />
          <div className={`${bar} h-4 w-40`} />
        </div>
        <div className="grid h-[300px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-3xl sm:h-[440px]">
          <div className="col-span-4 row-span-2 bg-slate-200/70 sm:col-span-2" />
          <div className="hidden bg-slate-200/60 sm:block" />
          <div className="hidden bg-slate-200/60 sm:block" />
          <div className="hidden bg-slate-200/60 sm:block" />
          <div className="hidden bg-slate-200/60 sm:block" />
        </div>
      </Container>

      <Container className="grid gap-8 py-8 lg:grid-cols-[1fr_400px] lg:items-center lg:py-10">
        <div>
          <div className="flex gap-2">
            <div className="h-6 w-20 rounded-full bg-slate-200/70" />
            <div className="h-6 w-24 rounded-full bg-slate-200/70" />
          </div>
          <div className={`${bar} mt-4 h-10 w-full max-w-xl sm:h-12`} />
          <div className={`${bar} mt-3 h-10 w-2/3 max-w-md sm:h-12`} />
          <div className="mt-7 grid gap-5 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="size-10 shrink-0 rounded-xl bg-slate-200/70" />
                <div className="flex-1 space-y-2">
                  <div className={`${bar} h-3 w-16`} />
                  <div className={`${bar} h-4 w-24`} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="h-[260px] rounded-3xl bg-slate-200/60" />
      </Container>
    </div>
  );
}
