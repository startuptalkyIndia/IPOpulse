// Signed, read-only, COUNTS-ONLY stats for the Manage dashboard. Contract: Manage/docs/product-stats-spec.md.
// Auth: HMAC-SHA256 with MANAGE_STATS_SECRET (read by NAME from env, never written anywhere). Fails closed when unset.
// No user row, email, name, plan name or amount ever enters the body: it is built from integers and a time only.
// The handler is pure (dependencies injected) so tests exercise the exact production logic.
import { createHmac, timingSafeEqual } from "node:crypto";

export const MANAGE_STATS_PATH = "/api/manage-stats";
export const MAX_SKEW_SECONDS = 300;
export const MIN_SECRET_LENGTH = 32;
export const RATE_MAX = 30;
export const RATE_WINDOW_MS = 60_000;
export const TOTAL_BUDGET_MS = 2800; // Manage aborts at 3 s
export const CORE_MAX_MS = 2500;
export const KPI_MIN_BUDGET_MS = 400; // less than this left = key numbers skipped this time
export const KPI_CACHE_MS = 5 * 60 * 1000; // last good key numbers reused (Manage polls every 10 min and caches 5)

export const hmacHex = (secret: string, message: string): string => createHmac("sha256", secret).update(message).digest("hex");
export const requestMessage = (ts: string): string => `${ts}.GET.${MANAGE_STATS_PATH}`;

function sameHex(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Why a request is refused, or null when it is signed correctly. Never returns or logs the secret or a signature. */
export function authFailure(secret: string | undefined, ts: string | null, sig: string | null, nowMs: number): string | null {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return "secret not configured";
  if (!ts || !sig) return "missing header";
  if (!/^\d{1,12}$/.test(ts)) return "bad timestamp";
  if (Math.abs(Math.floor(nowMs / 1000) - Number(ts)) > MAX_SKEW_SECONDS) return "stale timestamp";
  if (!sameHex(sig.trim().toLowerCase(), hmacHex(secret, requestMessage(ts)))) return "bad signature";
  return null;
}

// Subscribers that are our own or test mailboxes are left out.
export const EXCLUDED_EMAIL_DOMAINS = ["ipopulse.com", "ipoplatform.com", "ipopulse.talkytools.com", "startuptalky.com", "talkytools.com", "example.test", "example.com", "mailinator.com"];

export interface StatsCounts { signupsTotal: number; signups7d: number; paying: number }

/** Names are the contract with Manage (product-stats.ts: plain identifiers, max 24, non-negative integers). The body is built from this list only. */
export const KEY_NUMBER_NAMES = [
  "accountsWithAiKey", "watchlistItems", "comments", "pollVotes", "applicationsLogged", "alertsActive", "alertsFired", "pushSubscribers",
  "newsletterSubscribers", "advisorsApproved", "advisorClicks", "feedbackReceived",
] as const;
export type KeyNumberName = (typeof KEY_NUMBER_NAMES)[number];
export type KeyNumbers = Record<KeyNumberName, number>;

export interface StatsBody {
  version: 1;
  asOf: string;
  signups: { total: number; last7d: number };
  paying: { customers: number }; // active PREMIUM members
  kpis?: KeyNumbers;
}

const n = (v: unknown): number => Math.max(0, Math.trunc(Number(v) || 0));

/** The ONLY place the body is built: integers and a time. Anything else cannot be added by accident. */
export function buildBody(c: StatsCounts, now: Date, k?: Partial<Record<KeyNumberName, unknown>> | null): StatsBody {
  const body: StatsBody = {
    version: 1,
    asOf: now.toISOString().replace(/\.\d{3}Z$/, "Z"),
    signups: { total: n(c.signupsTotal), last7d: n(c.signups7d) },
    paying: { customers: n(c.paying) },
  };
  if (k) body.kpis = Object.fromEntries(KEY_NUMBER_NAMES.map((name) => [name, n(k[name])])) as KeyNumbers;
  return body;
}

export type Executor = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
const first = (res: { rows: Record<string, unknown>[] }): Record<string, unknown> => res.rows[0] ?? {};
export const STATEMENT_TIMEOUT_MS = 2500;
/** The own/test domains go into the SQL as literals (no parameter) after a strict check, so the raw query takes no values. */
export function domainList(domains: readonly string[]): string {
  for (const d of domains) if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(d)) throw new Error("bad domain in EXCLUDED_EMAIL_DOMAINS");
  return domains.map((d) => `'${d}'`).join(", ");
}
const DOMAINS = domainList(EXCLUDED_EMAIL_DOMAINS);

