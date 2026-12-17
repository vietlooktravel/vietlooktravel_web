"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Hotel, Send, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Chips,
  Counter,
  DateInput,
  Field,
  FormError,
  Captcha,
  Honeypot,
  Input,
  PhoneInput,
  Select,
  SuccessPanel,
  Textarea,
  formMsg,
  useEnquiry,
  validate as validateFields,
} from "./fields";
import ConsentCheckbox, {
  consentError,
  dropConsentError,
  focusFirstError,
  hasFieldErrors,
} from "./ConsentCheckbox";

// Kênh liên hệ ưu tiên: giá trị gửi về CMS giữ nguyên ("Phone"), chỉ chữ hiển thị theo ngôn ngữ
const PHONE_LABEL = { en: "Phone", zh: "电话", vi: "Điện thoại" };
// Loại chuyến / sở thích: gửi MÃ cố định (CMS hiện chữ tiếng Việt) — cùng thứ tự với t.tripTypes / t.interestOptions
// trong từ điển; khớp PLANNER_OPTIONS ở be/src/emails/labels.js
const TRIP_TYPES = ["private", "group", "corporate", "b2b"];
const INTERESTS = ["culture", "nature", "beach", "food", "cruise", "photo", "family", "honeymoon"];
const codeOptions = (codes, labels) =>
  codes.map((value, i) => ({ value, label: labels[i] ?? value }));

/**
 * Form thiết kế tour nhiều bước: số ngày, số khách, hạng khách sạn 3–5★, ngân sách,
 * điểm đến mong muốn, ngày đi, yêu cầu riêng.
 */
