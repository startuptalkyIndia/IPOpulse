// GET /api/manage-stats: signed counts for Manage (manage.talkytools.com). Not linked, not in the sitemap, no cookies.
// Spec: Manage/docs/product-stats-spec.md. /api/health does not depend on this route. src/proxy.ts only guards /sup-min and /my,
// so this path needs no allow-list entry: the HMAC signature is the only credential.
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { RATE_MAX, RATE_WINDOW_MS, countKeyNumbers, countStats, handleManageStats, type KeyNumbers } from "@/lib/manage-stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let kpiCache: { at: number; value: KeyNumbers } | null = null; // last good key numbers (module level, per process)

export async function GET(req: Request): Promise<Response> {
  const env = process.env.MANAGE_STATS_KPI_CACHE_MS; // 0 = no cache (tests); unset = 5 minutes
  return handleManageStats(req.headers, clientIp(req), {
    secret: process.env.MANAGE_STATS_SECRET,
    now: () => new Date(),
    counts: () => countStats(),
    kpis: () => countKeyNumbers(),
    // Only unsigned requests reach this; a signed one is never limited.
    limit: (ip) => { const r = rateLimit("manage-stats", ip, RATE_MAX, RATE_WINDOW_MS); return { ok: r.ok, resetInMs: r.resetInMs }; },
    kpiCacheMs: env !== undefined && env !== "" ? Number(env) : undefined,
    kpiCache,
    setKpiCache: (c) => { kpiCache = c; },
  });
}
