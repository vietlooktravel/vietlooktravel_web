"use client";

import { useState } from "react";
import {
  CalendarDays,
  Clock,
  GripVertical,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Sparkles,
  Stamp,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, slugify } from "@/lib/utils";
import {
  CARD_GRID,
  EditorModal,
  FormSection,
  ItemActions,
  LangBar,
  useRemove,
  useReorder,
  useEditVerb,
} from "./catalogShared";
import { useAdminList, useMutation } from "./hooks";
import { DragHandle, PositionBadge, Sortable, usePagedSort } from "./Sortable";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  LocInput,
  Notice,
  PageHeader,
  Pagination,
  Select,
  DEFAULT_LANG,
  Toggle,
  anyLang,
  fmtUSD,
  locText,
  usePaged,
  useUi,
} from "./ui";
import { usePermission } from "./permissions";
import { slugSource, useAutoFill } from "./translate";
import TipNotice from "./TipNotice";

const VISA = "/admin/visa-types";
const FT = "/admin/fast-track";
const TAGS = ["services"];
const VISA_PAGE = 8; // 4 hàng × 2 cột
const FT_PAGE = 10;
const L = () => ({ en: "", zh: "", vi: "" });

/**
 * 5 sân bay có fast-track. `code` là khoá lưu trong dữ liệu (giữ nguyên), chỉ dùng nội bộ —
 * giao diện hiện tên thành phố + tên sân bay tiếng Việt.
 */
export const AIRPORTS = [
  { code: "SGN", city: "TP.HCM", airport: "Tân Sơn Nhất", label: "TP.HCM (Tân Sơn Nhất)" },
  { code: "HAN", city: "Hà Nội", airport: "Nội Bài", label: "Hà Nội (Nội Bài)" },
  { code: "DAD", city: "Đà Nẵng", airport: "", label: "Đà Nẵng" },
  { code: "CXR", city: "Nha Trang", airport: "Cam Ranh", label: "Nha Trang (Cam Ranh)" },
  { code: "PQC", city: "Phú Quốc", airport: "", label: "Phú Quốc" },
];

const GROUPS = [
  { value: "arrival", label: "Chiều đến", Icon: PlaneLanding },
  { value: "departure", label: "Chiều đi", Icon: PlaneTakeoff },
  { value: "addon", label: "Dịch vụ cộng thêm", Icon: Sparkles },
];

const EMPTY_VISA = {
  key: "",
  name: L(),
  stay: L(),
  processing: L(),
  fee: L(),
  note: L(),
  order: 0,
  isActive: true,
};

const EMPTY_FT = {
  key: "",
  group: "arrival",
  name: L(),
  desc: L(),
  prices: Object.fromEntries(AIRPORTS.map((a) => [a.code, null])),
  popular: false,
  vip: false,
  order: 0,
  isActive: true,
};

const visaPayload = (d) => ({
  key: d.key,
  name: d.name,
  stay: d.stay,
  processing: d.processing,
  fee: d.fee,
  note: d.note,
  order: Number(d.order) || 0,
  isActive: d.isActive,
});

const ftPayload = (d) => ({
  key: d.key,
  group: d.group,
  name: d.name,
  desc: d.desc,
  prices: Object.fromEntries(
    AIRPORTS.map(({ code }) => {
      const v = d.prices?.[code];
      return [code, v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v)];
    }),
  ),
  popular: d.popular,
  vip: d.vip,
  order: Number(d.order) || 0,
  isActive: d.isActive,
});

const patchItem = (list) => (doc) =>
  list.setItems((xs) => xs.map((x) => (x.id === doc.id ? doc : x)));

