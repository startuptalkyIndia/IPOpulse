/**
 * GMP sources — where Grey Market Premium numbers come from, and how each
 * source's HTML becomes rows. Pure functions + one fetch helper; no DB, so the
 * parsers are unit-testable against captured fixtures.
 *
 * Sources are tried in order and the first that yields rows wins. Why more
 * than one: on 2026-08-19 ipowatch.in went down (Cloudflare HTTP 522 from its
 * origin) and GMP — the product's most-used number — silently stopped updating
 * for a whole day. A single hardcoded source is a single point of failure on
 * the most important feature, so the job fails over instead. It only gives up
 * (and throws, so the heartbeat flags it) when EVERY source fails, and the
 * winning source's name is recorded in ipo_gmp.source.
 */

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export interface GmpRow {
  name: string;
  gmp: number;
  priceBand: string;  // "₹103" (upper band) or "₹62-66"
  openDate: Date | null;
  closeDate: Date | null;
  boardType: string;  // "BSE SME" | "NSE SME" | "Mainboard"
  status: string;     // Upcoming | Open | Closed | Listed (the source's label)
}

/** One GMP source: where to fetch it and how to turn its HTML into rows. */
export interface GmpSource {
  /** Stored in ipo_gmp.source so a row's origin is always auditable. */
  name: string;
  url: string;
  /**
   * Turn the response body into rows. Contract: return [] ONLY when the page /
   * feed was recognised and genuinely lists no premiums (a quiet market); THROW
   * when the structure is not what we expect (layout changed, not JSON, ...) so
   * a broken scraper is never mistaken for an empty market.
   */
  parse: (body: string) => GmpRow[];
}

