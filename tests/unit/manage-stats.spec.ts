import { describe, it, expect, vi, afterEach } from "vitest";
import { createHmac } from "node:crypto";
import {
  EXCLUDED_EMAIL_DOMAINS, KEY_NUMBER_NAMES, authFailure, domainList, buildBody, countKeyNumbers, countStats, handleManageStats, type Deps, type KeyNumbers,
} from "@/lib/manage-stats";

const SECRET = "x".repeat(40);
const hmac = (s: string, m: string) => createHmac("sha256", s).update(m).digest("hex");
const KPI: KeyNumbers = {
  accountsWithAiKey: 2, watchlistItems: 30, comments: 8, pollVotes: 12, applicationsLogged: 5, alertsActive: 4, alertsFired: 1, pushSubscribers: 3,
  newsletterSubscribers: 50, advisorsApproved: 1, advisorClicks: 20, feedbackReceived: 1,
};

function headers(o: { ts?: number; sig?: string | null; secretForSig?: string; omitTs?: boolean } = {}): Headers {
  const ts = o.ts ?? Math.floor(Date.now() / 1000);
  const h = new Headers();
  if (!o.omitTs) h.set("x-manage-timestamp", String(ts));
  if (o.sig !== null) h.set("x-manage-signature", o.sig ?? hmac(o.secretForSig ?? SECRET, `${ts}.GET./api/manage-stats`));
  return h;
}
const deps = (o: Partial<Deps> = {}): Deps => ({
  secret: SECRET, now: () => new Date(), counts: async () => ({ signupsTotal: 9, signups7d: 1, paying: 2 }), kpis: async () => KPI,
  limit: () => ({ ok: true, resetInMs: 1000 }), kpiCacheMs: 0, ...o,
});
afterEach(() => { vi.useRealTimers(); });

