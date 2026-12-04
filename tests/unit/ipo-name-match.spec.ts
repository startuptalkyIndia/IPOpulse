import { describe, it, expect } from "vitest";
import { normalizeCompanyName, matchCompanyByName } from "@/lib/ipo-name-match";

// Real names seen on 2026-12-04: ipowatch writes "&", NSE/our DB write "and".
describe("normalizeCompanyName", () => {
  it("treats '&' and 'and' the same", () => {
    expect(normalizeCompanyName("Shree Balajee Tapes & Packaging")).toBe(normalizeCompanyName("Shree Balajee Tapes and Packaging Limited"));
  });
  it("strips Limited and parentheticals", () => {
    expect(normalizeCompanyName("TMC Transformers (India) Limited")).toBe("tmc transformers");
  });
});

describe("matchCompanyByName", () => {
  const ours = [
    { id: 1, name: "Shree Balajee Tapes and Packaging Limited" },
    { id: 2, name: "TMC Transformers (India) Limited" },
    { id: 3, name: "Encube Ethicals Limited" },
  ];
  it("matches the '&' feed names to our 'and' names", () => {
    expect(matchCompanyByName("Shree Balajee Tapes & Packaging", ours)).toBe(1);
    expect(matchCompanyByName("Tmc Transformers", ours)).toBe(2);
    expect(matchCompanyByName("Encube Ethicals", ours)).toBe(3);
  });
  it("does not match unrelated names", () => {
    expect(matchCompanyByName("Cloud Interiors", ours)).toBeNull();
  });
});