export default function TripPlannerForm({ lang, t, c, destinationOptions, compact, className }) {
  const formRef = useRef(null);
  const { status, code, submit, reset, error: sendError } = useEnquiry("planner", lang);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [errs, setErrs] = useState({});
  const [data, setData] = useState({
    destinations: [],
    arrival: "",
    flexible: false,
    days: 10,
    adults: 2,
    children: 0,
    hotel: "4",
    tripType: TRIP_TYPES[0],
    interests: [],
    budget: "1000-2000",
    requests: "",
    name: "",
    email: "",
    phone: "",
    nationality: "",
    contactVia: "Email",
    consent: false,
  });
  const set = (k) => (v) =>
    setData((d) => ({
      ...d,
      [k]: v?.target ? (v.target.type === "checkbox" ? v.target.checked : v.target.value) : v,
    }));

  const steps = t.steps;
  // Kiểm tra theo từng bước; lỗi ô nào báo ngay dưới ô đó
  const validate = () => {
    if (step === 0) {
      if (data.destinations.length === 0) return { msg: t.destinationsHint, errs: {} };
      const e = validateFields({ name: "x", arrival: data.arrival }, lang, {
        email: "optional",
        dates: { arrival: false },
      });
      return { msg: e.arrival ? formMsg(lang).fix : "", errs: e };
    }
    if (step === 3) {
      // Ô đồng ý chỉ bắt buộc ở bước cuối (bước có nút gửi)
      const e = { ...validateFields(data, lang), ...consentError(data.consent, c) };
      return { msg: hasFieldErrors(e) ? formMsg(lang).fix : "", errs: e };
    }
    return { msg: "", errs: {} };
  };
  const next = async () => {
    const { msg, errs: e } = validate();
    setError(msg);
    setErrs(e);
    if (msg || Object.keys(e).length) return focusFirstError(formRef.current);
    if (step < steps.length - 1) setStep(step + 1);
    else await submit(data, formRef.current);
  };

  if (status === "success") {
    return (
      <SuccessPanel
        title={t.successTitle}
        text={t.successText}
        code={code}
        labels={c}
        onReset={() => {
          reset();
          setStep(0);
        }}
      />
    );
  }

  const hotelCards = [
    { value: "3", label: t.hotel3, stars: 3 },
    { value: "4", label: t.hotel4, stars: 4 },
    { value: "5", label: t.hotel5, stars: 5 },
  ];
  const budgets = ["500-1000", "1000-2000", "2000-3500", "3500+"];

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        next();
      }}
      className={cn(
        "relative rounded-2xl bg-white p-5 shadow-[0_20px_60px_-30px_rgba(15,62,95,0.45)] ring-1 ring-border sm:p-8",
        className,
      )}
      noValidate
    >
      <Honeypot />

      {/* Thanh tiến trình */}
      <ol className="mb-8 grid grid-cols-4 gap-2">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-col gap-2">
            <span
              className={cn(
                "h-1.5 rounded-full transition-colors duration-500",
                i <= step ? "bg-sun-500" : "bg-border",
              )}
            />
            <span
              className={cn(
                "flex items-center gap-1.5 text-xs font-semibold sm:text-sm",
                i === step ? "text-ink" : "text-muted",
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full text-[0.7rem]",
                  i < step
                    ? "bg-brand-600 text-white"
                    : i === step
                      ? "bg-sun-500 text-white"
                      : "bg-surface text-muted",
                )}
              >
                {i < step ? <Check className="size-3" /> : i + 1}
              </span>
              <span className={cn(compact ? "hidden" : "hidden sm:inline")}>{s}</span>
            </span>
          </li>
        ))}
      </ol>

      <div key={step} className="animate-fade-up space-y-6">
        {step === 0 && (
          <>
            <Field label={t.destinations} hint={t.destinationsHint} required>
              <Chips
                multiple
                options={destinationOptions}
                value={data.destinations}
                onChange={set("destinations")}
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t.startDate} htmlFor="tp-arrival" error={errs.arrival}>
                <DateInput
                  id="tp-arrival"
                  lang={lang}
                  value={data.arrival}
                  onChange={set("arrival")}
                  aria-invalid={!!errs.arrival}
                />
                <label className="mt-2 flex items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    checked={data.flexible}
                    onChange={set("flexible")}
                    className="size-4 accent-brand-600"
                  />
                  {t.flexible}
                </label>
              </Field>
              <Field label={`${t.tripLength}: ${data.days}`} htmlFor="tp-days">
                <input
                  id="tp-days"
                  type="range"
                  min={1}
                  max={30}
                  value={data.days}
                  onChange={(e) => set("days")(+e.target.value)}
                  className="mt-4 w-full accent-sun-500"
                />
                <div className="flex justify-between text-xs text-muted">
                  <span>1</span>
                  <span>7</span>
                  <span>14</span>
                  <span>21</span>
                  <span>30</span>
                </div>
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t.adults}>
                <Counter value={data.adults} min={1} onChange={set("adults")} label={t.adults} />
              </Field>
              <Field label={t.children}>
                <Counter value={data.children} onChange={set("children")} label={t.children} />
              </Field>
            </div>
            <Field label={t.hotelClass}>
              <div className="grid gap-3 sm:grid-cols-3">
                {hotelCards.map((h) => (
                  <button
                    key={h.value}
                    type="button"
                    aria-pressed={data.hotel === h.value}
                    onClick={() => set("hotel")(h.value)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border-2 p-4 text-left transition",
                      data.hotel === h.value
                        ? "border-brand-600 bg-brand-50"
                        : "border-border hover:border-brand-300",
                    )}
                  >
                    <Hotel
                      className={cn(
                        "size-7",
                        data.hotel === h.value ? "text-brand-600" : "text-muted",
                      )}
                    />
                    <span>
                      <span className="flex text-amber-brand">
                        {Array.from({ length: h.stars }, (_, i) => (
                          <Star key={i} className="size-3.5 fill-current" />
                        ))}
                      </span>
                      <span className="text-sm font-semibold text-ink">{h.label}</span>
                    </span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t.tripType}>
              <Chips
                options={codeOptions(TRIP_TYPES, t.tripTypes)}
                value={data.tripType}
                onChange={set("tripType")}
              />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <Field label={t.interests}>
              <Chips
                multiple
                options={codeOptions(INTERESTS, t.interestOptions)}
                value={data.interests}
                onChange={set("interests")}
              />
            </Field>
            <Field label={t.budget}>
              <Chips
                options={budgets.map((b) => ({ value: b, label: `${b} USD` }))}
                value={data.budget}
                onChange={set("budget")}
              />
            </Field>
            <Field label={t.requests} hint={t.requestsHint} htmlFor="tp-req">
              <Textarea id="tp-req" value={data.requests} onChange={set("requests")} rows={4} />
            </Field>
          </>
        )}

        {step === 3 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t.fullName} required htmlFor="tp-name" error={errs.name}>
              <Input
                id="tp-name"
                value={data.name}
                onChange={set("name")}
                autoComplete="name"
                aria-invalid={!!errs.name}
              />
            </Field>
            <Field label="Email" required htmlFor="tp-email" error={errs.email}>
              <Input
                id="tp-email"
                type="email"
                value={data.email}
                onChange={set("email")}
                autoComplete="email"
                aria-invalid={!!errs.email}
              />
            </Field>
            <Field label={t.phone} htmlFor="tp-phone" error={errs.phone}>
              <PhoneInput
                id="tp-phone"
                value={data.phone}
                onChange={set("phone")}
                aria-invalid={!!errs.phone}
              />
            </Field>
            <Field label={t.nationality} htmlFor="tp-nat">
              <Input
                id="tp-nat"
                value={data.nationality}
                onChange={set("nationality")}
                autoComplete="country-name"
              />
            </Field>
            <Field label={t.contactVia} className="sm:col-span-2" htmlFor="tp-via">
              <Select id="tp-via" value={data.contactVia} onChange={set("contactVia")}>
                {["Email", "WhatsApp", "WeChat", "Zalo", "Phone"].map((x) => (
                  <option key={x} value={x}>
                    {x === "Phone" ? (PHONE_LABEL[lang] ?? x) : x}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="text-xs text-muted sm:col-span-2">{c.noOnlinePayment}</p>
            <ConsentCheckbox
              id="tp-consent"
              lang={lang}
              c={c}
              checked={data.consent}
              onChange={(v) => {
                set("consent")(v);
                if (v) setErrs(dropConsentError);
              }}
              error={errs.consent}
              className="sm:col-span-2"
            />
          </div>
        )}
      </div>

      <div className="mt-6 space-y-4">
        {step === steps.length - 1 && <Captcha lang={lang} />}
        <FormError show={!!error} text={error} />
        <FormError show={status === "error"} text={sendError || c.errorGeneric} />
        <div className="flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="inline-flex h-12 items-center gap-2 rounded-md px-4 font-semibold text-muted hover:text-ink"
            >
              <ArrowLeft className="size-4" /> {c.back}
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={status === "sending"}
            className="inline-flex h-12 items-center gap-2 rounded-md bg-sun-500 px-7 font-semibold text-white shadow-md shadow-sun-500/25 transition hover:bg-sun-600 disabled:opacity-60"
          >
            {step === steps.length - 1 ? (
              <>
                {status === "sending" ? c.sending : c.submit} <Send className="size-4" />
              </>
            ) : (
              <>
                {c.next} <ArrowRight className="size-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
