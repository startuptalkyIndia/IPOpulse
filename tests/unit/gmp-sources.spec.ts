/**
 * Unit tests for the GMP sources — the multi-source scraper behind the
 * product's most-used number. Pure parsing + the failover helper, no DB.
 *
 * Background: on 2026-08-19 the single hardcoded source (ipowatch.in) started
 * returning HTTP 522 and GMP silently stopped updating for a whole day. These
 * tests pin both parsers and, more importantly, the failover itself.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseIpoWatch,
  parseIpoWatchApi,
  parseIpoji,
  parseInvestorGain,
  parseSignedNumber,
  parseAbsoluteDateRange,
  fetchGmpRows,
  SOURCES,
} from "@/lib/scrapers/gmp-sources";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");
const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

describe("parseSignedNumber", () => {
  it("keeps a negative sign that sits outside the currency symbol", () => {
    // The bug this guards: /-?\d+/ on "-₹5" skips the minus (not adjacent to
    // the digit) and reads +5 — inverting exactly the IPOs where a negative
    // GMP is the whole story.
    expect(parseSignedNumber("-₹5")).toBe(-5);
    expect(parseSignedNumber("-₹5 (-5%)")).toBe(-5);
  });

  it("reads positive and decimal premiums", () => {
    expect(parseSignedNumber("₹3")).toBe(3);
    expect(parseSignedNumber("+₹69 (+19%)")).toBe(69);
    expect(parseSignedNumber("₹1,250")).toBe(1250);
    expect(parseSignedNumber("₹2.5")).toBe(2.5);
  });

  it("returns null when no premium is quoted", () => {
    expect(parseSignedNumber("—")).toBeNull();
    expect(parseSignedNumber("")).toBeNull();
  });
});

describe("parseAbsoluteDateRange", () => {
  it("parses an en-dash range with explicit years", () => {
    const { open, close } = parseAbsoluteDateRange("Aug 18, 2026 – Aug 20, 2026");
    expect(ymd(open)).toBe("2026-08-18");
    expect(ymd(close)).toBe("2026-08-20");
  });

  it("parses a range that spans a year boundary", () => {
    const { open, close } = parseAbsoluteDateRange("Dec 30, 2026 – Jan 2, 2027");
    expect(ymd(open)).toBe("2026-12-30");
    expect(ymd(close)).toBe("2027-01-02");
  });

  it("returns nulls for an unparseable cell", () => {
    expect(parseAbsoluteDateRange("—")).toEqual({ open: null, close: null });
  });
});

describe("parseIpoWatch", () => {
  const rows = parseIpoWatch(fixture("gmp-ipowatch.html"));

  it("skips the header and rows with no premium quoted", () => {
    expect(rows.map((r) => r.name)).toEqual(["Shankesh Jewellers", "Dhanwel Hybrid Seeds", "Weak Listing Co"]);
  });

  it("reads a negative GMP as negative", () => {
    expect(rows.find((r) => r.name === "Weak Listing Co")?.gmp).toBe(-5);
  });

  it("maps price band, board type and status", () => {
    const sme = rows.find((r) => r.name === "Dhanwel Hybrid Seeds")!;
    expect(sme.gmp).toBe(12);
    expect(sme.priceBand).toBe("₹95-99");
    expect(sme.boardType).toBe("BSE SME");
    expect(sme.status).toBe("Open");
  });

  it("parses its relative '18-20 August' date format", () => {
    const r = rows.find((x) => x.name === "Shankesh Jewellers")!;
    expect(ymd(r.openDate)?.slice(5)).toBe("08-18");
    expect(ymd(r.closeDate)?.slice(5)).toBe("08-20");
  });
});

describe("parseIpoWatchApi", () => {
  const body = fixture("gmp-ipowatch-api.json");

  it("maps the real feed row to a GmpRow", () => {
    const [r] = parseIpoWatchApi(body);
    expect(r.name).toBe("Antala Industries");
    expect(r.gmp).toBe(0);
    expect(r.priceBand).toBe("₹62 - ₹66");
    expect(r.boardType).toBe("BSE SME");
    expect(r.status).toBe("Closed");
    expect(ymd(r.openDate)?.slice(5)).toBe("10-29");
    expect(ymd(r.closeDate)?.slice(5)).toBe("11-05");
  });

  it("keeps a negative premium negative and skips rows with none quoted", () => {
    const rows = parseIpoWatchApi(
      JSON.stringify({
        status: 1,
        result: [
          { ipoName: "Down Co", ipoGmp: "-₹5", priceBand: "₹100", IPODate: "10 Nov - 12 Nov", Type: "Mainboard", Status: "Open" },
          { ipoName: "No Quote Co", ipoGmp: "—", Type: "Mainboard", Status: "Open" },
        ],
      }),
    );
    expect(rows.map((r) => [r.name, r.gmp])).toEqual([["Down Co", -5]]);
  });

  it("returns [] for a recognised feed that lists nothing (quiet market)", () => {
    expect(parseIpoWatchApi(JSON.stringify({ status: 1, result: [] }))).toEqual([]);
  });

  it("throws when the response is not the feed we know", () => {
    expect(() => parseIpoWatchApi("<html>redesigned</html>")).toThrow();
    expect(() => parseIpoWatchApi(JSON.stringify({ status: 0, result: [] }))).toThrow(/unexpected/);
    expect(() => parseIpoWatchApi(JSON.stringify({ status: 1 }))).toThrow(/unexpected/);
  });
});

describe("parseIpoji", () => {
  const rows = parseIpoji(fixture("gmp-ipoji.html"));

  it("strips the trailing type and status glued onto the name", () => {
    // Source renders "Shankesh Jewellers IPO Mainboard Open" in one cell; if the
    // suffix survives, the name never matches an IPO in our DB.
    expect(rows.map((r) => r.name)).toEqual([
      "Shankesh Jewellers",
      "Sunshine Pictures",
      "Gaja Alternative Asset Management",
      "Credent Connect N Care",
    ]);
  });

  it("reads premiums and drops rows with none quoted", () => {
    expect(rows.map((r) => r.gmp)).toEqual([3, 69, 22, 65]);
  });

  it("parses its absolute date format", () => {
    const r = rows.find((x) => x.name === "Gaja Alternative Asset Management")!;
    expect(ymd(r.openDate)).toBe("2026-08-19");
    expect(ymd(r.closeDate)).toBe("2026-08-21");
  });

  it("keeps board type and status for the BSE SME auto-create path", () => {
    const r = rows.find((x) => x.name === "Credent Connect N Care")!;
    expect(r.boardType).toBe("NSE SME");
    expect(r.status).toBe("Closed");
    expect(r.priceBand).toBe("₹179-189");
  });
});

describe("parseInvestorGain", () => {
  const rows = () => parseInvestorGain(fixture("gmp-investorgain.html"));
  const byName = (n: string) => rows().find((r) => r.name === n);

  it("reads the premium, upper band, board type and status of a mainboard IPO", () => {
    const r = byName("Veritas Finance");
    expect(r).toMatchObject({ gmp: 7, priceBand: "₹351", boardType: "Mainboard", status: "Upcoming" });
  });

  it("drops rows with no premium quoted: '₹ -- (0.00%)' is not a premium of 0", () => {
    expect(byName("Aditya Creative Ornaments")).toBeUndefined();
    expect(byName("Shree Balajee Tapes & Packaging")).toBeUndefined();
    expect(rows().every((r) => r.gmp !== 0)).toBe(true);
  });

  it("decodes '&' in names and keeps BSE SME (the tracker auto-creates BSE SME IPOs from this)", () => {
    expect(byName("Vishwas Refoils & Consumer")).toMatchObject({ gmp: 3, boardType: "BSE SME", status: "Open", priceBand: "₹90" });
  });

  it("keeps closed IPOs, including one badged 'Allotted' (it still has an unlisted premium)", () => {
    expect(byName("A J Packaging")).toMatchObject({ gmp: 8, boardType: "NSE SME", status: "Closed" });
    expect(byName("Monomark Engineering")).toMatchObject({ status: "Closed" });
  });

  it("skips listed IPOs (no U/O/C badge: the listing gain is shown instead)", () => {
    expect(byName("Airpro Technology")).toBeUndefined();
  });

  it("reads open/close dates, also when the cell carries the day's '… GMP: 15' text", () => {
    const r = byName("Integris Medtech")!;
    expect(ymd(r.openDate)?.slice(5)).toBe("12-04");
    expect(ymd(r.closeDate)?.slice(5)).toBe("12-08");
    const u = byName("Veritas Finance")!;
    expect(ymd(u.openDate)?.slice(5)).toBe("12-09");
    expect(ymd(u.closeDate)?.slice(5)).toBe("12-11");
  });

  const row = (gmp: string) =>
    `<table><tbody><tr><td data-label="Name"><a href="/gmp/x-ipo/1/" title="X">X Ltd</a> <span class="badge b">U</span></td>` +
    `<td data-label="GMP">&#8377;<b>${gmp}</b> (1%)<br><b>1 / 2</b></td><td data-label="Price (₹)">100</td>` +
    `<td data-label="Open">9-Dec</td><td data-label="Close">11-Dec</td></tr></tbody></table>`;

  it("keeps a negative premium negative (also with a unicode minus) and reads decimals", () => {
    expect(parseInvestorGain(row("-5"))[0].gmp).toBe(-5);
    expect(parseInvestorGain(row("−5"))[0].gmp).toBe(-5);
    expect(parseInvestorGain(row("2.5"))[0].gmp).toBe(2.5);
    expect(parseInvestorGain(row("1,250"))[0].gmp).toBe(1250);
  });

  it("returns [] for a recognised table where no IPO has a premium yet (quiet market)", () => {
    expect(parseInvestorGain(row("--"))).toEqual([]);
  });

  it("throws on a Cloudflare block page or a table it does not recognise", () => {
    expect(() => parseInvestorGain("<html><title>Just a moment...</title></html>")).toThrow(/table not found/);
    expect(() => parseInvestorGain("<table><tr><td>nothing labelled</td></tr></table>")).toThrow(/no labelled IPO rows/);
  });

  it("throws, instead of reading as a quiet market, when the status badge markup changes (every row would be skipped as 'listed')", () => {
    const html = fixture("gmp-investorgain.html").replace(/class="badge /g, 'class="pill ');
    expect(() => parseInvestorGain(html)).toThrow(/none of \d+ IPO rows could be read/);
  });

  it("throws when the GMP cell no longer wraps the premium in <b>", () => {
    const html = fixture("gmp-investorgain.html").replace(/<b>(-?[\d.,]+|--)<\/b>/g, "<strong>$1</strong>");
    expect(() => parseInvestorGain(html)).toThrow(/none of \d+ IPO rows could be read/);
  });

  it("throws when the name link changes", () => {
    const html = fixture("gmp-investorgain.html").replace(/href="\/gmp\//g, 'href="/ipo-gmp/');
    expect(() => parseInvestorGain(html)).toThrow(/none of \d+ IPO rows could be read/);
  });

  it("does not throw on a normal quiet day: IPOs listed, every GMP an explicit '--'", () => {
    expect(parseInvestorGain(row("--"))).toEqual([]);
  });

  it("does not throw when only listed rows (no U/O/C badge) sit beside one readable '--' row", () => {
    const listed = `<tr><td data-label="Name"><a href="/gmp/y-ipo/2/" title="Y">Y Ltd</a> <span class="text-success">L@120</span></td><td data-label="GMP">&#8377;<b>--</b></td><td data-label="Open">1-Nov</td><td data-label="Close">3-Nov</td></tr>`;
    expect(parseInvestorGain(row("--").replace("<tbody>", `<tbody>${listed}`))).toEqual([]);
  });

  it("keeps an apostrophe and an ampersand in a name (entities are decoded, not deleted)", () => {
    const html = row("7").replace("X Ltd", "Dr. Agarwal&#39;s Health &amp; Co");
    expect(parseInvestorGain(html)[0].name).toBe("Dr. Agarwal's Health & Co");
  });

  it("throws when a required column disappears", () => {
    const noClose = row("7").replace(/<td data-label="Close">[^<]*<\/td>/, "");
    expect(() => parseInvestorGain(noClose)).toThrow(/columns are missing/);
  });
});

describe("fetchGmpRows failover", () => {
  afterEach(() => vi.unstubAllGlobals());

  const ok = (body: string) => () => new Response(body, { status: 200 });
  const status = (code: number) => () => new Response("", { status: code });
  const QUIET_TABLE = "<html><body><table><thead><tr><th>IPO</th></tr></thead><tbody></tbody></table></body></html>";
  type Host = "investorgain" | "ipowatch" | "ipoji";
  /** Fetch router keyed by site; an unlisted site answers 522. A function that throws simulates a timeout/DNS failure. */
  const route = (routes: Partial<Record<Host, () => Response>>) =>
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => {
      const host = (Object.keys(routes) as Host[]).find((h) => String(url).includes(h));
      return host ? routes[host]!() : new Response("", { status: 522 });
    }));
  const IG = () => fixture("gmp-investorgain.html");
  // A real-shaped investorgain page on a quiet day: IPOs are listed, none has a premium yet ("--").
  const IG_QUIET =
    `<table><tbody><tr><td data-label="Name"><a href="/gmp/x-ipo/1/" title="X">X</a> <span class="badge b">U</span></td>` +
    `<td data-label="GMP">&#8377;<b>--</b> (0.00%)</td><td data-label="Price (₹)">100</td>` +
    `<td data-label="Open">9-Dec</td><td data-label="Close">11-Dec</td></tr></tbody></table>`;
  const IW = () => fixture("gmp-ipowatch-api.json");
  const IJ = () => fixture("gmp-ipoji.html");

  it("uses the first source (investorgain) when it works, and stops there", async () => {
    route({ investorgain: ok(IG()), ipowatch: ok(IW()), ipoji: ok(IJ()) });
    const { source, rows, failures } = await fetchGmpRows();
    expect(source).toBe("investorgain");
    expect(SOURCES[0].name).toBe("investorgain");
    expect(rows.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("falls through to ipowatch when investorgain is down, and reports it", async () => {
    route({ investorgain: status(522), ipowatch: ok(IW()) });
    const res = await fetchGmpRows();
    expect(res.source).toBe("ipowatch");
    expect(res.failures).toEqual(["investorgain: HTTP 522"]);
  });

  it("treats a 200 Cloudflare challenge page (no table) as a broken source, not a quiet market", async () => {
    route({ investorgain: ok("<html><title>Just a moment...</title></html>"), ipowatch: ok(IW()) });
    const res = await fetchGmpRows();
    expect(res.source).toBe("ipowatch");
    expect(res.failures[0]).toMatch(/^investorgain: GMP table not found/); // prefix printed once, not "investorgain: investorgain:"
  });

  it("falls through when a source throws (timeout / DNS)", async () => {
    route({
      investorgain: () => { throw new Error("fetch failed"); },
      ipowatch: ok(IW()),
    });
    const res = await fetchGmpRows();
    expect(res.source).toBe("ipowatch");
    expect(res.failures).toEqual(["investorgain: fetch failed"]);
  });

  it("a recognised page with no premiums is a quiet market, not a failure", async () => {
    route({ investorgain: ok(IG_QUIET), ipowatch: ok(JSON.stringify({ status: 1, result: [] })), ipoji: ok(QUIET_TABLE) });
    expect(await fetchGmpRows()).toEqual({ source: "investorgain", rows: [], failures: [] });
  });

  it("an empty source does not hide rows from the next source", async () => {
    route({ investorgain: ok(IG_QUIET), ipowatch: ok(IW()) });
    expect((await fetchGmpRows()).source).toBe("ipowatch");
  });

  it("production on 2026-12-05: ipowatch answers 403 (Cloudflare) from the Hetzner IP, ipoji quotes nothing, investorgain carries the data", async () => {
    route({ investorgain: ok(IG()), ipowatch: status(403), ipoji: ok(IJ()) });
    const res = await fetchGmpRows();
    expect(res.source).toBe("investorgain");
    expect(res.failures).toEqual([]); // no permanent 'partial' for a source we do not need
  });

  it("the preferred source and ipowatch both broken: ipoji's quiet answer is still reported with BOTH failures (the 12-day silent outage of 2026-11-23)", async () => {
    route({ investorgain: ok("<html><body>redesigned</body></html>"), ipowatch: status(403), ipoji: ok(QUIET_TABLE) });
    const res = await fetchGmpRows();
    expect(res.source).toBe("ipoji");
    expect(res.rows).toEqual([]);
    expect(res.failures).toHaveLength(2);
    expect(res.failures[1]).toBe("ipowatch: HTTP 403");
  });

  it("throws with every reason when all sources fail, so the heartbeat flags it", async () => {
    route({});
    await expect(fetchGmpRows()).rejects.toThrow(/All \d+ GMP sources failed/);
    await expect(fetchGmpRows()).rejects.toThrow(/investorgain: HTTP 522/);
    await expect(fetchGmpRows()).rejects.toThrow(/ipowatch: HTTP 522/);
    await expect(fetchGmpRows()).rejects.toThrow(/ipoji: HTTP 522/);
  });
});

describe("SOURCES config", () => {
  it("lists investorgain first (the only source reachable from the production host), then ipowatch, then ipoji", () => {
    expect(SOURCES.map((x) => x.name)).toEqual(["investorgain", "ipowatch", "ipoji"]);
    expect(SOURCES[0].url).toBe("https://www.investorgain.com/report/live-ipo-gmp/331/");
  });

  it("points ipowatch at the /server/api feed (the old /api/ipo path started returning 404 on 2026-12-04 and GMP silently stopped)", () => {
    const iw = SOURCES.find((s) => s.name === "ipowatch");
    expect(iw?.url).toBe("https://ipowatch.in/server/api/ipo/GetIpoGMPHistory");
  });

  it("parses a real row from the moved feed (captured 2026-12-04)", () => {
    const body = JSON.stringify({
      status: 1,
      message: "IPO GMP Data Retrieved Successfully",
      result: [
        { id: 1562, ipoName: "A J Packaging", ipo_slug: "a-j-packaging-ipo-details", ipoGmp: "₹10", trendIcon: "down", priceBand: "₹175 - ₹180", estListing: "₹190 (5.56%)", IPODate: "01 Dec - 03 Dec", Type: "NSE Emerge", Status: "Closed", LastUpdated: "04 Dec, 17:05" },
        { id: 1570, ipoName: "Encube Ethicals", ipoGmp: "₹227", priceBand: "₹625 - ₹657", IPODate: "03 Dec - 07 Dec", Type: "Mainboard", Status: "Open" },
      ],
    });
    const rows = parseIpoWatchApi(body);
    expect(rows.map((r) => [r.name, r.gmp, r.boardType, r.status])).toEqual([
      ["A J Packaging", 10, "NSE Emerge", "Closed"],
      ["Encube Ethicals", 227, "Mainboard", "Open"],
    ]);
  });
});
