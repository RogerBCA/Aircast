import en from "./locales/en.json";
import fr from "./locales/fr.json";
import es from "./locales/es.json";

export type Locale = "en" | "fr" | "es";
export type LanguagePref = "auto" | Locale;

const dictionaries: Record<Locale, unknown> = { en, fr, es };

export const SUPPORTED_LOCALES: Locale[] = ["en", "fr", "es"];

export function detectLocale(): Locale {
  const lang = (typeof navigator !== "undefined" ? navigator.language : "en")
    .toLowerCase();
  if (lang.startsWith("fr")) return "fr";
  if (lang.startsWith("es")) return "es";
  return "en";
}

export function resolveLocale(pref: LanguagePref): Locale {
  if (pref === "auto") return detectLocale();
  return pref;
}

function getNested(obj: unknown, path: string): string | undefined {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj) as string | undefined;
}

export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const dict = dictionaries[locale] ?? dictionaries.en;
  let template = getNested(dict, key);
  if (typeof template !== "string") {
    template = getNested(dictionaries.en, key);
  }
  if (typeof template !== "string") {
    // unknown key — surface it visibly in dev rather than silently falling back
    return key;
  }
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = (template as string).replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}
