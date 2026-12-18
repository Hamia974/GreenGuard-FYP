import { useLocale, useTranslations } from "next-intl";

import { SOIL_FIXED, SOIL_HEADLINES, WEATHER_TEMPLATES, WHY_PHRASES } from "./ai-text-source";

/**
 * The weather risk reasons (Module 3) and soil report notes (Module 2) come
 * from the AI services as English sentences built from fixed templates. This
 * recognises each template, pulls out its numbers or nutrient names, and
 * rebuilds the sentence from messages/<locale>/aiText.json. A sentence it
 * does not recognise is shown unchanged, marked as English.
 */

type WeatherKey = keyof typeof WEATHER_TEMPLATES;
type SoilFixedKey = keyof typeof SOIL_FIXED;
type HeadlineKey = keyof typeof SOIL_HEADLINES;
type WhyKey = keyof typeof WHY_PHRASES;
type Nutrient = "Nitrogen" | "Phosphorus" | "Potassium" | "Magnesium" | "Zinc" | "Boron";

const NUTRIENTS: readonly Nutrient[] = ["Nitrogen", "Phosphorus", "Potassium", "Magnesium", "Zinc", "Boron"];

export type AiPhrase =
  | { kind: "weather"; key: WeatherKey; values: Record<string, string> }
  | { kind: "soil"; key: SoilFixedKey }
  | { kind: "headline"; key: HeadlineKey; nutrients: Nutrient[] }
  | { kind: "why"; reasons: WhyKey[] };

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "{temp}" placeholders become number captures; returns the regex and the names in order. */
function compile(template: string, capture: string): { pattern: RegExp; names: string[] } {
  const names: string[] = [];
  const source = escapeRegExp(template).replace(/\\\{(\w+)\\\}/g, (_match, name: string) => {
    names.push(name);
    return capture;
  });
  return { pattern: new RegExp(`^${source}$`), names };
}

const NUMBER = "(-?\\d+(?:\\.\\d+)?)";
const NAME_LIST = "([A-Za-z ,]+?)";

const WEATHER = (Object.keys(WEATHER_TEMPLATES) as WeatherKey[]).map((key) => ({
  key,
  ...compile(WEATHER_TEMPLATES[key], NUMBER),
}));
const HEADLINES = (Object.keys(SOIL_HEADLINES) as HeadlineKey[]).map((key) => ({
  key,
  ...compile(SOIL_HEADLINES[key], NAME_LIST),
}));
const FIXED = new Map<string, SoilFixedKey>(
  (Object.keys(SOIL_FIXED) as SoilFixedKey[]).map((key) => [SOIL_FIXED[key], key]),
);
// Longest first, so "the brown, scorched leaf edges" wins over a shorter prefix.
const WHY = (Object.keys(WHY_PHRASES) as WhyKey[])
  .map((key) => ({ key, text: WHY_PHRASES[key] }))
  .sort((a, b) => b.text.length - a.text.length);

/** "Nitrogen, Phosphorus and Zinc" -> the three names, or null if any is unknown. */
function nutrientList(text: string): Nutrient[] | null {
  const names = text.split(/, | and /).map((name) => name.trim());
  return names.every((name) => (NUTRIENTS as readonly string[]).includes(name)) ? (names as Nutrient[]) : null;
}

/** "a, b, c" where each part is a known reason phrase (some contain commas themselves). */
function whyList(text: string): WhyKey[] | null {
  const reasons: WhyKey[] = [];
  let rest = text;
  while (rest) {
    const match = WHY.find((item) => rest.startsWith(item.text));
    if (!match) return null;
    reasons.push(match.key);
    rest = rest.slice(match.text.length);
    if (rest && !rest.startsWith(", ")) return null;
    rest = rest.slice(2);
  }
  return reasons.length ? reasons : null;
}

export function parseAiText(raw: string): AiPhrase | null {
  const text = raw.trim();
  for (const { key, pattern, names } of WEATHER) {
    const match = pattern.exec(text);
    if (match) return { kind: "weather", key, values: Object.fromEntries(names.map((name, i) => [name, match[i + 1]])) };
  }
  const fixed = FIXED.get(text);
  if (fixed) return { kind: "soil", key: fixed };
  for (const { key, pattern } of HEADLINES) {
    const match = pattern.exec(text);
    const nutrients = match && nutrientList(match[1]);
    if (nutrients) return { kind: "headline", key, nutrients };
  }
  const reasons = whyList(text);
  return reasons ? { kind: "why", reasons } : null;
}

export interface AiTextResult {
  text: string;
  /** "en" when the sentence could not be translated; undefined otherwise. */
  lang?: "en";
}

/** Translates an AI service sentence into the active language (see parseAiText). */
export function useAiText() {
  const locale = useLocale();
  const t = useTranslations("aiText");

  return (raw: string | null | undefined): AiTextResult => {
    const text = raw ?? "";
    if (!text || locale === "en") return { text };
    const phrase = parseAiText(text);
    if (!phrase) return { text, lang: "en" };

    const join = (items: string[]) =>
      items.length < 2
        ? items.join("")
        : `${items.slice(0, -1).join(t("listSeparator"))}${t("and")}${items[items.length - 1]}`;

    switch (phrase.kind) {
      case "weather":
        return { text: t(`weather.${phrase.key}`, phrase.values) };
      case "soil":
        return { text: t(`soil.${phrase.key}`) };
      case "headline":
        return {
          text: t(`soil.${phrase.key}`, { names: join(phrase.nutrients.map((name) => t(`nutrients.${name}`))) }),
        };
      case "why":
        return { text: phrase.reasons.map((key) => t(`why.${key}`)).join(t("listSeparator")) };
    }
  };
}
