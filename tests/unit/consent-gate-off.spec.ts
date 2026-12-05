import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { isPrivatePath, plausibleExclude } from "@/lib/plausible-paths";
import { readdirSync, statSync } from "node:fs";
import { CONSENT_GATE_ENABLED, analyticsConsent, analyticsConsentWith, thirdPartyConsent, thirdPartyConsentWith } from "@/lib/consent-control";

// TEMPORARY consent gate switch (founder 2026-12-05). Gate OFF = no popup, cookieless Plausible loads on public pages.
// Gate ON = today's behaviour. Flip CONSENT_GATE_ENABLED in src/lib/consent-control.ts to bring the popup back.
const read = (p: string) => readFileSync(p, "utf8");
const DOMAIN = "ipopulse.talkytools.com";

type Script = { id: string; src: string; attrs: Record<string, string>; setAttribute: (k: string, v: string) => void };
// Same fake browser as plausible tests: useEffect runs at once, document records appended scripts. One shared document = "one page".
async function mount(appended: Script[], consent: () => boolean, exclude?: string) {
  vi.resetModules();
  vi.doMock("react", () => ({ useEffect: (fn: () => void) => fn() }));
  vi.stubEnv("NEXT_PUBLIC_PLAUSIBLE_DOMAIN", DOMAIN);
  vi.stubEnv("NEXT_PUBLIC_PLAUSIBLE_SRC", "");
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    getElementById: (id: string) => appended.find((s) => s.id === id) ?? null,
    createElement: (): Script => { const el: Script = { id: "", src: "", attrs: {}, setAttribute(k, v) { el.attrs[k] = v; } }; return el; },
    head: { appendChild: (el: Script) => appended.push(el) },
  });
  const { Analytics } = await import("@/lib/_shared/analytics/Analytics");
  Analytics({ hasConsent: consent, exclude });
}
// The decision AnalyticsGate makes: !onPrivate && analyticsConsent(realConsent)
const gateDecision = (enabled: boolean, path: string, real: boolean) => !isPrivatePath(path) && analyticsConsentWith(enabled, real);

describe("consent gate OFF (the shipped state)", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock("react"); vi.unstubAllEnvs(); });
  it("the switch is false", () => { expect(CONSENT_GATE_ENABLED).toBe(false); });
  it("the loader loads ONCE on a public path with no click, and a second mount adds no second script", async () => {
    const appended: Script[] = [];
    await mount(appended, () => gateDecision(false, "/privacy", false));
    expect(appended).toHaveLength(1);
    expect(appended[0].attrs["data-domain"]).toBe(DOMAIN);
    expect(appended[0].src).toMatch(/^https:\/\/pro\.talkytools\.com\//);
    await mount(appended, () => gateDecision(false, "/", false));
    expect(appended).toHaveLength(1);
  });
  it("never loads on a private path", async () => {
    for (const p of ["/sup-min", "/sup-min/leads", "/api/x"]) {
      const appended: Script[] = [];
      await mount(appended, () => gateDecision(false, p, false));
      expect(appended, p).toHaveLength(0);
    }
  });
  it("third-party trackers (GA4, pixels) stay off even with an old stored Accept", () => {
    expect(thirdPartyConsent(true)).toBe(false);
    expect(thirdPartyConsent(false)).toBe(false);
    expect(analyticsConsent(false)).toBe(true);
  });
  it("banner and Cookie settings link render nothing; the gate and any GA4 loader use the switch", () => {
    expect(read("src/components/CookieConsent.tsx")).toContain("if (!CONSENT_GATE_ENABLED || !show) return null");
    expect(read("src/components/CookieSettingsLink.tsx")).toContain("if (!CONSENT_GATE_ENABLED) return null");
    expect(read("src/components/AnalyticsGate.tsx")).toContain("analyticsConsent(hasConsent(");
    expect(read("src/components/AnalyticsGate.tsx")).toContain("!onPrivate &&");
    expect(read("src/components/AnalyticsGate.tsx")).toContain("plausible_ignore"); // only undoes a flag we set ourselves (pl-ours)
  });
});

describe("consent gate ON (today's behaviour restored by flipping the switch)", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock("react"); vi.unstubAllEnvs(); });
  it("no consent = no load; Accept = loads once; private path = never", async () => {
    const a: Script[] = [];
    await mount(a, () => gateDecision(true, "/", false));
    expect(a).toHaveLength(0);
    await mount(a, () => gateDecision(true, "/", true));
    expect(a).toHaveLength(1);
    const b: Script[] = [];
    await mount(b, () => gateDecision(true, "/sup-min", true));
    expect(b).toHaveLength(0);
  });
  it("third-party trackers load only after a real Accept", () => {
    expect(thirdPartyConsentWith(true, true)).toBe(true);
    expect(thirdPartyConsentWith(true, false)).toBe(false);
    expect(analyticsConsentWith(true, false)).toBe(false);
  });
});

describe("GA4 stays off while the gate is off", () => {
  it("GoogleAnalytics only loads through thirdPartyConsent (needs the gate ON and a real Accept)", () => {
    const g = read("src/components/GoogleAnalytics.tsx");
    expect(g).toContain('thirdPartyConsent(hasConsent("analytics"))');
    expect(g).not.toMatch(/setConsented\(hasConsent\(/);
  });
});

// The exact path matcher Plausible's exclusions build uses (copied from https://pro.talkytools.com/js/script.exclusions.js).
const plausibleExcludes = (list: string, pathname: string) =>
  list.split(",").some((t) => pathname.match(RegExp("^" + t.trim().replace(/\*\*/g, ".*").replace(/([^\.])\*/g, "$1[^\\s/]*") + "/?$")));

describe("private routes on the real route tree (review 2026-12-05)", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock("react"); vi.unstubAllEnvs(); });
  it("every page under the signed-in and admin folders is excluded, also for a client-side move (Plausible's own matcher)", () => {
    const urls: string[] = ["/sup-min", "/my", "/advisor", "/account", "/api", "/api/x", "/login", "/signin", "/signup", "/register", "/embed", "/embed/x"];
    const walk = (d: string, base: string) => { for (const n of readdirSync(d)) { const f = `${d}/${n}`; if (statSync(f).isDirectory()) { const seg = n.replace(/^\[.*\]$/, "42"); urls.push(`${base}/${seg}`); walk(f, `${base}/${seg}`); } } };
    walk("src/app/sup-min", "/sup-min");
    walk("src/app/my", "/my");
    walk("src/app/advisor", "/advisor");
    walk("src/app/account", "/account");
    expect(urls.length).toBeGreaterThan(1);
    for (const u of urls) {
      expect(isPrivatePath(u), u).toBe(true);
      expect(plausibleExcludes(plausibleExclude(), u), u).toBe(true);
    }
  });
  it("public pages stay counted", () => {
    for (const u of ["/", "/ipo", "/ipo/some-ipo", "/ticker/x", "/screener", "/pricing", "/become-an-advisor", "/privacy", "/learn/x", "/news"]) {
      expect(isPrivatePath(u), u).toBe(false);
      expect(plausibleExcludes(plausibleExclude(), u), u).toBe(false);
    }
  });
  it("the real loader sets the exclusions build and data-exclude, once", async () => {
    const appended: Script[] = [];
    await mount(appended, () => true, plausibleExclude());
    await mount(appended, () => true, plausibleExclude());
    expect(appended).toHaveLength(1);
    expect(appended[0].src).toMatch(/\/js\/script\.exclusions\.js$/);
    expect(appended[0].attrs["data-exclude"]).toContain("/**");
  });
});
