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

export function parseEmbedOptions(raw: Raw): EmbedOptions {
  const rowsRaw = one(raw.rows) ?? "";
  const rows = /^\d{1,2}$/.test(rowsRaw) ? Number(rowsRaw) : NaN;
  const type = one(raw.type);
  const theme = one(raw.theme);
  const accent = (one(raw.accent) ?? "").replace(/^#/, "");
  return {
    rows: Number.isInteger(rows) && rows >= 1 && rows <= 10 ? rows : EMBED_DEFAULTS.rows,
    type: type === "mainboard" || type === "sme" ? type : EMBED_DEFAULTS.type,
    theme: theme === "dark" ? "dark" : EMBED_DEFAULTS.theme,
    accent: /^[0-9a-fA-F]{6}$/.test(accent) ? accent.toLowerCase() : EMBED_DEFAULTS.accent,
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