/** The client is the app's Prisma client; only $transaction is used. Each query runs in its own READ ONLY transaction with a server-side
 * statement_timeout, so a stuck query is cancelled by Postgres and cannot hold one of the site's pool connections after we have answered. */
export interface TxClient { $executeRawUnsafe(sql: string): Promise<unknown>; $queryRawUnsafe(sql: string): Promise<unknown> }
export interface PrismaLike { $transaction<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> }
export function makeExecutor(client: PrismaLike): Executor {
  return {
    query: async (sql) => {
      const rows = await client.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
        await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
        return tx.$queryRawUnsafe(sql);
      });
      return { rows: rows as Record<string, unknown>[] };
    },
  };
}
async function defaultExecutor(): Promise<Executor> { return makeExecutor((await import("@/lib/db")).prisma as unknown as PrismaLike); }

/**
 * Real account = a user who is not soft-deleted, not banned, and whose e-mail domain is not on our own/test list (live DB 2026-12-10: 13 users,
 * 11 real: gmail, hotmail and one other domain; ipopulse.com and ipoplatform.com are ours). signups = real accounts. paying = real accounts on plan
 * PREMIUM whose planExpiresAt is empty or still in the future (live: 0 PREMIUM).
 */
const REAL_USERS = `SELECT u.id, u."createdAt", u."aiKeyVerified" FROM users u WHERE u."deletedAt" IS NULL AND u.banned = false AND lower(split_part(u.email, '@', 2)) NOT IN (${DOMAINS})`;
export const CORE_SQL = `
  WITH ru AS (${REAL_USERS})
  SELECT (SELECT count(*) FROM ru)::int AS total,
         (SELECT count(*) FROM ru WHERE "createdAt" >= now() - interval '7 days')::int AS last7d,
         (SELECT count(*) FROM users u JOIN ru ON ru.id = u.id WHERE u.plan = 'PREMIUM' AND (u."planExpiresAt" IS NULL OR u."planExpiresAt" > now()))::int AS paying`;
export async function countStats(ex?: Executor): Promise<StatsCounts> {
  const e = ex ?? (await defaultExecutor());
  const r = first(await e.query(CORE_SQL));
  return { signupsTotal: n(r.total), signups7d: n(r.last7d), paying: n(r.paying) };
}

/**
 * Key numbers, counts only. Per-user tables go through real accounts (ru); soft-deleted and banned users never count. comments = not hidden.
 * accountsWithAiKey = a working AI key saved (aiKeyVerified). alertsActive = is_active; alertsFired = fired_at set. pollVotes = IPO poll votes.
 * advisorsApproved = approved_at set. advisorClicks and feedbackReceived and newsletterSubscribers have no user link, so own test rows count
 * too (newsletter = every address that signed up). pushSubscribers = browser push subscriptions of real accounts or anonymous visitors.
 * Nothing selected can carry an e-mail, name, comment text, key, phone, bank detail, UPI id or IP.
 */
export const KPI_SQL = `
  WITH ru AS (${REAL_USERS})
  SELECT
    (SELECT count(*) FROM ru WHERE ru."aiKeyVerified" = true)::int AS accounts_with_ai_key,
    (SELECT count(*) FROM watchlist_items w JOIN ru ON ru.id = w.user_id)::int AS watchlist_items,
    (SELECT count(*) FROM comments c JOIN ru ON ru.id = c.user_id WHERE c.hidden = false)::int AS comments,
    (SELECT count(*) FROM ipo_polls p JOIN ru ON ru.id = p.user_id)::int AS poll_votes,
    (SELECT count(*) FROM ipo_applications a JOIN ru ON ru.id = a.user_id)::int AS applications_logged,
    (SELECT count(*) FROM alerts al JOIN ru ON ru.id = al."userId" WHERE al.is_active = true)::int AS alerts_active,
    (SELECT count(*) FROM alerts al JOIN ru ON ru.id = al."userId" WHERE al.fired_at IS NOT NULL)::int AS alerts_fired,
    (SELECT count(*) FROM push_subs ps LEFT JOIN ru ON ru.id = ps.user_id WHERE ps.user_id IS NULL OR ru.id IS NOT NULL)::int AS push_subscribers,
    (SELECT count(*) FROM newsletter_subs)::int AS newsletter_subscribers,
    (SELECT count(*) FROM advisors ad JOIN ru ON ru.id = ad.user_id WHERE ad.approved_at IS NOT NULL)::int AS advisors_approved,
    (SELECT count(*) FROM advisor_clicks)::int AS advisor_clicks,
    (SELECT count(*) FROM "Feedback")::int AS feedback_received`;
