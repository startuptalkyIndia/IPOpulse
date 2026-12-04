import { describe, it, expect, vi, beforeEach } from "vitest";

const fetchGmpRows = vi.fn();
vi.mock("@/lib/scrapers/gmp-sources", () => ({ fetchGmpRows: () => fetchGmpRows() }));
vi.mock("@/lib/scrapers/bse-ipo", () => ({ slugifyIpoName: (n: string) => n.toLowerCase().replace(/\W+/g, "-") }));

const upsert = vi.fn();
vi.mock("@/lib/db", () => ({
  prisma: {
    ipo: {
      findMany: async () => [
        { id: 1, name: "Shree Balajee Tapes and Packaging Limited" },
        { id: 2, name: "TMC Transformers (India) Limited" },
      ],
      upsert: vi.fn(),
    },
    ipoGmp: { findUnique: async () => null, upsert: (a: unknown) => upsert(a) },
  },
}));

import { trackGmp } from "@/crons/jobs/gmp-tracker";

const row = (name: string, gmp: number) => ({ name, gmp, priceBand: "", openDate: null, closeDate: null, boardType: "Mainboard", status: "Open" });

describe("trackGmp", () => {
  beforeEach(() => {
    upsert.mockReset();
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  it("saves GMP for names that differ only by '&' vs 'and'", async () => {
    fetchGmpRows.mockResolvedValue({ source: "ipowatch", rows: [row("Shree Balajee Tapes & Packaging", 0), row("Tmc Transformers", 29)], failures: [] });
    const res = await trackGmp();
    expect(res.rowsIn).toBe(2);
    expect(res.rowsError).toBe(0);
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it("makes a dead source visible: rowsError and the failure in notes even when a fallback answered", async () => {
    fetchGmpRows.mockResolvedValue({ source: "ipoji", rows: [], failures: ["ipowatch: HTTP 404"] });
    const res = await trackGmp();
    expect(res.rowsError).toBe(1);
    expect(res.notes).toContain("SOURCES FAILED: ipowatch: HTTP 404");
  });
});
