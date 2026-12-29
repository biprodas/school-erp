import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"
import type { Locale } from "~/i18n/config"

/** `NOTIFICATION_EVENTS` in the backend's `settings.types.ts`. */
export const KINDS = [
  "noticePublished",
  "resultPublished",
  "paymentReceived",
  "feeDue",
  "absent",
] as const

/** Every placeholder the backend fills in (`TEMPLATE_VARIABLES`). */
export type TemplateVariable =
  | "student_name"
  | "class_name"
  | "date"
  | "invoice_number"
  | "amount"
  | "due_date"
  | "receipt_number"
  | "result_name"
  | "title"
  | "summary"

/** Made-up details for the preview, in the language of the template. */
const SAMPLES: Record<Locale, Record<TemplateVariable, string>> = {
  en: {
    student_name: "Rafi Ahmed",
    class_name: "Class 6",
    date: "12 Mar 2027",
    invoice_number: "INV-0042",
    amount: "1,500.00 BDT",
    due_date: "10 Mar 2027",
    receipt_number: "RCP-0108",
    result_name: "Half-yearly exam",
    title: "Sports day",
    summary: "Sports day is on Thursday. Please send a cap and water.",
  },
  bn: {
    student_name: "রাফি আহমেদ",
    class_name: "ষষ্ঠ শ্রেণি",
    date: "১২ মার্চ ২০২৭",
    invoice_number: "INV-0042",
    amount: "১,৫০০.০০ BDT",
    due_date: "১০ মার্চ ২০২৭",
    receipt_number: "RCP-0108",
    result_name: "অর্ধবার্ষিক পরীক্ষা",
    title: "ক্রীড়া দিবস",
    summary: "বৃহস্পতিবার ক্রীড়া দিবস। টুপি ও পানি সঙ্গে দেবেন।",
  },
  hi: {
    student_name: "रफ़ी अहमद",
    class_name: "कक्षा 6",
    date: "12 मार्च 2027",
    invoice_number: "INV-0042",
    amount: "1,500.00 BDT",
    due_date: "10 मार्च 2027",
    receipt_number: "RCP-0108",
    result_name: "अर्धवार्षिक परीक्षा",
    title: "खेल दिवस",
    summary: "खेल दिवस गुरुवार को है। कृपया टोपी और पानी भेजें।",
  },
}

/** `text` as somebody would read it, as the backend's `render` fills it. */
export const previewText = (text: string, locale: Locale) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(SAMPLES[locale], name)
      ? SAMPLES[locale][name as TemplateVariable]
      : whole
  )

/** Whether every `{…}` in `text` is one of `variables`. */
const usesOnly = (variables: string[]) => (text: string) =>
  [...text.matchAll(/\{([^{}]*)\}/g)].every(([, name]) =>
    variables.includes(name!)
  )

const message = (key: FieldMessage) => ({ error: key })

/** A template's text (`SaveTemplateDto`), with only its own placeholders. */
export const templateSchema = (variables: string[]) => {
  const text = (max: number) =>
    z
      .string()
      .check(
        z.trim(),
        z.minLength(1, message("required")),
        z.maxLength(max, message("tooLong")),
        z.refine(usesOnly(variables), message("unknownPlaceholder"))
      )
  return z.object({ subject: text(200), body: text(2000) })
}
