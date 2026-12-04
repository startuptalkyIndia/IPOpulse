/**
 * HTML for the embeddable GMP widget. Rendered as a plain string from a route handler
 * (src/app/embed/gmp/route.ts) so the root layout (nav, ticker, footer, cookie banner,
 * feedback widget, analytics) is NOT wrapped around a widget that lives in other sites' iframes.
 * Every dynamic value is HTML-escaped; colours come only from validated EmbedOptions.
 */
import type { EmbedOptions } from "./embed-params";

export interface EmbedCard {
  slug: string;
  name: string;
  type: string;
  priceHigh: number | null;
  gmp: number | null;
  status: string;
}

const ORIGIN = "https://ipopulse.talkytools.com";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function shell(opt: EmbedOptions, title: string, label: string, rows: string, extraCss = ""): string {
  const dark = opt.theme === "dark";
  const ink = dark ? "#f3f4f6" : "#111827";
  const muted = dark ? "#9ca3af" : "#6b7280";
  const line = dark ? "#374151" : "#e5e7eb";
  const lineSoft = dark ? "#1f2937" : "#f3f4f6";
  const bg = dark ? "#111827" : "transparent";
  const accent = `#${opt.accent}`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · IPOpulse</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font:14px/1.4 ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:${bg};color:${ink};padding:8px}
a{color:inherit;text-decoration:none}
.wrap{max-width:560px;margin:0 auto}
.head{display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid ${line};margin-bottom:8px}
.brand{display:flex;align-items:center;gap:6px;font-weight:700;color:${accent};font-size:13px}
.brand .dot{width:18px;height:18px;background:${accent};color:#fff;border-radius:4px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800}
.row{display:flex;align-items:center;gap:8px;padding:8px 4px;border-bottom:1px solid ${lineSoft}}
.row:last-child{border:none}
.name{flex:1;min-width:0}
.name b{display:block;font-weight:600;font-size:13px;color:${ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.name .meta{font-size:10px;color:${muted};text-transform:uppercase;letter-spacing:.4px}
.gmp{font-weight:700;font-size:14px;color:${accent};font-variant-numeric:tabular-nums;text-align:right}
.gmp .pct{display:block;font-weight:500;font-size:10px;color:${muted}}
.empty{text-align:center;color:${muted};padding:24px 8px;font-size:12px}
.badge{display:inline-block;padding:1px 5px;border-radius:99px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.4px}
.live{background:#dcfce7;color:#15803d}
.up{background:#e0e7ff;color:#3730a3}
.foot{padding-top:6px;text-align:center;font-size:10px;color:${muted}}
${extraCss}
</style></head>
<body><div class="wrap">
<div class="head"><div class="brand"><span class="dot">IP</span> ${esc(label)}</div><a href="${ORIGIN}/ipo" target="_blank" rel="noopener" style="font-size:11px;color:${muted}">View all →</a></div>
${rows}
<div class="foot">Powered by <a href="${ORIGIN}" target="_blank" rel="noopener" style="color:${accent};font-weight:600">IPOpulse</a></div>
</div></body></html>`;
}

export function renderGmpEmbed(cards: EmbedCard[], opt: EmbedOptions): string {
  const rows = cards.length === 0
    ? `<div class="empty">No live or upcoming IPOs right now.</div>`
    : cards.map((c) => {
        const pct = c.gmp != null && c.priceHigh ? ((c.gmp / c.priceHigh) * 100).toFixed(1) : null;
        const href = `${ORIGIN}/ipo/${encodeURIComponent(c.slug)}?utm_source=embed&amp;utm_medium=widget`;
        return `<a class="row" href="${href}" target="_blank" rel="noopener">
<div class="name"><b>${esc(c.name)}</b><div class="meta"><span class="badge ${c.status === "live" ? "live" : "up"}">${esc(c.status)}</span>&nbsp;${c.type === "sme" ? "SME" : "Mainboard"}</div></div>
<div class="gmp">${c.gmp != null ? `₹${c.gmp.toFixed(0)}` : "—"}${pct ? `<span class="pct">${c.gmp! >= 0 ? "+" : ""}${pct}%</span>` : ""}</div>
</a>`;
      }).join("\n");
  return shell(opt, "IPO GMP Live", "IPO GMP · Live", rows);
}

export interface SubscriptionCard {
  slug: string;
  name: string;
  type: string;
  retailX: number | null;
  niiX: number | null; // combined NII/HNI
  qibX: number | null;
  totalX: number | null;
  capturedAt: Date | null;
}

const x = (v: number | null) => (v == null ? "—" : `${v.toFixed(2)}x`);

export function renderSubscriptionEmbed(cards: SubscriptionCard[], opt: EmbedOptions): string {
  const css = `.cats{display:flex;gap:10px;font-size:10px;color:${opt.theme === "dark" ? "#9ca3af" : "#6b7280"};font-variant-numeric:tabular-nums;margin-top:2px}.cats b{display:inline;font-size:10px;font-weight:600;color:inherit;white-space:normal}`;
  const rows = cards.length === 0
    ? `<div class="empty">No IPO is open for subscription right now.</div>`
    : cards.map((c) => {
        const href = `${ORIGIN}/ipo/${encodeURIComponent(c.slug)}?utm_source=embed&amp;utm_medium=widget`;
        return `<a class="row" href="${href}" target="_blank" rel="noopener">
<div class="name"><b>${esc(c.name)}</b><div class="meta">${c.type === "sme" ? "SME" : "Mainboard"}</div><div class="cats"><span>Retail <b>${x(c.retailX)}</b></span><span>NII <b>${x(c.niiX)}</b></span><span>QIB <b>${x(c.qibX)}</b></span></div></div>
<div class="gmp">${x(c.totalX)}<span class="pct">total</span></div>
</a>`;
      }).join("\n");
  return shell(opt, "IPO Subscription Live", "IPO Subscription · Live", rows, css);
}
