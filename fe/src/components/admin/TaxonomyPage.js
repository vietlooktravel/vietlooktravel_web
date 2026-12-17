"use client";

import { useState } from "react";
import Image from "next/image";
import { Eye, FolderOpen, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { api } from "@/lib/api";
import { cn, slugify } from "@/lib/utils";
import { useAdminList, useMutation } from "./hooks";
import { DragHandle, PositionBadge, Sortable, usePagedSort } from "./Sortable";
import { AutoTranslate, slugSource, useAutoFill } from "./translate";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  ImageField,
  Input,
  LangTabs,
  LoadingBlock,
  LocInput,
  Modal,
  Notice,
  PageHeader,
  Pagination,
  DEFAULT_LANG,
  Toggle,
  anyLang,
  filledOf,
  locText,
  usePaged,
  useUi,
} from "./ui";
import VisibilityToggle from "./VisibilityToggle";
import { usePendingImages } from "./pendingImages";
import { ReadOnlyArea, usePermission } from "./permissions";
import { useConfirmClose } from "./catalogShared";
import TipNotice from "./TipNotice";

// đổi chuyên mục / tác giả → menu cẩm nang, trang chuyên mục, trang tác giả và thẻ bài viết đều đổi
const TAGS = ["taxonomy", "articles"];

const loc = () => ({ en: "", zh: "", vi: "" });

const KINDS = {
  category: {
    path: "/admin/categories",
    title: "Chuyên mục",
    noun: "chuyên mục",
    description: "Nhóm bài viết, hiện ở menu cẩm nang du lịch.",
    icon: FolderOpen,
    // tên chuyên mục là chữ thường → dịch được
    skipKeys: [],
    empty: () => ({
      slug: "",
      name: loc(),
      description: loc(),
      group: "",
      icon: "",
      order: 0,
      isActive: true,
    }),
    toPayload: (d) => ({
      slug: d.slug,
      name: d.name,
      description: d.description,
      group: d.group,
      icon: d.icon,
      order: Number(d.order) || 0,
      isActive: d.isActive,
    }),
    deleteNote:
      "Chuyên mục đang có bài viết thì không xoá được — hãy chuyển bài sang chuyên mục khác hoặc ẩn chuyên mục.",
  },
  author: {
    path: "/admin/authors",
    title: "Tác giả",
    noun: "tác giả",
    description: "Người viết, hiện ở cuối mỗi bài viết.",
    icon: UserRound,
    // họ tên là tên riêng → không dịch (chỉ dịch vai trò và giới thiệu)
    skipKeys: ["name"],
    empty: () => ({
      slug: "",
      name: loc(),
      role: loc(),
      bio: loc(),
      avatar: "",
      order: 0,
      isActive: true,
    }),
    toPayload: (d) => ({
      slug: d.slug,
      name: d.name,
      role: d.role,
      bio: d.bio,
      avatar: d.avatar,
      order: Number(d.order) || 0,
      isActive: d.isActive,
    }),
    deleteNote: "Bài viết của tác giả này sẽ không còn hiện tên tác giả.",
  },
};

