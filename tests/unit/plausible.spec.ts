import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { PLAUSIBLE_PRIVATE_PATHS, isPrivatePath, plausibleExclude } from "@/lib/plausible-paths";

const read = (p: string) => readFileSync(p, "utf8");
const DOMAIN = "ipopulse.talkytools.com";

// Run the loader's effect for real, with a tiny fake browser: useEffect runs at once, document records appended scripts.
async function mountLoader(opts: { consent: boolean; exclude?: string; domain?: string | null }) {
  vi.resetModules();
  vi.doMock("react", () => ({ useEffect: (fn: () => void) => fn() }));
  if (opts.domain === null) vi.stubEnv("NEXT_PUBLIC_PLAUSIBLE_DOMAIN", "");
  else vi.stubEnv("NEXT_PUBLIC_PLAUSIBLE_DOMAIN", opts.domain ?? DOMAIN);
  vi.stubEnv("NEXT_PUBLIC_PLAUSIBLE_SRC", "");
  const appended: Array<{ id: string; src: string; attrs: Record<string, string> }> = [];
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    getElementById: (id: string) => appended.find((s) => s.id === id) ?? null,
    createElement: () => {
      const el: { id: string; src: string; defer: boolean; attrs: Record<string, string>; setAttribute: (k: string, v: string) => void } = {
        id: "", src: "", defer: false, attrs: {}, setAttribute(k, v) { el.attrs[k] = v; },
      };
      return el;
    },
    head: { appendChild: (el: { id: string; src: string; attrs: Record<string, string> }) => appended.push(el) },
  });
  const { Analytics } = await import("@/lib/_shared/analytics/Analytics");
  Analytics({ hasConsent: () => opts.consent, exclude: opts.exclude });
  return appended;
}

describe("Plausible loader (consent-gated, our own server)", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock("react"); vi.unstubAllEnvs(); });

  it("does NOT load before consent", async () => {
    expect(await mountLoader({ consent: false })).toHaveLength(0);
  });
  it("does nothing when no domain is configured", async () => {
    expect(await mountLoader({ consent: true, domain: null })).toHaveLength(0);
  });
  it("loads from pro.talkytools.com for this product's domain after consent, with the private-path exclusions", async () => {
    const s = await mountLoader({ consent: true, exclude: plausibleExclude() });
    expect(s).toHaveLength(1);
    expect(s[0].src).toBe("https://pro.talkytools.com/js/script.exclusions.js");
    expect(s[0].attrs["data-domain"]).toBe(DOMAIN);
    expect(s[0].attrs["data-exclude"]).toContain("/sup-min/**");
    expect(s[0].src).not.toMatch(/plausible\.io/);
  });
});

describe("private paths", () => {
  it("admin, signed-in and token pages are private; public pages are not", () => {
    for (const p of ["/sup-min","/sup-min/gmp","/api/search","/account/privacy","/advisor/wallet","/my/watchlist","/embed","/embed/ipo","/login","/signup"]) expect(isPrivatePath(p), p).toBe(true);
    for (const p of ["/","/ipo","/privacy","/screener","/become-an-advisor","/mutual-funds"]) expect(isPrivatePath(p), p).toBe(false);
    expect(isPrivatePath("/sup-minx")).toBe(false);
  });
  it("the data-exclude list covers every private path and its sub-paths", () => {
    const ex = plausibleExclude().split(",");
    for (const p of PLAUSIBLE_PRIVATE_PATHS) { expect(ex).toContain(p); expect(ex).toContain(`${p}/**`); }
    expect(ex).toContain("/sup-min/**");
  });
});

describe("wiring", () => {
  it("the gate checks the banner's analytics consent, skips private paths, reloads on withdrawal", () => {
    const g = read("src/components/AnalyticsGate.tsx");
    expect(g).toContain('hasConsent("analytics")');
    expect(g).toContain("!onPrivate &&");
    expect(g).toContain("consent-updated");
    expect(g).toContain("window.location.reload()");
    expect(g).toContain("plausible_ignore");
  });
  it("the gate is mounted in the root layout", () => {
    expect(read("src/app/layout.tsx")).toContain("<AnalyticsGate />");
  });
  it("the CSP allows our Plausible host for scripts and connections, and no plausible.io", () => {
    const cfg = read("next.config.ts");
    expect(cfg).toMatch(/script-src[^"]*https:\/\/pro\.talkytools\.com/);
    expect(cfg).toMatch(/connect-src[^"]*https:\/\/pro\.talkytools\.com/);
    expect(cfg).not.toMatch(/plausible\.io/);
  });
  it("Dockerfile and compose carry the two public build values (the server .env never reaches the browser bundle)", () => {
    const d = read("Dockerfile");
    expect(d).toContain(`ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN=${DOMAIN}`);
    expect(d).toContain("ARG NEXT_PUBLIC_PLAUSIBLE_SRC=https://pro.talkytools.com/js/script.exclusions.js");
    expect(d).toContain("ENV NEXT_PUBLIC_PLAUSIBLE_DOMAIN=$NEXT_PUBLIC_PLAUSIBLE_DOMAIN");
    const c = read("docker-compose.yml");
    expect(c).toContain(`NEXT_PUBLIC_PLAUSIBLE_DOMAIN: ${DOMAIN}`);
    expect(c).toContain("NEXT_PUBLIC_PLAUSIBLE_SRC: https://pro.talkytools.com/js/script.exclusions.js");
  });
});

describe("GA4 is consent-gated too (it used to load from the layout with no consent check)", () => {
  it("the layout has no raw Google script; the gated component needs an ID and the analytics choice", () => {
    expect(read("src/app/layout.tsx")).not.toMatch(/googletagmanager|gtag\(/);
    const g = read("src/components/GoogleAnalytics.tsx");
    expect(g).toContain('hasConsent("analytics")');
    expect(g).toContain("!gaId || !consented");
    expect(g).toContain("consent-updated");
  });
});

describe("withdrawal is reachable", () => {
  it("the footer has a Cookie settings link that re-opens the banner", () => {
    expect(read("src/components/CookieSettingsLink.tsx")).toContain("openConsentSettings");
    expect(read("src/components/Footer.tsx")).toContain("<CookieSettingsLink");
  });
});
