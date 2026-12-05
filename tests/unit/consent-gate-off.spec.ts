import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { isPrivatePath } from "@/lib/plausible-paths";
import { CONSENT_GATE_ENABLED, analyticsConsent, analyticsConsentWith, thirdPartyConsent, thirdPartyConsentWith } from "@/lib/consent-control";

// TEMPORARY consent gate switch (founder 2026-12-05). Gate OFF = no popup, cookieless Plausible loads on public pages.
// Gate ON = today's behaviour. Flip CONSENT_GATE_ENABLED in src/lib/consent-control.ts to bring the popup back.
const read = (p: string) => readFileSync(p, "utf8");
const DOMAIN = "ipopulse.talkytools.com";

type Script = { id: string; src: string; attrs: Record<string, string>; setAttribute: (k: string, v: string) => void };
// Same fake browser as plausible tests: useEffect runs at once, document records appended scripts. One shared document = "one page".
async function mount(appended: Script[], consent: () => boolean) {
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
  Analytics({ hasConsent: consent });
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
