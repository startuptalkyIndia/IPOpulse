import { describe, it, expect } from "vitest";
import { renderGmpEmbed, esc } from "@/lib/embed-render";
import { EMBED_DEFAULTS } from "@/lib/embed-params";

const card = { slug: "a-b", name: "Tom & <b>Jerry</b> \"Ltd\"", type: "sme", priceHigh: 100, gmp: 25, status: "live" };

describe("renderGmpEmbed", () => {
  it("escapes names and never emits raw markup from data", () => {
    const html = renderGmpEmbed([card], EMBED_DEFAULTS);
    expect(html).toContain("Tom &amp; &lt;b&gt;Jerry&lt;/b&gt; &quot;Ltd&quot;");
    expect(html).not.toContain("<b>Jerry");
  });
  it("encodes the slug in the link and tags utm", () => {
    const html = renderGmpEmbed([{ ...card, slug: "x/../y?z" }], EMBED_DEFAULTS);
    expect(html).toContain("/ipo/x%2F..%2Fy%3Fz?utm_source=embed");
  });
  it("shows GMP rupees and percent of price band", () => {
    const html = renderGmpEmbed([card], EMBED_DEFAULTS);
    expect(html).toContain("₹25");
    expect(html).toContain("+25.0%");
  });
  it("dash when no GMP, empty text when no rows", () => {
    expect(renderGmpEmbed([{ ...card, gmp: null }], EMBED_DEFAULTS)).toContain("—");
    expect(renderGmpEmbed([], EMBED_DEFAULTS)).toContain("No live or upcoming IPOs");
  });
  it("applies theme and accent, no site chrome", () => {
    const html = renderGmpEmbed([card], { ...EMBED_DEFAULTS, theme: "dark", accent: "e11d48" });
    expect(html).toContain("#e11d48");
    expect(html).toContain("#111827");
    expect(html).not.toMatch(/googletagmanager|<nav|cookie/i);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
  });
  it("esc covers the five characters", () => {
    expect(esc(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
