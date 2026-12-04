import { describe, it, expect } from "vitest";
import nextConfig from "../../next.config";

type Rule = { source: string; headers: { key: string; value: string }[] };

// Use Next's own matcher so the test sees exactly what the server sees.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { pathToRegexp } = require("next/dist/compiled/path-to-regexp");
const matches = (source: string, path: string): boolean => pathToRegexp(source).test(path);

async function headersFor(path: string) {
  const rules = (await nextConfig.headers!()) as Rule[];
  const out: Record<string, string> = {};
  for (const r of rules) if (matches(r.source, path)) for (const h of r.headers) out[h.key] = h.value;
  return out;
}

describe("embed framing headers", () => {
  it("/embed/gmp can be framed by other sites", async () => {
    const h = await headersFor("/embed/gmp");
    expect(h["X-Frame-Options"]).toBeUndefined();
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors *");
  });
  it("/embed/subscription is framable too", async () => {
    const h = await headersFor("/embed/subscription");
    expect(h["X-Frame-Options"]).toBeUndefined();
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors *");
  });
  it("the rest of the site stays same-origin framing only", async () => {
    for (const p of ["/", "/ipo", "/sup-min", "/embed", "/embedded-news"]) {
      const h = await headersFor(p);
      expect(h["X-Frame-Options"], p).toBe("SAMEORIGIN");
      expect(h["Content-Security-Policy"], p).not.toContain("frame-ancestors *");
    }
  });
  it("embed pages keep the other protections", async () => {
    const h = await headersFor("/embed/gmp");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Strict-Transport-Security"]).toContain("max-age");
    expect(h["Content-Security-Policy"]).toContain("object-src 'none'");
  });
});