function stripTags(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#\d+;/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Pull a signed number out of a GMP cell. Currency symbols must be stripped
 * BEFORE matching: on "-₹5" a bare /-?\d+/ skips the minus (it is not adjacent
 * to the digit) and reads +5 — inverting the sign on exactly the IPOs where a
 * negative GMP is the whole story.
 */
export function parseSignedNumber(cell: string): number | null {
  const cleaned = cell.replace(/[₹,\s]/g, "");
  const m = cleaned.match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** Parse "12-16 June" / "30 May-3 June" → open/close dates (year inferred). */
export function parseDateRange(s: string): { open: Date | null; close: Date | null } {
  const m = s.match(/(\d{1,2})\s*([A-Za-z]+)?\s*[-–]\s*(\d{1,2})\s*([A-Za-z]+)/);
  if (!m) return { open: null, close: null };
  const closeMon = MONTHS[m[4].slice(0, 3).toLowerCase()];
  const openMon = m[2] ? MONTHS[m[2].slice(0, 3).toLowerCase()] : closeMon;
  if (openMon === undefined || closeMon === undefined) return { open: null, close: null };
  const now = new Date();
  const mk = (day: number, mon: number) => {
    let y = now.getUTCFullYear();
    if (mon - now.getUTCMonth() > 6) y -= 1; // December rows seen in January
    if (now.getUTCMonth() - mon > 6) y += 1; // January rows seen in December
    return new Date(Date.UTC(y, mon, day));
  };
  return { open: mk(parseInt(m[1], 10), openMon), close: mk(parseInt(m[3], 10), closeMon) };
}

/** Parse "Aug 18, 2026 – Aug 20, 2026" → open/close dates (year is explicit). */
export function parseAbsoluteDateRange(s: string): { open: Date | null; close: Date | null } {
  const one = (t: string): Date | null => {
    const m = t.match(/([A-Za-z]{3,})\s+(\d{1,2}),?\s*(\d{4})/);
    if (!m) return null;
    const mon = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (mon === undefined) return null;
    return new Date(Date.UTC(parseInt(m[3], 10), mon, parseInt(m[2], 10)));
  };
  const parts = s.split(/[–—]|\s-\s/).map((p) => p.trim()).filter(Boolean);
  return { open: parts[0] ? one(parts[0]) : null, close: parts[1] ? one(parts[1]) : null };
}

/** Every <tr> in the document, as arrays of plain-text cells. */
function tableRows(html: string): string[][] {
  const out: string[][] = [];
  for (const table of html.match(/<table[\s\S]*?<\/table>/g) ?? []) {
    for (const tr of table.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
      out.push((tr.match(/<t[dh][\s\S]*?<\/t[dh]>/g) ?? []).map(stripTags));
    }
  }
  return out;
}

/**
 * ipowatch.in layout:
 * Name | GMP | Trend | Price Band | Est. Listing | Date | Type | Status | Updated
 */
export function parseIpoWatch(html: string): GmpRow[] {
  const rows: GmpRow[] = [];
  for (const cells of tableRows(html)) {
    if (cells.length < 8 || cells[0] === "IPO Name" || !cells[0]) continue;
    const gmp = parseSignedNumber(cells[1]);
    if (gmp === null) continue;
    const { open, close } = parseDateRange(cells[5] ?? "");
    rows.push({
      name: cells[0],
      gmp,
      priceBand: cells[3] ?? "",
      openDate: open,
      closeDate: close,
      boardType: cells[6] ?? "",
      status: cells[7] ?? "",
    });
  }
  return rows;
}

/**
 * ipowatch.in JSON feed (GET /server/api/ipo/GetIpoGMPHistory; moved from /api/ipo/... on 2026-12-04). The site moved to a
 * client-rendered Next.js app on ~2026-11-06: the HTML now ships no table (just
 * "Loading GMP data..."), so parseIpoWatch above reads nothing. The page itself
 * fetches this feed, with the same columns the old table had:
 *   ipoName | ipoGmp | priceBand | IPODate ("29 Oct - 05 Nov") | Type | Status
 * It lists only IPOs that have a GMP tracked, so [] is a real (quiet) answer.
 */
export function parseIpoWatchApi(body: string): GmpRow[] {
  const json = JSON.parse(body) as { status?: unknown; result?: unknown };
  if (json?.status !== 1 || !Array.isArray(json.result)) {
    throw new Error("ipowatch: unexpected API response shape");
  }
  const rows: GmpRow[] = [];
  for (const r of json.result as Array<Record<string, unknown>>) {
    const name = typeof r.ipoName === "string" ? r.ipoName.trim() : "";
    const gmp = parseSignedNumber(String(r.ipoGmp ?? ""));
    if (!name || gmp === null) continue;
    const { open, close } = parseDateRange(String(r.IPODate ?? ""));
    rows.push({
      name,
      gmp,
      priceBand: String(r.priceBand ?? ""),
      openDate: open,
      closeDate: close,
      boardType: String(r.Type ?? ""),
      status: String(r.Status ?? ""),
    });
  }
  return rows;
}

/**
 * ipoji.com layout:
 * IPO | Type | Price Band | GMP | GMP % | Indicative Listing | Open – Close | Status | Updated
 *
 * Its first cell glues name + type + status together ("Shankesh Jewellers IPO
 * Mainboard Open"), so the trailing type/status/"IPO" are peeled back off —
 * otherwise the name never matches an IPO in our DB.
 */
export function parseIpoji(html: string): GmpRow[] {
  // No table at all = the layout changed (or we got a block page). A table whose
  // rows carry no premium is a different thing: ipoji shows exactly that when
  // nothing has a GMP yet.
  if (!/<table[\s>]/.test(html)) throw new Error("ipoji: GMP table not found (layout changed)");
  const rows: GmpRow[] = [];
  for (const cells of tableRows(html)) {
    if (cells.length < 8 || !cells[0] || /^IPO$/i.test(cells[0])) continue;
    const boardType = cells[1] ?? "";
    const status = cells[7] ?? "";
    const gmp = parseSignedNumber(cells[3] ?? "");
    if (gmp === null) continue; // "—" = no GMP quoted yet
    let name = cells[0].trim();
    for (const suffix of [status, boardType]) {
      if (!suffix) continue;
      const esc = suffix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      name = name.replace(new RegExp(`\\s*${esc}\\s*$`, "i"), "");
    }
    name = name.replace(/\s*IPO\s*$/i, "").trim();
    if (!name) continue;
    const { open, close } = parseAbsoluteDateRange(cells[6] ?? "");
    rows.push({ name, gmp, priceBand: cells[2] ?? "", openDate: open, closeDate: close, boardType, status });
  }
  return rows;
}

/** Decode the entities a company name can carry. (stripTags deletes numeric entities, which turns "Agarwal&#39;s" into "Agarwals".) */
function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

/**
 * investorgain.com live GMP report (server-rendered table; reachable from the Hetzner host, which
 * Cloudflare blocks for ipowatch since the 2026-12-04 move). Cells carry `data-label`, so they are
 * read by label, not by position:
 *   Name (link + board badge "NSE SME"/"BSE SME" + status badge U/O/C) | GMP (first <b> = rupees,
 *   "--" when none is quoted yet) | Price (upper band) | Open | Close ("9-Dec", or "4-Dec GMP: 15"
 *   once the day's GMP is shown) | ...
 * Listed IPOs carry no U/O/C badge (the listing gain is shown instead), and a post-listing number is
 * not a grey-market premium, so those rows are skipped. Throws when the structure is not recognised
 * (no table, e.g. a Cloudflare block page, or no labelled rows) per the GmpSource contract.
 */
export function parseInvestorGain(html: string): GmpRow[] {
  if (!/<table[\s>]/.test(html)) throw new Error("investorgain: GMP table not found (layout changed or block page)");
  const STATUS: Record<string, string> = { U: "Upcoming", O: "Open", C: "Closed" };
  const rows: GmpRow[] = [];
  let labelledRows = 0;
  let understood = 0;
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    const cells = new Map<string, string>();
    for (const td of tr.match(/<td[\s\S]*?<\/td>/g) ?? []) {
      const label = td.match(/data-label="([^"]*)"/)?.[1];
      if (label) cells.set(label, td);
    }
    if (!cells.has("Name")) continue; // header / repeated header row
    const cell = (prefix: string) => [...cells].find(([k]) => k.startsWith(prefix))?.[1];
    const nameCell = cells.get("Name")!;
    const gmpCell = cell("GMP");
    const openCell = cell("Open");
    const closeCell = cell("Close");
    if (!gmpCell || !openCell || !closeCell) {
      throw new Error("investorgain: expected GMP/Open/Close columns are missing (layout changed)");
    }
    labelledRows++;

    const name = decodeEntities((nameCell.match(/<a [^>]*href="\/gmp\/[^"]*"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "").replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    const badges = [...nameCell.matchAll(/<span class="badge[^"]*">([\s\S]*?)<\/span>/g)].map((m) => stripTags(m[1]));
    const code = badges.find((b) => /^[UOC]$/.test(b));
    if (!name || !code) continue; // listed (or unrecognised) — not a pre-listing premium

    // The premium is the first <b> of the GMP cell: "7", "2.5", "-5" or "--" (none quoted yet). Never
    // regex the whole cell: "₹ -- (0.00%)" would read as a premium of 0.00.
    const gmpText = stripTags(gmpCell.match(/<b>([\s\S]*?)<\/b>/)?.[1] ?? "").replace(/[₹,\s]/g, "").replace(/[−–]/g, "-");
    const hasPremium = /^[+-]?\d+(?:\.\d+)?$/.test(gmpText);
    // A row we fully understood: a U/O/C IPO whose GMP cell is either a number or an explicit "none yet".
    if (hasPremium || /^-{1,2}$|^—$/.test(gmpText)) understood++;
    if (!hasPremium) continue;

    const day = (c: string) => stripTags(c).match(/^(\d{1,2})-([A-Za-z]{3})/);
    const o = day(openCell);
    const c = day(closeCell);
    const { open, close } = o && c ? parseDateRange(`${o[1]} ${o[2]} - ${c[1]} ${c[2]}`) : { open: null, close: null };
    const price = stripTags(cell("Price") ?? "").replace(/,/g, "");
    rows.push({
      name,
      gmp: parseFloat(gmpText),
      priceBand: /^\d+(?:\.\d+)?$/.test(price) ? `₹${price}` : "",
      openDate: open,
      closeDate: close,
      boardType: badges.find((b) => /^(NSE|BSE)\s*SME$/i.test(b)) ?? "Mainboard",
      status: STATUS[code],
    });
  }
  if (labelledRows === 0) throw new Error("investorgain: no labelled IPO rows found (layout changed)");
  // Rows whose name link, status badge or GMP cell we could not read are skipped one by one, so a markup
  // change would otherwise return [] and read as a quiet market (the 2026-11-23 failure). A real page always
  // has at least one open/upcoming/closed IPO we can fully read, with a premium or an explicit "--".
  if (understood === 0) throw new Error(`investorgain: none of ${labelledRows} IPO rows could be read (badge, name or GMP markup changed)`);
  return rows;
}

export const SOURCES: GmpSource[] = [
  // 2026-12-05: investorgain first. ipowatch (same JSON, better schema) is answered with a Cloudflare
  // "Just a moment" HTTP 403 from the Hetzner host on BOTH its old and new path, so from production it is
  // dead and listing it first would flag the job "partial" every 4 hours. It stays as the fallback (it
  // works from other networks), and ipoji last (it lists IPOs but quotes no premium).
  { name: "investorgain", url: "https://www.investorgain.com/report/live-ipo-gmp/331/", parse: parseInvestorGain },
  // ipowatch moved its backend under /server on 2026-12-04 (the old /api/ipo/... path 404s from
  // other networks, so the source silently fell back to ipoji). Same JSON shape, same parser.
  { name: "ipowatch", url: "https://ipowatch.in/server/api/ipo/GetIpoGMPHistory", parse: parseIpoWatchApi },
  { name: "ipoji", url: "https://ipoji.com/ipo-gmp", parse: parseIpoji },
];

/**
 * Try each source in order; return the first that yields rows. A source that
 * 5xx's, times out, or whose structure we no longer recognise is broken, and we
 * move on. A source that loads and is recognised but lists no premiums is
 * HEALTHY-EMPTY (a quiet market between IPOs): if no source has rows but at
 * least one is healthy-empty, return zero rows instead of failing the job —
 * otherwise every lull in the IPO calendar pages the heartbeat for nothing.
 * Only when every source is broken does this throw.
 */
export async function fetchGmpRows(): Promise<{ source: string; rows: GmpRow[]; failures: string[] }> {
  const failures: string[] = [];
  let healthyEmpty: string | null = null;
  for (const src of SOURCES) {
    try {
      const res = await fetch(src.url, {
        headers: { "User-Agent": UA, Accept: "application/json,text/html,application/xhtml+xml" },
        redirect: "follow",
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) {
        failures.push(`${src.name}: HTTP ${res.status}`);
        continue;
      }
      const rows = src.parse(await res.text());
      if (rows.length === 0) {
        healthyEmpty ??= src.name;
        continue;
      }
      if (failures.length) {
        console.warn(`[gmp-tracker] fell back to ${src.name} — ${failures.join("; ")}`);
      }
      return { source: src.name, rows, failures };
    } catch (err) {
      // Parser errors already start with their own source name ("ipoji: GMP table not found"): do not print it twice.
      const msg = (err instanceof Error ? err.message : String(err)).replace(new RegExp(`^${src.name}:\\s*`), "");
      failures.push(`${src.name}: ${msg}`);
    }
  }
  if (healthyEmpty) {
    if (failures.length) console.warn(`[gmp-tracker] no GMPs listed (${healthyEmpty}); other sources broken — ${failures.join("; ")}`);
    return { source: healthyEmpty, rows: [], failures };
  }
  throw new Error(`All ${SOURCES.length} GMP sources failed — ${failures.join("; ")}`);
}
