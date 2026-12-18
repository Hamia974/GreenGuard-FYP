/** Shared by the Privacy Policy and Terms pages; their text lives in messages/<locale>/legal.json. */
export const PRIVACY_SECTION_IDS = [
  "who",
  "collect",
  "use",
  "share",
  "cookies",
  "safety",
  "keep",
  "choices",
  "children",
  "changes",
  "contact",
] as const;

export const TERMS_SECTION_IDS = [
  "agree",
  "service",
  "advice",
  "account",
  "fairUse",
  "content",
  "availability",
  "responsibility",
  "closing",
  "changes",
  "contact",
] as const;

/** Where people can write about privacy, their data or these terms. */
export const LEGAL_CONTACT_EMAIL = "greenguard56@gmail.com";

/** Date the legal text was last revised (December 15, 2026). */
export const LEGAL_LAST_UPDATED = new Date(2026, 11, 19);