export default function ServicesVisaPage() {
  const { canEdit } = usePermission("visa");
  const visas = useAdminList(VISA, { limit: 100, sort: "order" });
  const fts = useAdminList(FT, { limit: 200, sort: "order" });
  const [visa, setVisa] = useState(null);
  const [ft, setFt] = useState(null);
  const [savedFt, setSavedFt] = useState(null); // gói vừa lưu → nhóm chứa nó tự sang đúng trang + nháy viền
  const removeVisa = useRemove(VISA, "loại visa", TAGS, visas.reload);
  const reorderVisa = useReorder(visas, VISA, TAGS);
  const visaPaged = usePaged(visas.items, VISA_PAGE);
  const visaSort = usePagedSort({ all: visas.items, paged: visaPaged, onReorder: reorderVisa });

  return (
    <>
      <PageHeader
        title="Visa & fast-track"
        description="Gói đón tiễn nhanh tại sân bay (fast-track) và các loại visa Việt Nam, hiện trên trang Visa & fast-track của website."
      />

      {canEdit && (
        <TipNotice id="sort-visa" className="mb-4">
          Giữ và kéo để đổi thứ tự, hoặc bấm số thứ tự để chuyển nhanh tới vị trí bất kỳ.
        </TipNotice>
      )}

      {/* Cùng thứ tự với trang Visa & fast-track: gói fast-track ở đầu trang, bảng loại visa ở dưới */}
      <div className="space-y-6">
        <Card
          title="Gói fast-track"
          description="Giá tính bằng USD theo từng sân bay. Để trống thì website hiện “Giá liên hệ”."
          actions={
            canEdit && (
              <Button size="sm" icon={Plus} onClick={() => setFt(EMPTY_FT)}>
                Thêm gói
              </Button>
            )
          }
          bodyClassName="p-0"
        >
          {fts.error ? (
            <Notice tone="error" className="m-4">
              {fts.error}
            </Notice>
          ) : fts.loading && !fts.items.length ? (
            <LoadingBlock />
          ) : !fts.items.length ? (
            <EmptyState icon={PlaneLanding} title="Chưa có gói fast-track" />
          ) : (
            <div className="divide-y divide-slate-100">
              {GROUPS.map((g) => (
                <FastTrackGroup
                  key={g.value}
                  group={g}
                  list={fts}
                  reveal={savedFt}
                  onEdit={setFt}
                  onAdd={() => setFt({ ...EMPTY_FT, group: g.value })}
                />
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Loại visa"
          description="Thời gian lưu trú, thời gian xử lý, phí và ghi chú của từng loại visa."
          actions={
            canEdit && (
              <Button size="sm" icon={Plus} onClick={() => setVisa(EMPTY_VISA)}>
                Thêm loại visa
              </Button>
            )
          }
          bodyClassName="p-4 sm:p-5"
        >
          {visas.error ? (
            <Notice tone="error">{visas.error}</Notice>
          ) : visas.loading && !visas.items.length ? (
            <LoadingBlock />
          ) : !visas.items.length ? (
            <EmptyState icon={Stamp} title="Chưa có loại visa" />
          ) : (
            <Sortable
              items={visaPaged.items}
              getId={(v) => v.id}
              layout="grid"
              className="grid gap-5 lg:grid-cols-2"
              onReorder={visaSort.onPageReorder}
              highlight={visaSort.flash}
              disabled={!canEdit}
            >
              {(v, i, drag) => (
                <article
                  className={cn(
                    "@container flex h-full flex-col rounded-2xl bg-white ring-1 ring-slate-200 transition-shadow hover:shadow-[0_10px_30px_-18px_rgba(15,23,42,0.35)]",
                    drag.dragging && "ring-2 ring-brand-400",
                  )}
                >
                  <div {...drag.handle} className="flex-1 px-5 pt-5 pb-4 outline-none">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                        <Stamp className="size-5" />
                      </span>
                      <p className="min-w-0 flex-1 pt-2 text-[15px] leading-snug font-semibold text-slate-900">
                        {locText(v.name)}
                      </p>
                      {canEdit && (
                        <span className="flex shrink-0 items-center gap-0.5 pt-1">
                          <GripVertical className="size-4 text-slate-400" aria-hidden="true" />
                          <PositionBadge {...visaSort.badge(v, i)} />
                        </span>
                      )}
                    </div>
                    <dl className="mt-4 grid divide-y divide-slate-100 rounded-xl bg-slate-50/80 px-3.5 ring-1 ring-slate-100 @[30rem]:grid-cols-3 @[30rem]:divide-x @[30rem]:divide-y-0 @[30rem]:px-0">
                      {[
                        { Icon: CalendarDays, label: "Lưu trú", text: locText(v.stay) },
                        { Icon: Clock, label: "Xử lý", text: locText(v.processing) },
                        { Icon: Wallet, label: "Phí", text: locText(v.fee) },
                      ].map((r) => (
                        <div
                          key={r.label}
                          className="flex gap-3 py-2.5 @[30rem]:px-4 @[30rem]:py-3.5"
                        >
                          <r.Icon className="mt-0.5 size-4 shrink-0 text-brand-600/70" />
                          <div className="min-w-0 flex-1">
                            <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                              {r.label}
                            </dt>
                            <dd className="mt-0.5 text-[13px] leading-relaxed font-medium text-slate-700">
                              {r.text || "—"}
                            </dd>
                          </div>
                        </div>
                      ))}
                    </dl>
                  </div>
                  <footer className="border-t border-slate-100 px-4 py-2.5">
                    <ItemActions
                      path={VISA}
                      item={v}
                      tags={TAGS}
                      onDone={patchItem(visas)}
                      onEdit={() => setVisa(v)}
                      onRemove={() => removeVisa(v)}
                    />
                  </footer>
                </article>
              )}
            </Sortable>
          )}
          <Pagination bare unit="loại visa" meta={visaPaged.meta} onPage={visaPaged.setPage} />
        </Card>
      </div>

      {visa && (
        <VisaEditor
          initial={visa}
          nextOrder={visas.items.length + 1}
          onClose={() => setVisa(null)}
          onSaved={(id) => {
            setVisa(null);
            visaSort.reveal(id); // mục vừa lưu: sang đúng trang + nháy viền
            visas.reload();
          }}
        />
      )}
      {ft && (
        <FastTrackEditor
          initial={ft}
          all={fts.items}
          onClose={() => setFt(null)}
          onSaved={(id) => {
            setFt(null);
            setSavedFt({ id });
            fts.reload();
          }}
        />
      )}
    </>
  );
}

// độ rộng cột dùng chung cho hàng tiêu đề và hàng dữ liệu (màn hình rộng)
const COL_PRICES = "grid w-full grid-cols-5 gap-2 xl:w-[460px] xl:flex-none";
const COL_ACTIONS = "w-full xl:w-[196px] xl:flex-none xl:pl-4";

/** 1 nhóm gói fast-track: các hàng kéo – thả được, phân trang riêng */
function FastTrackGroup({ group: g, list, onEdit, onAdd, reveal }) {
  const rows = list.items.filter((x) => x.group === g.value);
  const paged = usePaged(rows, FT_PAGE);
  const remove = useRemove(FT, "gói fast-track", TAGS, list.reload);
  const reorder = useReorder(list, FT, TAGS);
  const sort = usePagedSort({ all: rows, paged, onReorder: reorder });
  const [revealed, setRevealed] = useState(null);
  if (reveal && reveal !== revealed) {
    setRevealed(reveal);
    sort.reveal(reveal.id); // chỉ nhóm chứa gói đó mới tìm thấy → chuyển trang + nháy viền
  }
  const { canEdit } = usePermission("visa");

  return (
    <section className="py-4">
      <div className="mb-2 flex items-center justify-between gap-3 px-4 sm:px-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <span className="grid size-7 place-items-center rounded-lg bg-brand-50 text-brand-700">
            <g.Icon className="size-4" />
          </span>
          {g.label}
          <span className="text-xs font-medium text-slate-400">({rows.length})</span>
        </h3>
        {canEdit && (
          <Button variant="ghost" size="sm" icon={Plus} onClick={onAdd}>
            Thêm
          </Button>
        )}
      </div>

      {!rows.length ? (
        <p className="px-4 text-xs text-slate-400 sm:px-5">Chưa có gói nào.</p>
      ) : (
        <>
          <div className="hidden items-end gap-3 px-5 pb-1.5 text-xs font-semibold text-slate-500 xl:flex">
            <span className="w-16 shrink-0" />
            <span className="flex-1">Gói</span>
            <span className={COL_PRICES}>
              {AIRPORTS.map((a) => (
                <span key={a.code} className="text-center leading-tight" title={a.label}>
                  <span className="block text-slate-700">{a.city}</span>
                  <span className="block min-h-[1.1em] text-[11px] font-normal text-slate-400">
                    {a.airport}
                  </span>
                </span>
              ))}
            </span>
            <span className={COL_ACTIONS} />
          </div>
          <Sortable
            items={paged.items}
            getId={(x) => x.id}
            className="divide-y divide-slate-100 border-t border-slate-100"
            onReorder={sort.onPageReorder}
            highlight={sort.flash}
            disabled={!canEdit}
          >
            {(x, i, drag) => (
              <div
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-2.5 bg-white px-3 py-2.5 sm:px-5 xl:flex-nowrap",
                  drag.dragging && "rounded-xl ring-2 ring-brand-400",
                )}
              >
                <span className="flex shrink-0 items-center gap-1">
                  {canEdit && (
                    <>
                      <DragHandle {...drag.handle} />
                      <PositionBadge {...sort.badge(x, i)} />
                    </>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                    {locText(x.name)}
                    {x.popular && <Badge tone="amber">Phổ biến</Badge>}
                    {x.vip && <Badge tone="violet">VIP</Badge>}
                  </p>
                </div>
                <div className={COL_PRICES}>
                  {AIRPORTS.map((a) => (
                    <div
                      key={a.code}
                      className="rounded-lg bg-slate-50 py-1.5 text-center whitespace-nowrap tabular-nums xl:bg-transparent xl:py-0"
                    >
                      <span
                        className="block truncate px-0.5 text-[10px] font-semibold text-slate-500 xl:hidden"
                        title={a.label}
                      >
                        {a.city}
                      </span>
                      {x.prices?.[a.code] == null ? (
                        <span className="text-xs text-slate-400">Liên hệ</span>
                      ) : (
                        <span className="text-sm font-semibold text-slate-800">
                          {fmtUSD(x.prices[a.code])}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <ItemActions
                  className={COL_ACTIONS}
                  path={FT}
                  item={x}
                  tags={TAGS}
                  onDone={patchItem(list)}
                  onEdit={() => onEdit(x)}
                  onRemove={() => remove(x)}
                />
              </div>
            )}
          </Sortable>
          <Pagination
            bare
            unit="gói"
            className="px-4 pt-3 sm:px-5"
            meta={paged.meta}
            onPage={paged.setPage}
          />
        </>
      )}
    </section>
  );
}

function useEditor(initial, empty, path, label) {
  const isNew = !initial.id;
  const [d, setD] = useState({ ...empty, ...initial });
  const [lang, setLang] = useState(DEFAULT_LANG);
  const [keyTouched, setKeyTouched] = useState(!isNew);
  const { run, busy } = useMutation(TAGS);
  const autoFill = useAutoFill();
  const { toast } = useUi();
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const setName = (name) => set({ name, ...(!keyTouched && { key: slugify(slugSource(name)) }) });

  const save = async (toPayload, onSaved) => {
    if (!anyLang(d.name))
      return toast(`Vui lòng nhập tên ${label} ở ít nhất một ngôn ngữ`, "error");
    const { value: v, failed } = await autoFill.fill(d, { lang });
    if (v !== d) setD(v);
    const key = v.key || slugify(slugSource(v.name));
    if (!key) return toast("Vui lòng nhập mã", "error");
    if (key !== v.key) set({ key });
    const body = toPayload({ ...v, key });
    const ok = await run(
      () =>
        isNew
          ? api(path, { method: "POST", body })
          : api(`${path}/${d.id}`, { method: "PUT", body }),
      isNew ? `Đã thêm ${label}` : `Đã lưu ${label}`,
    );
    if (!ok) return;
    if (failed)
      autoFill.offerRetry((t) =>
        api(`${path}/${ok.data?.id ?? d.id}`, {
          method: "PUT",
          body: { ...toPayload({ ...t, key }), order: body.order },
        }),
      );
    onSaved(ok.data?.id ?? d.id);
  };
  return {
    isNew,
    d,
    setD,
    set,
    setName,
    lang,
    setLang,
    setKeyTouched,
    busy: busy || autoFill.busy,
    save,
  };
}

/** Ô bật/tắt dạng thẻ — giống popup Sửa loại xe */
const TOGGLE_CARD = "rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-100";

function KeyField({ e, hint }) {
  return (
    <Field label="Mã (không dấu)" required hint={hint}>
      <Input
        value={e.d.key}
        onChange={(ev) => {
          e.setKeyTouched(true);
          e.set({ key: slugify(ev.target.value) });
        }}
      />
    </Field>
  );
}

function VisaEditor({ initial, nextOrder, onClose, onSaved }) {
  const editVerb = useEditVerb();
  const e = useEditor(initial, EMPTY_VISA, VISA, "loại visa");
  const { d, set, lang } = e;
  return (
    <EditorModal
      title={e.isNew ? "Thêm loại visa" : `${editVerb}: ${locText(initial.name)}`}
      value={d}
      onClose={onClose}
      onSave={() =>
        e.save((x) => ({ ...visaPayload(x), ...(e.isNew && { order: nextOrder }) }), onSaved)
      }
      busy={e.busy}
    >
      <div className="space-y-5">
        <LangBar lang={lang} onLang={e.setLang} form={d} onForm={e.setD} />
        <Field label="Tên loại visa" required>
          <LocInput value={d.name} lang={lang} onChange={e.setName} />
        </Field>
        <Field label="Ghi chú" hint="Dòng chữ nhỏ ngay dưới tên loại visa.">
          <LocInput
            value={d.note}
            lang={lang}
            multiline
            rows={3}
            onChange={(note) => set({ note })}
          />
        </Field>
        {/* 3 thông tin ngắn cùng 1 hàng, không để ô "Phí" kéo dài hết chiều ngang */}
        <div className="grid items-start gap-4 sm:grid-cols-3">
          <Field label="Thời gian lưu trú" hint="VD: Tối đa 90 ngày, nhập cảnh nhiều lần">
            <LocInput value={d.stay} lang={lang} onChange={(stay) => set({ stay })} />
          </Field>
          <Field label="Thời gian xử lý" hint="VD: 3–5 ngày làm việc">
            <LocInput
              value={d.processing}
              lang={lang}
              onChange={(processing) => set({ processing })}
            />
          </Field>
          <Field label="Phí" hint="Ghi rõ đơn vị, VD: From 25 USD / person">
            <LocInput value={d.fee} lang={lang} onChange={(fee) => set({ fee })} />
          </Field>
        </div>

        <FormSection title="Cài đặt hiển thị" className="border-t border-slate-100 pt-5">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <KeyField e={e} hint="Tự tạo từ tên. Vd: evisa-30-days" />
            <div className="sm:pt-9">
              <Toggle
                checked={d.isActive}
                onChange={(isActive) => set({ isActive })}
                label="Hiện trên website"
              />
            </div>
          </div>
        </FormSection>
      </div>
    </EditorModal>
  );
}

function FastTrackEditor({ initial, all, onClose, onSaved }) {
  const editVerb = useEditVerb();
  const e = useEditor(
    { ...initial, prices: { ...EMPTY_FT.prices, ...initial.prices } },
    EMPTY_FT,
    FT,
    "gói fast-track",
  );
  const { d, set, lang } = e;
  const setPrice = (code, v) => set({ prices: { ...d.prices, [code]: v } });
  // gói mới / đổi nhóm → xếp cuối nhóm đó
  const payload = (x) => ({
    ...ftPayload(x),
    ...((e.isNew || x.group !== initial.group) && {
      order: all.filter((y) => y.group === x.group && y.id !== x.id).length + 1,
    }),
  });

  return (
    <EditorModal
      title={e.isNew ? "Thêm gói fast-track" : `${editVerb}: ${locText(initial.name)}`}
      value={e.d}
      onClose={onClose}
      onSave={() => e.save(payload, onSaved)}
      busy={e.busy}
    >
      {/* Theo thứ tự trên trang: chọn nhóm (tab) → tên gói → mô tả → giá theo sân bay */}
      <div className="space-y-5">
        <Field label="Nhóm" required hint="Gói hiện trong tab nhóm này trên website.">
          <Select value={d.group} onChange={(ev) => set({ group: ev.target.value })}>
            {GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </Field>
        <LangBar lang={lang} onLang={e.setLang} form={d} onForm={e.setD} />
        <Field label="Tên gói" required>
          <LocInput value={d.name} lang={lang} onChange={e.setName} />
        </Field>
        <Field label="Mô tả">
          <LocInput
            value={d.desc}
            lang={lang}
            multiline
            rows={3}
            onChange={(desc) => set({ desc })}
          />
        </Field>

        <FormSection title="Giá theo sân bay (USD)" className="border-t border-slate-100 pt-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {AIRPORTS.map((a) => (
              <label key={a.code} className="flex flex-col justify-end">
                <span className="mb-1 block text-xs leading-snug font-semibold text-slate-600">
                  {a.city}
                  {a.airport && (
                    <span className="block font-normal text-slate-400">Sân bay {a.airport}</span>
                  )}
                </span>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  placeholder="Liên hệ"
                  value={d.prices?.[a.code] ?? ""}
                  onChange={(ev) => setPrice(a.code, ev.target.value)}
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500">Để trống thì website hiện “Giá liên hệ”.</p>
        </FormSection>

        <FormSection title="Cài đặt hiển thị" className="border-t border-slate-100 pt-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className={TOGGLE_CARD}>
              <Toggle
                checked={d.isActive}
                onChange={(isActive) => set({ isActive })}
                label="Hiện trên website"
                hint="Tắt để tạm ẩn gói này."
              />
            </div>
            <div className={TOGGLE_CARD}>
              <Toggle
                checked={d.popular}
                onChange={(popular) => set({ popular })}
                label="Phổ biến"
                hint="Gắn nhãn “Phổ biến”."
              />
            </div>
            <div className={TOGGLE_CARD}>
              <Toggle
                checked={d.vip}
                onChange={(vip) => set({ vip })}
                label="VIP"
                hint="Gắn nhãn VIP."
              />
            </div>
          </div>
          <KeyField e={e} hint="Tự tạo từ tên. Vd: arrival-standard" />
        </FormSection>
      </div>
    </EditorModal>
  );
}
