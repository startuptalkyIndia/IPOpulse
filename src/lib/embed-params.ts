/**
 * Allow-listed options for the embeddable GMP widget (/embed/gmp).
 * Everything coming from the query string is untrusted and is injected into CSS,
 * so each value is mapped to a fixed set or strictly validated; nothing is passed through.
 */
export type EmbedType = "all" | "mainboard" | "sme";
export type EmbedTheme = "light" | "dark";

export interface EmbedOptions {
  rows: number; // 1..10
  type: EmbedType;
  theme: EmbedTheme;
  accent: string; // 6-digit hex without '#'
}

export const EMBED_DEFAULTS: EmbedOptions = { rows: 5, type: "all", theme: "light", accent: "4f46e5" };

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const lum = (hex: string) => {
  const c = [0, 2, 4].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
/** WCAG contrast ratio between two 6-digit hex colours (no '#'). */
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Widget background per theme (light theme renders on white-ish host pages). */
export const BG = { light: "ffffff", dark: "111827" } as const;
/** Large bold text (the GMP figure) needs 3:1. Below that the accent falls back to the default. */
export const MIN_CONTRAST = 3;

export function parseEmbedOptions(raw: Raw): EmbedOptions {
  const rowsRaw = one(raw.rows) ?? "";
  const rows = /^\d{1,2}$/.test(rowsRaw) ? Number(rowsRaw) : NaN;
  const type = one(raw.type);
  const theme = one(raw.theme);
  const accent = (one(raw.accent) ?? "").replace(/^#/, "");
  const themeOk: EmbedTheme = theme === "dark" ? "dark" : "light";
  const accentOk = /^[0-9a-fA-F]{6}$/.test(accent) ? accent.toLowerCase() : EMBED_DEFAULTS.accent;
  return {
    rows: Number.isInteger(rows) && rows >= 1 && rows <= 10 ? rows : EMBED_DEFAULTS.rows,
    type: type === "mainboard" || type === "sme" ? type : EMBED_DEFAULTS.type,
    theme: theme === "dark" ? "dark" : EMBED_DEFAULTS.theme,
    accent: contrast(accentOk, BG[themeOk]) >= MIN_CONTRAST ? accentOk : EMBED_DEFAULTS.accent,
  };
}

/** Query string with only the non-default options, so default snippets stay short. */
export function embedQuery(o: EmbedOptions): string {
  const p = new URLSearchParams();
  if (o.rows !== EMBED_DEFAULTS.rows) p.set("rows", String(o.rows));
  if (o.type !== EMBED_DEFAULTS.type) p.set("type", o.type);
  if (o.theme !== EMBED_DEFAULTS.theme) p.set("theme", o.theme);
  if (o.accent !== EMBED_DEFAULTS.accent) p.set("accent", o.accent);
  const q = p.toString();
  return q ? `?${q}` : "";
}

/** Iframe height that fits header + N rows + footer, so no inner scrollbar. */
export const embedHeight = (rows: number) => 100 + rows * 60;
