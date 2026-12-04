import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const adrs = [
  { id: 1, adrSymbol: "INFY", nseSymbol: null, ratio: null },
  { id: 2, adrSymbol: "TTM", nseSymbol: null, ratio: null },
  { id: 3, adrSymbol: "WIT", nseSymbol: null, ratio: null },
];
const update = vi.fn();
vi.mock("@/lib/db", () => ({
  prisma: {
    usAdrlisting: { findMany: async () => adrs, update: (a: unknown) => update(a) },
    bhavcopyDaily: { findFirst: async () => null },
    company: { findFirst: async () => null },
  },
}));

import { updateUsAdrs, fetchAdrPrice } from "@/crons/jobs/us-adrs";

const ok = (price: number) => new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: price } }] } }), { status: 200 });
const notFound = () => new Response(JSON.stringify({ chart: { result: null, error: { code: "Not Found" } } }), { status: 404 });

describe("fetchAdrPrice", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("returns a price, gone for 404 Not Found, and error for other failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(13)).mockResolvedValueOnce(notFound()).mockResolvedValueOnce(new Response("x", { status: 503 })).mockRejectedValueOnce(new Error("timeout")));
    expect(await fetchAdrPrice("INFY")).toEqual({ kind: "price", price: 13 });
    expect(await fetchAdrPrice("TTM")).toEqual({ kind: "gone" });
    expect(await fetchAdrPrice("X")).toEqual({ kind: "error", reason: "HTTP 503" });
    expect(await fetchAdrPrice("Y")).toEqual({ kind: "error", reason: "timeout" });
  });

  it("a bare 404 with a non-Yahoo body (proxy, block page) is an error, not delisted", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("<html>blocked</html>", { status: 404 })).mockResolvedValueOnce(new Response(JSON.stringify({ chart: { result: null, error: { code: "Too Many Requests" } } }), { status: 404 })));
    expect(await fetchAdrPrice("A")).toEqual({ kind: "error", reason: "HTTP 404" });
    expect(await fetchAdrPrice("B")).toEqual({ kind: "error", reason: "HTTP 404" });
  });
});

describe("updateUsAdrs", () => {
  beforeEach(() => update.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it("counts a delisted symbol as skipped (named in notes), not an error, so a healthy run is not partial", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => (u.includes("USDINR") ? ok(92) : u.includes("TTM") ? notFound() : ok(10))));
    const res = await updateUsAdrs();
    expect(res.rowsIn).toBe(2);
    expect(res.rowsError).toBe(0);
    expect(res.notes).toContain("TTM");
    expect(res.notes).toContain("delisted");
  });

  it("when every symbol comes back gone (a Yahoo problem) the run reports errors, not a quiet success", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => (u.includes("USDINR") ? ok(92) : notFound())));
    const res = await updateUsAdrs();
    expect(res.rowsIn).toBe(0);
    expect(res.rowsError).toBe(3);
  });

  it("a USD/INR failure is a failed run (rowsError set), not a silent success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 503 })));
    const res = await updateUsAdrs();
    expect(res.rowsIn).toBe(0);
    expect(res.rowsError).toBe(3);
    expect(res.notes).toContain("USD/INR fetch failed");
  });

  it("still counts a real failure as an error and names the symbol", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      if (u.includes("USDINR")) return ok(92);
      if (u.includes("WIT")) return new Response("x", { status: 503 });
      return ok(10);
    }));
    const res = await updateUsAdrs();
    expect(res.rowsError).toBe(1);
    expect(res.notes).toContain("WIT (HTTP 503)");
  });
});