export async function countKeyNumbers(ex?: Executor): Promise<KeyNumbers> {
  const e = ex ?? (await defaultExecutor());
  const r = first(await e.query(KPI_SQL));
  return {
    accountsWithAiKey: n(r.accounts_with_ai_key), watchlistItems: n(r.watchlist_items), comments: n(r.comments), pollVotes: n(r.poll_votes),
    applicationsLogged: n(r.applications_logged), alertsActive: n(r.alerts_active), alertsFired: n(r.alerts_fired), pushSubscribers: n(r.push_subscribers),
    newsletterSubscribers: n(r.newsletter_subscribers), advisorsApproved: n(r.advisors_approved), advisorClicks: n(r.advisor_clicks), feedbackReceived: n(r.feedback_received),
  };
}

export interface Deps {
  secret: string | undefined;
  now: () => Date;
  counts: () => Promise<StatsCounts>;
  kpis?: () => Promise<KeyNumbers>;
  /** Called only for requests that are NOT correctly signed. */
  limit: (ip: string) => { ok: boolean; resetInMs: number } | Promise<{ ok: boolean; resetInMs: number }>;
  /** Cache TTL for key numbers; 0 = off. */
  kpiCacheMs?: number;
  /** Mutable holder so the cache survives across requests (the route owns one). */
  kpiCache?: { at: number; value: KeyNumbers } | null;
  setKpiCache?: (c: { at: number; value: KeyNumbers }) => void;
}

const NOSTORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } as const;

async function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`${what} timed out`)), ms); })]); }
  finally { if (timer) clearTimeout(timer); }
}

/** Pure request handler (injected deps). Auth first; a correctly signed request is never rate-limited, so a flood cannot lock Manage out. */
export async function handleManageStats(headers: Headers, ip: string, deps: Deps): Promise<Response> {
  const startedMs = Date.now();
  const why = authFailure(deps.secret, headers.get("x-manage-timestamp"), headers.get("x-manage-signature"), deps.now().getTime());
  if (why) {
    const rl = await deps.limit(ip);
    if (!rl.ok) return new Response(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: { ...NOSTORE, "Content-Type": "application/json", "Retry-After": String(Math.max(1, Math.ceil(rl.resetInMs / 1000))) } });
    console.warn(`manage-stats: refused (${why})`); // reason only: never the secret, the signature or the timestamp value
    return new Response(null, { status: 401, headers: NOSTORE });
  }
  try {
    const counts = await within(deps.counts(), CORE_MAX_MS, "core counts");
    let k: KeyNumbers | null = null;
    if (deps.kpis) {
      try {
        const ttl = deps.kpiCacheMs ?? KPI_CACHE_MS;
        if (deps.kpiCache && Date.now() - deps.kpiCache.at < ttl) k = deps.kpiCache.value;
        else {
          const left = TOTAL_BUDGET_MS - (Date.now() - startedMs);
          if (left < KPI_MIN_BUDGET_MS) throw new Error("no time left");
          k = await within(deps.kpis(), left, "key numbers");
          deps.setKpiCache?.({ at: Date.now(), value: k });
        }
      } catch (e) { console.error("manage-stats: key numbers failed", e instanceof Error ? e.message : "unknown"); }
    }
    const body = JSON.stringify(buildBody(counts, deps.now(), k));
    return new Response(body, { status: 200, headers: { ...NOSTORE, "Content-Type": "application/json", "x-manage-signature": hmacHex(deps.secret as string, body) } });
  } catch (err) {
    console.error("manage-stats: count failed", err instanceof Error ? err.message : "unknown");
    return new Response(JSON.stringify({ error: "Internal error" }), { status: 500, headers: { ...NOSTORE, "Content-Type": "application/json" } });
  }
}
