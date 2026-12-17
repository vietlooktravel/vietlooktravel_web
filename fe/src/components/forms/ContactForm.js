"use client";

import { useRef, useState } from "react";
import { Check, Mail, Send } from "lucide-react";
import {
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
  validate,
} from "./fields";
import ConsentCheckbox, {
  consentError,
  dropConsentError,
  focusFirstError,
  hasFieldErrors,
} from "./ConsentCheckbox";

/** Form liên hệ (kiểu "Send us a request" của localvietnam). Dùng chung cho trang Đối tác (type="partner"). */
export default function ContactForm({ lang, t, c, type = "contact", extraFields = [] }) {
  const formRef = useRef(null);
  const { status, code, submit, reset, error: sendError } = useEnquiry(type, lang);
  const [errs, setErrs] = useState({});
  const [d, setD] = useState({
    subject: t.subjects?.[0] || "",
    name: "",
    email: "",
    phone: "",
    message: "",
    consent: false,
  });
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const setConsent = (v) => {
    setD({ ...d, consent: v });
    if (v) setErrs(dropConsentError);
  };

  if (status === "success")
    return (
      <SuccessPanel
        title={t.successTitle}
        text={t.successText}
        code={code}
        labels={c}
        onReset={reset}
      />
    );

  const onSubmit = async (e) => {
    e.preventDefault();
    const v = { ...validate(d, lang), ...consentError(d.consent, c) };
    setErrs(v);
    if (Object.keys(v).length) return focusFirstError(formRef.current);
    await submit(d, formRef.current);
  };

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="relative space-y-5">
      <Honeypot />
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600">
        <Mail className="size-5" />
      </span>
      <div className="text-center">
        <h2 className="text-2xl font-bold text-ink">{t.formTitle}</h2>
        {t.formText && <p className="mt-2 text-muted">{t.formText}</p>}
      </div>
      {t.subjects && (
        <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-ink">
          {t.subjects.slice(0, 3).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <Check className="size-4 text-brand-500" /> {s}
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        {extraFields.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            htmlFor={`cf-${f.key}`}
            className={f.wide ? "sm:col-span-2" : ""}
          >
            <Input id={`cf-${f.key}`} value={d[f.key] || ""} onChange={set(f.key)} />
          </Field>
        ))}
        {t.subjects && (
          <Field label={t.subject} className="sm:col-span-2" htmlFor="cf-subject">
            <Select id="cf-subject" value={d.subject} onChange={set("subject")}>
              {t.subjects.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={c.fullName} required htmlFor="cf-name" error={errs.name}>
          <Input
            id="cf-name"
            autoComplete="name"
            value={d.name}
            onChange={set("name")}
            aria-invalid={!!errs.name}
          />
        </Field>
        <Field label="Email" required htmlFor="cf-email" error={errs.email}>
          <Input
            id="cf-email"
            type="email"
            autoComplete="email"
            value={d.email}
            onChange={set("email")}
            aria-invalid={!!errs.email}
          />
        </Field>
        <Field label={c.phone} className="sm:col-span-2" htmlFor="cf-phone" error={errs.phone}>
          <PhoneInput
            id="cf-phone"
            value={d.phone}
            onChange={set("phone")}
            aria-invalid={!!errs.phone}
          />
        </Field>
        <Field label={c.message} className="sm:col-span-2" htmlFor="cf-msg">
          <Textarea id="cf-msg" rows={5} value={d.message} onChange={set("message")} />
        </Field>
      </div>
      <ConsentCheckbox
        id="cf-consent"
        lang={lang}
        c={c}
        checked={d.consent}
        onChange={setConsent}
        error={errs.consent}
      />
      <Captcha lang={lang} />
      <FormError show={hasFieldErrors(errs)} text={formMsg(lang).fix} />
      <FormError show={status === "error"} text={sendError || c.errorGeneric} />
      <button
        type="submit"
        disabled={status === "sending"}
        className="mx-auto flex h-12 items-center gap-2 rounded-md bg-brand-600 px-7 font-semibold text-white shadow-md hover:bg-brand-700 disabled:opacity-60"
      >
        <Send className="size-4" /> {status === "sending" ? c.sending : c.submit}
      </button>
      <p className="text-center text-sm text-muted">{c.weReply}</p>
    </form>
  );
}
