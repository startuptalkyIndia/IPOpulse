import { describe, it, expect } from "vitest";
import { nextOpeningText } from "@/lib/next-opening";

const now = new Date("2026-12-04T10:00:00Z");
const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("nextOpeningText", () => {
  it("falls back when nothing upcoming", () => {
    expect(nextOpeningText([], now)).toContain("check Upcoming");
  });
  it("ignores null and past open dates", () => {
    expect(nextOpeningText([{ name: "A", openDate: null }, { name: "B", openDate: d("2026-12-01") }], now)).toContain("check Upcoming");
  });
  it("names the soonest, not the first listed", () => {
    const t = nextOpeningText([{ name: "Late", openDate: d("2026-12-20") }, { name: "Soon", openDate: d("2026-12-09") }], now);
    expect(t).toContain("Soon opens in 5 days");
    expect(t).toContain("9 Dec");
  });
  it("says tomorrow and today", () => {
    expect(nextOpeningText([{ name: "X", openDate: d("2026-12-05") }], now)).toContain("opens tomorrow");
    expect(nextOpeningText([{ name: "X", openDate: d("2026-12-04") }], now)).toContain("opens today");
  });
});
