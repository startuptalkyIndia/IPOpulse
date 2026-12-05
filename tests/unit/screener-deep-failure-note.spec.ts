import { describe, it, expect, vi } from "vitest";

// The job module imports the DB client at load time; the note formatter is pure, so stub the client out.
vi.mock("@/lib/db", () => ({ prisma: {} }));

import { failureNote } from "@/crons/jobs/screener-deep-scrape";

describe("failureNote", () => {
  it("is undefined when nothing failed, so a clean run keeps empty notes", () => {
    expect(failureNote(4686, [])).toBeUndefined();
  });
  it("names the failed symbols", () => {
    expect(failureNote(4686, ["AAA", "BBB", "CCC"])).toBe(
      "3 of 4686 companies not scraped (screener.in returned nothing): AAA, BBB, CCC",
    );
  });
  it("caps the list so a bad night cannot write a huge note", () => {
    const failed = Array.from({ length: 400 }, (_, i) => `S${i}`);
    const note = failureNote(4686, failed)!;
    expect(note).toContain("400 of 4686");
    expect(note).toContain("S14");
    expect(note).not.toContain("S15,");
    expect(note.endsWith("(+385 more)")).toBe(true);
    expect(note.length).toBeLessThan(300);
  });
});
