import type { FieldDef } from "@/components/entity-form";
import { CASE_TYPES, CASE_STATUSES, isFinancialCaseType, opts } from "@/lib/format";

const isFinForm = (vals: Record<string, string | boolean>) => isFinancialCaseType(String(vals.caseType ?? ""));

export const CASE_FIELDS: FieldDef[] = [
  { name: "title", label: "Matter / Case title", required: true, full: true, placeholder: "e.g. Ramesh Kumar vs. State of Karnataka — Bail / O.S. 1422/2026" },
  { name: "caseType", label: "Practice area / Case type", type: "select", options: opts(Object.keys(CASE_TYPES), CASE_TYPES) },
  { name: "status", label: "Status", type: "select", options: opts(CASE_STATUSES) },
  { name: "referenceNumber", label: "Case / Crime / CNR number", placeholder: "e.g. O.S. 1422/2026, Crl.P. 4821/2026, Cr. No. 14/2021" },
  {
    name: "subjectName",
    label: "Client / Party name",
    dynamicLabel: (v) => (isFinForm(v) ? "Subject (person under investigation / assessee)" : "Client / Party name"),
    placeholder: "Name of client or primary party",
  },
  {
    name: "investigatingAuthority",
    label: "Court / Forum / Authority",
    dynamicLabel: (v) => (isFinForm(v) ? "Investigating authority / Forum" : "Court / Forum / Authority"),
    placeholder: "e.g. Karnataka High Court, City Civil Court, Lokayukta",
  },
  { name: "jurisdiction", label: "Jurisdiction / Bench", placeholder: "e.g. Bengaluru, Dharwad Bench" },
  { name: "legislation", label: "Act / Sections", placeholder: "e.g. CPC O.39, BNSS S. 482, PC Act S. 13(1)(b)" },
  { name: "submissionDeadline", label: "Next hearing / Due date", type: "date" },
  { name: "assignedAdvocate", label: "Assigned advocate" },
  { name: "periodStart", label: "Check / Assessment period start", type: "date", visibleWhen: isFinForm },
  { name: "periodEnd", label: "Check / Assessment period end", type: "date", visibleWhen: isFinForm },
  { name: "noticeDate", label: "Notice date", type: "date", visibleWhen: isFinForm },
  { name: "assignedCa", label: "Assigned CA", visibleWhen: isFinForm },
  { name: "officerDetails", label: "Officer details", type: "textarea", visibleWhen: isFinForm },
  {
    name: "noticeDetails",
    label: "Brief notes / Notice details",
    dynamicLabel: (v) => (isFinForm(v) ? "Notice details" : "Brief matter notes / Relief sought"),
    type: "textarea",
  },
];
