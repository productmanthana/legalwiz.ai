// Answer languages the assistant can write in. The code is stored in the request;
// the label is what the model is told to write the answer in.
export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  hi: "Hindi (हिन्दी)",
  kn: "Kannada (ಕನ್ನಡ)",
  ta: "Tamil (தமிழ்)",
  te: "Telugu (తెలుగు)",
  ml: "Malayalam (മലയാളം)",
  mr: "Marathi (मराठी)",
  bn: "Bengali (বাংলা)",
  gu: "Gujarati (ગુજરાતી)",
  pa: "Punjabi (ਪੰਜਾਬੀ)",
  or: "Odia (ଓଡ଼ିଆ)",
  ur: "Urdu (اردو)",
};

export function languageName(code: string | undefined): string {
  return LANGUAGE_NAMES[code ?? "en"] ?? "English";
}
