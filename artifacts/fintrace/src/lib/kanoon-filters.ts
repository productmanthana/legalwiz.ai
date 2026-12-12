/** Court, tribunal and statute filters, exactly as the Indian Kanoon API names them. */
export type KanoonCourtGroup = { label: string; options: { value: string; label: string }[] };

export const KANOON_COURT_GROUPS: KanoonCourtGroup[] = [
  {
    label: "All documents",
    options: [
      { value: "", label: "All courts and tribunals" },
      { value: "supremecourt", label: "Supreme Court" },
      { value: "highcourts", label: "All High Courts" },
      { value: "tribunals", label: "All tribunals" },
      { value: "judgments", label: "All judgments (SC, HC, district)" },
      { value: "laws", label: "Bare Acts and Rules (Central)" },
      { value: "delhidc", label: "Delhi District Courts" },
    ],
  },
  {
    label: "High Courts",
    options: [
      { value: "karnataka", label: "Karnataka" },
      { value: "delhi", label: "Delhi" },
      { value: "bombay", label: "Bombay" },
      { value: "kolkata", label: "Calcutta" },
      { value: "chennai", label: "Madras" },
      { value: "allahabad", label: "Allahabad" },
      { value: "andhra", label: "Andhra Pradesh" },
      { value: "chattisgarh", label: "Chhattisgarh" },
      { value: "gauhati", label: "Gauhati" },
      { value: "gujarat", label: "Gujarat" },
      { value: "himachal_pradesh", label: "Himachal Pradesh" },
      { value: "jammu", label: "Jammu & Kashmir" },
      { value: "srinagar", label: "Srinagar (J&K)" },
      { value: "jharkhand", label: "Jharkhand" },
      { value: "kerala", label: "Kerala" },
      { value: "lucknow", label: "Lucknow Bench" },
      { value: "madhyapradesh", label: "Madhya Pradesh" },
      { value: "meghalaya", label: "Meghalaya" },
      { value: "orissa", label: "Orissa" },
      { value: "patna", label: "Patna" },
      { value: "punjab", label: "Punjab & Haryana" },
      { value: "rajasthan", label: "Rajasthan" },
      { value: "jodhpur", label: "Jodhpur Bench" },
      { value: "sikkim", label: "Sikkim" },
      { value: "uttaranchal", label: "Uttarakhand" },
    ],
  },
  {
    label: "Tribunals",
    options: [
      { value: "itat", label: "ITAT — Income Tax Appellate Tribunal" },
      { value: "cat", label: "CAT — Central Administrative Tribunal" },
      { value: "greentribunal", label: "NGT — National Green Tribunal" },
      { value: "consumer", label: "Consumer forums" },
      { value: "cci", label: "CCI — Competition Commission" },
      { value: "sebisat", label: "SEBI SAT" },
      { value: "tdsat", label: "TDSAT" },
      { value: "aptel", label: "APTEL" },
      { value: "drat", label: "DRAT" },
      { value: "cic", label: "CIC — Central Information Commission" },
      { value: "clb", label: "CLB" },
      { value: "ipab", label: "IPAB" },
      { value: "cerc", label: "CERC" },
      { value: "cegat", label: "CEGAT" },
      { value: "stt", label: "STT" },
      { value: "mrtp", label: "MRTP" },
      { value: "trademark", label: "Trademark Registry" },
      { value: "copyrightboard", label: "Copyright Board" },
    ],
  },
];

const LABELS = new Map(KANOON_COURT_GROUPS.flatMap((g) => g.options).map((o) => [o.value, o.label]));

/** A readable name for a doctypes value such as "highcourts,cci". */
export function courtLabel(doctypes?: string | null): string {
  if (!doctypes) return "All courts and tribunals";
  return doctypes
    .split(",")
    .map((v) => LABELS.get(v.trim()) ?? v.trim())
    .join(" + ");
}