describe("GET /api/manage-stats handler", () => {
  it("good signature: exact shape, signed body, exact numbers, noindex, no cookies", async () => {
    const res = await handleManageStats(headers(), "1.1.1.1", deps());
    expect(res.status).toBe(200);
    const raw = await res.text();
    const json = JSON.parse(raw);
    expect(Object.keys(json)).toEqual(["version", "asOf", "signups", "paying", "kpis"]);
    expect(json.asOf).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(json.signups).toEqual({ total: 9, last7d: 1 });
    expect(json.paying).toEqual({ customers: 2 }); // active PREMIUM members
    expect(Object.keys(json.kpis)).toEqual([...KEY_NUMBER_NAMES]);
    expect(json.kpis).toEqual(KPI);
    for (const v of Object.values(json.kpis)) expect(Number.isInteger(v) && (v as number) >= 0).toBe(true);
    expect(res.headers.get("x-manage-signature")).toBe(hmac(SECRET, raw));
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("names are plain identifiers within Manage's limits (max 24, letters and digits, 40 chars)", () => {
    expect(KEY_NUMBER_NAMES.length).toBeLessThanOrEqual(24);
    for (const k of KEY_NUMBER_NAMES) expect(k).toMatch(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/);
  });

  it("body holds no user row or PII", async () => {
    const raw = await (await handleManageStats(headers(), "1.1.1.1", deps({ counts: async () => ({ signupsTotal: 1, signups7d: 0, paying: 0, email: "a@b.c", name: "Secret Person" } as never), kpis: async () => ({ ...KPI, email: "a@b.c" } as never) }))).text();
    expect(raw).not.toMatch(/@|Secret Person|"email"|"name"|userId/i);
  });

  it("bad signature, stale or future ts, missing headers -> 401 with an empty body; nothing is queried", async () => {
    let queried = 0; const d = deps({ counts: async () => { queried++; return { signupsTotal: 0, signups7d: 0, paying: 0 }; } });
    const bad = await handleManageStats(headers({ secretForSig: "y".repeat(40) }), "2.2.2.2", d);
    expect(bad.status).toBe(401); expect(await bad.text()).toBe("");
    expect((await handleManageStats(headers({ ts: Math.floor(Date.now() / 1000) - 400 }), "2.2.2.2", d)).status).toBe(401);
    expect((await handleManageStats(headers({ ts: Math.floor(Date.now() / 1000) + 400 }), "2.2.2.2", d)).status).toBe(401);
    expect((await handleManageStats(headers({ sig: null }), "2.2.2.2", d)).status).toBe(401);
    expect((await handleManageStats(headers({ omitTs: true }), "2.2.2.2", d)).status).toBe(401);
    expect(queried).toBe(0);
  });

  it("secret unset or shorter than 32 characters -> 401 even for a request signed with it", async () => {
    expect((await handleManageStats(headers(), "3.3.3.3", deps({ secret: undefined }))).status).toBe(401);
    expect((await handleManageStats(headers({ secretForSig: "short" }), "3.3.3.3", deps({ secret: "short" }))).status).toBe(401);
    expect(authFailure("a".repeat(31), "1", "x", Date.now())).toBe("secret not configured");
  });

  it("a signed request is never rate-limited; unsigned ones are, with 429", async () => {
    let calls = 0;
    const d = deps({ limit: () => { calls++; return { ok: false, resetInMs: 5000 }; } });
    expect((await handleManageStats(headers(), "4.4.4.4", d)).status).toBe(200);
    expect(calls).toBe(0);
    const r = await handleManageStats(headers({ sig: "deadbeef" }), "4.4.4.4", d);
    expect(r.status).toBe(429); expect(r.headers.get("retry-after")).toBe("5");
  });

  it("a failing key-number query leaves kpis out; the core counts still answer", async () => {
    const res = await handleManageStats(headers(), "5.5.5.5", deps({ kpis: async () => { throw new Error("boom"); } }));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(Object.keys(j)).toEqual(["version", "asOf", "signups", "paying"]);
    expect(j.signups).toEqual({ total: 9, last7d: 1 });
  });

  it("a key-number query that never finishes cannot push the answer past Manage's 3 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const p = handleManageStats(headers(), "6.6.6.6", deps({ kpis: () => new Promise(() => {}) }));
    await vi.advanceTimersByTimeAsync(2900);
    const res = await p;
    expect(res.status).toBe(200);
    expect(Object.keys(await res.json())).not.toContain("kpis");
  });

  it("a core query that never finishes answers 500 inside Manage's 3 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const p = handleManageStats(headers(), "7.7.7.7", deps({ counts: () => new Promise(() => {}) }));
    await vi.advanceTimersByTimeAsync(2600);
    const res = await p;
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal error" });
  });

  it("key numbers are reused for the cache window and refreshed after it", async () => {
    let kcalls = 0; let cache: { at: number; value: KeyNumbers } | null = null;
    const mk = (ttl: number) => deps({ kpis: async () => { kcalls++; return KPI; }, kpiCacheMs: ttl, get kpiCache() { return cache; }, setKpiCache: (c: { at: number; value: KeyNumbers }) => { cache = c; } } as Partial<Deps>);
    const a = await (await handleManageStats(headers(), "8.8.8.8", mk(60000))).json();
    const b = await (await handleManageStats(headers(), "8.8.8.8", mk(60000))).json();
    expect(kcalls).toBe(1); expect(b.kpis).toEqual(a.kpis);
    await handleManageStats(headers(), "8.8.8.8", mk(0));
    expect(kcalls).toBe(2);
  });

  it("core count failure -> 500 with the generic body only", async () => {
    const res = await handleManageStats(headers(), "9.9.9.9", deps({ counts: async () => { throw new Error("boom with secret detail"); } }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal error" });
  });
});

describe("SQL and helpers", () => {
  it("the SQL keeps its filters: real users only, own/test domains inlined, no PII columns, no parameters, paying = live PREMIUM", async () => {
    const seen: { text: string; params: unknown[] | undefined }[] = [];
    const ex = { query: async (text: string, params?: unknown[]) => { seen.push({ text, params }); return { rows: [{}] }; } };
    await countStats(ex); await countKeyNumbers(ex);
    const [core, kpi] = seen;
    for (const q of [core, kpi]) {
      expect(q.params).toBeUndefined();
      expect(q.text).toMatch(/FROM users u WHERE u\."deletedAt" IS NULL AND u\.banned = false AND lower\(split_part\(u\.email, '@', 2\)\) NOT IN \(/);
      for (const d of EXCLUDED_EMAIL_DOMAINS) expect(q.text).toContain(`'${d}'`);
    }
    for (const d of ["ipopulse.com", "ipoplatform.com", "startuptalky.com", "talkytools.com", "mailinator.com", "example.com"]) expect(EXCLUDED_EMAIL_DOMAINS).toContain(d);
    expect(core.text).toMatch(/u\.plan = 'PREMIUM' AND \(u\."planExpiresAt" IS NULL OR u\."planExpiresAt" > now\(\)\)/);
    // every per-user table goes through ru
    for (const t of ["watchlist_items w JOIN ru ON ru.id = w.user_id", "comments c JOIN ru ON ru.id = c.user_id", "ipo_polls p JOIN ru ON ru.id = p.user_id", "ipo_applications a JOIN ru ON ru.id = a.user_id", 'alerts al JOIN ru ON ru.id = al."userId"', "advisors ad JOIN ru ON ru.id = ad.user_id"]) expect(kpi.text).toContain(`FROM ${t}`);
    expect(kpi.text).toMatch(/c\.hidden = false/);
    expect(kpi.text).toMatch(/al\.is_active = true/);
    expect(kpi.text).toMatch(/al\.fired_at IS NOT NULL/);
    expect(kpi.text).toMatch(/ad\.approved_at IS NOT NULL/);
    expect(kpi.text).toMatch(/ru\."aiKeyVerified" = true/);
    // never selects identities, content, keys, contact or payout details
    const selected = (core.text + kpi.text).replace(/lower\(split_part\(u\.email, '@', 2\)\)/g, "");
    expect(selected).not.toMatch(/\.(email|name|passwordHash|body|aiApiKey|phone|upi_id|bank_account|ifsc|full_name|endpoint|p256dh|auth|ip_address|user_agent|userAgent|message|notes)\b/i);
    expect(selected).not.toMatch(/\b(FROM|JOIN)\s+(sessions|AdminUser|advisor_commissions|AdvisorPayout|data_deletion_logs|ai_spend_logs|"DataDeletionLog"|"Session")\b/i);
  });

  it("domainList refuses anything that is not a plain domain", () => {
    expect(domainList(["a.com", "b-c.io"])).toBe("'a.com', 'b-c.io'");
    for (const bad of ["a'; DROP TABLE x;--", "A.COM", "a b.com", "", "-a.com"]) expect(() => domainList([bad])).toThrow();
  });

  it("count helpers map snake_case rows to the exact names and clamp", async () => {
    const k = await countKeyNumbers({ query: async () => ({ rows: [{ poll_votes: BigInt(5), comments: "7", alerts_active: -4, alerts_fired: 2.9 }] }) });
    expect(k.pollVotes).toBe(5); expect(k.comments).toBe(7); expect(k.alertsActive).toBe(0); expect(k.alertsFired).toBe(2);
    expect(Object.keys(k)).toEqual([...KEY_NUMBER_NAMES]);
    expect(await countStats({ query: async () => ({ rows: [{ total: 4, last7d: 1, paying: "2" }] }) })).toEqual({ signupsTotal: 4, signups7d: 1, paying: 2 });
  });

  it("buildBody clamps to non-negative integers and ignores unknown names", () => {
    const b = buildBody({ signupsTotal: -3, signups7d: 2.9, paying: -1 }, new Date("2026-12-08T00:00:00.000Z"), { pollVotes: "7", comments: -1, evil: 99 } as never);
    expect(b.signups).toEqual({ total: 0, last7d: 2 });
    expect(b.paying).toEqual({ customers: 0 });
    expect(b.kpis!.pollVotes).toBe(7); expect(b.kpis!.comments).toBe(0);
    expect(Object.keys(b.kpis!)).toEqual([...KEY_NUMBER_NAMES]);
  });
});

describe("default executor", () => {
  it("runs read-only with a statement_timeout and returns the rows", async () => {
    vi.resetModules();
    const log: string[] = [];
    const tx = { $executeRawUnsafe: async (q: string) => { log.push(q); return 0; }, $queryRawUnsafe: async (q: string) => { log.push("QUERY"); return [{ total: 3, last7d: 1 }]; } };
    vi.doMock("@/lib/db", () => ({ prisma: { $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) } }));
    const m = await import("@/lib/manage-stats");
    expect(await m.countStats()).toEqual({ signupsTotal: 3, signups7d: 1, paying: 0 });
    expect(log).toEqual(["SET TRANSACTION READ ONLY", `SET LOCAL statement_timeout = ${m.STATEMENT_TIMEOUT_MS}`, "QUERY"]);
    vi.doUnmock("@/lib/db");
  });
});

describe("proxy", () => {
  it("src/proxy.ts guards only /sup-min and /my, so /api/manage-stats is never redirected to sign-in", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../../src/proxy.ts", import.meta.url), "utf8");
    expect(src).toMatch(/matcher:\s*\["\/sup-min\/:path\*", "\/my\/:path\*"\]/);
    expect(src).not.toMatch(/\/api/);
  });
});
