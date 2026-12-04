import { describe, it, expect } from "vitest";
import { parseEmbedOptions, embedQuery, embedHeight, EMBED_DEFAULTS } from "@/lib/embed-params";

describe("parseEmbedOptions", () => {
  it("defaults when empty", () => {
    expect(parseEmbedOptions({})).toEqual(EMBED_DEFAULTS);
  });
  it("accepts valid values", () => {
    expect(parseEmbedOptions({ rows: "8", type: "sme", theme: "dark", accent: "#E11D48" })).toEqual({
      rows: 8, type: "sme", theme: "dark", accent: "e11d48",
    });
  });
  it("rejects out-of-range rows and junk", () => {
    expect(parseEmbedOptions({ rows: "0" }).rows).toBe(5);
    expect(parseEmbedOptions({ rows: "11" }).rows).toBe(5);
    expect(parseEmbedOptions({ rows: "3.5abc" }).rows).toBe(5);
    expect(parseEmbedOptions({ rows: "-2" }).rows).toBe(5);
    expect(parseEmbedOptions({ type: "x" }).type).toBe("all");
    expect(parseEmbedOptions({ theme: "blue" }).theme).toBe("light");
  });
  it("never lets CSS/HTML through the accent", () => {
    for (const bad of ["red", "fff", "4f46e5;}body{display:none", "</style><script>", "4f46e", "4f46e5ff", "javascript:1"]) {
      expect(parseEmbedOptions({ accent: bad }).accent, bad).toBe(EMBED_DEFAULTS.accent);
    }
  });
  it("takes the first of repeated params", () => {
    expect(parseEmbedOptions({ theme: ["dark", "light"] }).theme).toBe("dark");
  });
});

describe("accent contrast", () => {
  it("rejects an accent that disappears into the background", () => {
    expect(parseEmbedOptions({ accent: "ffffff" }).accent).toBe(EMBED_DEFAULTS.accent); // white on light
    expect(parseEmbedOptions({ accent: "fafafa", theme: "light" }).accent).toBe(EMBED_DEFAULTS.accent);
    expect(parseEmbedOptions({ accent: "000000", theme: "dark" }).accent).toBe(EMBED_DEFAULTS.accent); // black on dark
  });
  it("keeps readable accents, and the same colour can differ by theme", () => {
    expect(parseEmbedOptions({ accent: "e11d48" }).accent).toBe("e11d48");
    expect(parseEmbedOptions({ accent: "ffffff", theme: "dark" }).accent).toBe("ffffff");
    expect(parseEmbedOptions({ accent: "000000", theme: "light" }).accent).toBe("000000");
  });
  it("default accent passes on both themes", () => {
    expect(parseEmbedOptions({ theme: "dark" }).accent).toBe(EMBED_DEFAULTS.accent);
  });
});

describe("embedQuery / embedHeight", () => {
  it("is empty for defaults and round-trips otherwise", () => {
    expect(embedQuery(EMBED_DEFAULTS)).toBe("");
    const o = { rows: 3, type: "mainboard" as const, theme: "dark" as const, accent: "e11d48" };
    const q = embedQuery(o);
    expect(parseEmbedOptions(Object.fromEntries(new URLSearchParams(q)))).toEqual(o);
  });
  it("height grows with rows", () => {
    expect(embedHeight(10)).toBeGreaterThan(embedHeight(1));
  });
});
