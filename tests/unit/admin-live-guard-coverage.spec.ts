/**
 * Static guard: every /sup-min page, admin server action and /api/admin route re-reads the admin role from the
 * live admin_users row (isLiveAdmin). The JWT role alone keeps working after a demotion or removal.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const src = path.resolve(__dirname, "../../src");
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = path.join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const adminFiles = [
  ...walk(path.join(src, "app/sup-min")).filter((f) => /\/(page|actions)\.tsx?$/.test(f) && f !== path.join(src, "app/sup-min/page.tsx")),
  ...walk(path.join(src, "app/api/admin")).filter((f) => /\/route\.ts$/.test(f)),
  path.join(src, "app/api/cron/run/[job]/route.ts"),
  path.join(src, "app/api/digest/preview/route.ts"),
];

describe("admin surfaces use the live role check", () => {
  it("finds the admin files", () => expect(adminFiles.length).toBeGreaterThanOrEqual(21));
  for (const f of adminFiles) {
    it(`${path.relative(src, f)}`, () => {
      const code = readFileSync(f, "utf8");
      expect(code).toContain("isLiveAdmin");
      expect(code).not.toMatch(/role\s*(!==|===)\s*"admin"/);
    });
  }
  it("the comment-delete route lets an admin delete others' comments only after the live check", () => {
    const code = readFileSync(path.join(src, "app/api/comments/route.ts"), "utf8");
    expect(code).toMatch(/isAdmin = \(role === "admin" \|\| role === "superadmin"\) && \(await isLiveAdmin\(\)\)/);
  });
});