export default function TaxonomyPage() {
  const { canEdit } = usePermission("taxonomy");
  return (
    <>
      <PageHeader
        title="Chuyên mục & tác giả"
        description="Chuyên mục và tác giả của bài viết trong cẩm nang du lịch."
      />
      {canEdit && (
        <TipNotice id="sort-taxonomy" className="mb-6">
          Giữ nút 6 chấm ở đầu dòng và kéo để đổi thứ tự, hoặc bấm số thứ tự để chuyển nhanh tới vị
          trí bất kỳ.
        </TipNotice>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <TaxonomyCard kind="category" />
        <TaxonomyCard kind="author" />
      </div>
    </>
  );
}

function TaxonomyCard({ kind }) {
  const cfg = KINDS[kind];
  const { canEdit, canDelete } = usePermission("taxonomy");
  const { confirm } = useUi();
  const list = useAdminList(cfg.path, { limit: 200, sort: "order" });
  const [editing, setEditing] = useState(null);
  const { run } = useMutation(TAGS);
  const paged = usePaged(list.items, PAGE_SIZE);

  /** Lưu thứ tự mới của danh sách đầy đủ (sau khi kéo – thả hoặc chuyển tới vị trí khác) */
  const reorder = async (next) => {
    const before = list.items;
    const ordered = next.map((x, i) => ({ ...x, order: i }));
    list.setItems(() => ordered);
    const ok = await run(
      () =>
        api(`${cfg.path}/order`, {
          method: "PATCH",
          body: { items: ordered.map((x) => ({ id: x.id, order: x.order })) },
        }),
      "Đã lưu thứ tự mới",
      { retry: () => reorder(next) },
    );
    if (!ok) list.setItems(() => before);
  };
  const sort = usePagedSort({ all: list.items, paged, onReorder: reorder });
  const nextOrder = list.items.reduce((m, x) => Math.max(m, (Number(x.order) || 0) + 1), 0);

  const remove = async (d) => {
    const ok = await confirm({
      title: `Xoá ${cfg.noun}?`,
      message: `"${locText(d.name)}" sẽ bị xoá. ${cfg.deleteNote}`,
      confirmText: "Xoá",
      danger: true,
    });
    if (!ok) return;
    if (await run(() => api(`${cfg.path}/${d.id}`, { method: "DELETE" }), `Đã xoá ${cfg.noun}`))
      list.reload();
  };

  return (
    <Card
      title={cfg.title}
      description={cfg.description}
      icon={cfg.icon}
      bodyClassName="p-0 sm:p-0"
      actions={
        canEdit && (
          <Button
            size="sm"
            icon={Plus}
            onClick={() => setEditing({ ...cfg.empty(), order: nextOrder })}
          >
            Thêm {cfg.noun}
          </Button>
        )
      }
    >
      {list.error && (
        <Notice tone="error" className="m-4">
          {list.error}
        </Notice>
      )}
      {list.loading && !list.items.length ? (
        <LoadingBlock />
      ) : !list.items.length ? (
        <EmptyState icon={cfg.icon} title={`Chưa có ${cfg.noun}`} />
      ) : (
        <Sortable
          items={paged.items}
          getId={byId}
          onReorder={sort.onPageReorder}
          highlight={sort.flash}
          className="divide-y divide-slate-100"
          disabled={!canEdit}
        >
          {(d, i, drag) => (
            <div
              className={cn(
                "flex flex-wrap items-center gap-x-3 gap-y-2 bg-white py-3 pr-4 pl-2 sm:pr-5 sm:pl-3",
                drag.dragging && "ring-1 ring-brand-300",
              )}
            >
              {canEdit && (
                <span className="flex shrink-0 items-center gap-1">
                  <DragHandle {...drag.handle} />
                  <PositionBadge {...sort.badge(d, i)} />
                </span>
              )}
              {kind === "author" && (
                <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 text-brand-600">
                  {d.avatar ? (
                    <Image src={d.avatar} alt="" fill sizes="40px" className="object-cover" />
                  ) : (
                    <UserRound className="size-5" />
                  )}
                </span>
              )}
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate font-semibold text-slate-900">{locText(d.name) || d.slug}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {kind === "author" && locText(d.role) && <span>{locText(d.role)}</span>}
                  {kind === "category" && (
                    <span className="line-clamp-1">
                      {locText(d.description) || "Chưa có mô tả"}
                    </span>
                  )}
                  {!d.name?.zh && <Badge tone="amber">Thiếu bản 中文</Badge>}
                  {!d.name?.vi && <Badge tone="amber">Thiếu bản VI</Badge>}
                </p>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <VisibilityToggle
                  path={cfg.path}
                  item={d}
                  tags={TAGS}
                  onDone={(doc) =>
                    list.setItems((xs) => xs.map((x) => (x.id === doc.id ? doc : x)))
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditing(d)}
                  aria-label={canEdit ? "Sửa" : "Xem"}
                  title={canEdit ? "Sửa" : "Xem"}
                >
                  {canEdit ? <Pencil className="size-4" /> : <Eye className="size-4" />}
                </Button>
                {canDelete && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(d)}
                    aria-label="Xoá"
                    className="text-sun-600"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </Sortable>
      )}
      <Pagination meta={paged.meta} onPage={paged.setPage} unit={cfg.noun} />

      {editing && (
        <TaxonomyEditor
          kind={kind}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            setEditing(null);
            sort.reveal(id); // mục vừa lưu: sang đúng trang + nháy viền
            list.reload();
          }}
        />
      )}
    </Card>
  );
}

const PAGE_SIZE = 8;
const byId = (x) => x.id;

function TaxonomyEditor({ kind, initial, onClose, onSaved }) {
  const cfg = KINDS[kind];
  const isNew = !initial.id;
  const base = cfg.empty();
  const [d, setD] = useState(() => {
    const merged = { ...base, ...initial };
    for (const k of Object.keys(base))
      if (base[k] && typeof base[k] === "object") merged[k] = { ...base[k], ...initial[k] };
    return merged;
  });
  const [lang, setLang] = useState(DEFAULT_LANG);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const { toast } = useUi();
  const { run, busy } = useMutation(TAGS);
  const autoFill = useAutoFill();
  const images = usePendingImages(d);
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const { canEdit } = usePermission("taxonomy");
  const close = useConfirmClose(d, onClose); // đã sửa mà chưa lưu → hỏi trước khi đóng

  const save = async () => {
    if (!anyLang(d.name)) return toast("Vui lòng nhập tên ở ít nhất một ngôn ngữ", "error");
    // họ tên (không dịch) → ngôn ngữ còn trống dùng y nguyên tên đã nhập
    const same = anyLang(d.name, lang);
    const named = cfg.skipKeys.includes("name")
      ? {
          ...d,
          name: Object.fromEntries(["en", "zh", "vi"].map((l) => [l, d.name?.[l]?.trim() || same])),
        }
      : d;
    const { value: v, failed } = await autoFill.fill(named, { lang, skipKeys: cfg.skipKeys });
    if (v !== d) setD(v);
    const slug = v.slug || slugify(slugSource(v.name));
    if (!slug) return toast("Vui lòng nhập đường dẫn trang", "error");
    if (slug !== v.slug) set({ slug });
    // ảnh vừa chọn chỉ được lưu vào kho ảnh lúc này
    const body = await images.prepare(cfg.toPayload({ ...v, slug }));
    if (!body) return;
    const ok = await run(
      () =>
        isNew
          ? api(cfg.path, { method: "POST", body })
          : api(`${cfg.path}/${d.id}`, { method: "PUT", body }),
      isNew ? `Đã thêm ${cfg.noun}` : `Đã lưu ${cfg.noun}`,
    );
    if (!ok) return;
    if (failed)
      autoFill.offerRetry((t) =>
        api(`${cfg.path}/${ok.data?.id ?? d.id}`, {
          method: "PUT",
          body: cfg.toPayload({ ...t, slug }),
        }),
      );
    onSaved(ok.data?.id ?? d.id);
  };

  const nameField = (
    <Field label={kind === "author" ? "Họ tên" : "Tên chuyên mục"} required>
      <LocInput
        value={d.name}
        lang={lang}
        onChange={(name) => set({ name, ...(!slugTouched && { slug: slugify(slugSource(name)) }) })}
      />
    </Field>
  );

  return (
    <Modal
      open
      size="lg"
      onClose={close}
      title={
        isNew ? (
          `Thêm ${cfg.noun}`
        ) : d.slug ? (
          <>
            {canEdit ? "Sửa" : "Xem"}:{" "}
            <a
              href={`/travel-guide/${kind === "author" ? "author" : "category"}/${encodeURIComponent(d.slug)}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Mở trang trên website ở tab mới"
              className="no-underline transition-colors hover:text-brand-600"
            >
              {locText(initial.name)}
            </a>
          </>
        ) : (
          `${canEdit ? "Sửa" : "Xem"}: ${locText(initial.name)}`
        )
      }
      footer={
        canEdit ? (
          <>
            <Button variant="secondary" onClick={close}>
              Huỷ
            </Button>
            <Button onClick={save} loading={busy || autoFill.busy || images.busy}>
              {images.label || "Lưu"}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={close}>
            Đóng
          </Button>
        )
      }
    >
      <ReadOnlyArea readOnly={!canEdit}>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-700">Nội dung theo ngôn ngữ</p>
            <div className="flex items-center gap-2">
              <AutoTranslate
                lang={lang}
                value={d}
                skipKeys={cfg.skipKeys}
                onChange={(next) =>
                  setD({
                    ...next,
                    ...(!slugTouched &&
                      !next.slug &&
                      slugSource(next.name) && { slug: slugify(slugSource(next.name)) }),
                  })
                }
                className="rounded-full"
                label={
                  <>
                    <span className="sm:hidden">Dịch</span>
                    <span className="hidden sm:inline">Dịch tự động</span>
                  </>
                }
              />
              <LangTabs value={lang} onChange={setLang} filled={filledOf(d.name)} />
            </div>
          </div>
          {/* Thứ tự theo đầu trang chuyên mục / tác giả trên website; cài đặt hiển thị ở cuối */}
          {kind === "category" ? (
            <>
              {nameField}
              <Field label="Mô tả" hint="Hiện ở đầu trang chuyên mục">
                <LocInput
                  value={d.description}
                  lang={lang}
                  multiline
                  rows={3}
                  onChange={(description) => set({ description })}
                />
              </Field>
            </>
          ) : (
            <>
              {/* Ảnh vuông nhỏ đặt cạnh họ tên + vai trò (điện thoại: họ tên trước, ảnh sau) — không để trống nửa phải */}
              <div className="grid gap-x-6 gap-y-5 sm:grid-cols-[180px_minmax(0,1fr)]">
                <Field
                  label="Ảnh đại diện"
                  hint="Ảnh vuông, tối thiểu 400px"
                  className="order-2 sm:order-none"
                >
                  <div className="max-w-[180px]">
                    <ImageField
                      value={d.avatar}
                      onChange={(avatar) => set({ avatar })}
                      folder="authors"
                      aspect="aspect-square"
                      crop={{ width: 400 }}
                    />
                  </div>
                </Field>
                <div className="order-1 space-y-5 sm:order-none">
                  {nameField}
                  <Field label="Vai trò" hint="Hiện dưới họ tên. VD: Travel Writer, Tour Expert">
                    <LocInput value={d.role} lang={lang} onChange={(role) => set({ role })} />
                  </Field>
                </div>
              </div>
              <Field label="Giới thiệu ngắn" hint="Hiện dưới ảnh đại diện và ở cuối mỗi bài viết">
                <LocInput
                  value={d.bio}
                  lang={lang}
                  multiline
                  rows={4}
                  onChange={(bio) => set({ bio })}
                />
              </Field>
            </>
          )}

          <section className="space-y-4 border-t border-slate-100 pt-5">
            <p className="text-sm font-bold text-slate-800">Cài đặt hiển thị</p>
            {/* Đường dẫn + nút hiện cùng 1 hàng (giống popup loại visa, khu vực xe) */}
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field
                label="Đường dẫn trang"
                required
                hint="Phần cuối của địa chỉ trang, viết không dấu"
              >
                <Input
                  value={d.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    set({ slug: slugify(e.target.value) });
                  }}
                />
              </Field>
              <div className="sm:pt-9">
                <Toggle
                  checked={d.isActive}
                  onChange={(isActive) => set({ isActive })}
                  label="Hiện trên website"
                />
              </div>
            </div>
          </section>
        </div>
      </ReadOnlyArea>
    </Modal>
  );
}
