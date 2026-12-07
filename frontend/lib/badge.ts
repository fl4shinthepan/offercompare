/**
 * Helpers for the monogram badge shown next to each school's name.
 * Display-only math (no business logic), so it lives in the frontend.
 */

/** App colors used for schools that aren't linked to the directory. */
export const DEFAULT_BADGE_COLORS = {
  primary: "#1E3A5F",
  secondary: "#0F766E",
} as const;

const SKIP_WORDS = new Set([
  "of",
  "the",
  "at",
  "and",
  "for",
  "in",
  "de",
  "du",
  "des",
  "la",
  "le",
  "l",
  "school",
  "law",
  "college",
  "faculty",
  "faculte",
  "droit",
  "center",
  "centre",
  "university",
  "universite",
]);

/**
 * Badge text: the directory's short name when there is one, otherwise the
 * first letters of up to three distinctive words ("Sample Law School A" -> "SA").
 */
export function badgeInitials(name: string, shortName?: string | null): string {
  if (shortName?.trim()) return shortName.trim().toUpperCase().slice(0, 6);
  const words = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const distinctive = words.filter((w) => !SKIP_WORDS.has(w.toLowerCase()));
  const picked = (distinctive.length ? distinctive : words).slice(0, 3);
  const initials = picked
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return initials || "?";
}

/** WCAG relative luminance of a "#RRGGBB" color (0 = black, 1 = white). */
export function relativeLuminance(hex: string): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return 0;
  const value = parseInt(match[1], 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(
    (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    },
  );
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two colors (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  );
  return (hi + 0.05) / (lo + 0.05);
}

/** Black or white text, whichever is easier to read on the background. */
export function readableTextColor(background: string): "#FFFFFF" | "#000000" {
  return contrastRatio(background, "#FFFFFF") >=
    contrastRatio(background, "#000000")
    ? "#FFFFFF"
    : "#000000";
}
