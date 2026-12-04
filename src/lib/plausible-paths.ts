// Paths where analytics must never run: the admin area, signed-in areas, APIs and one-time-token pages.
// One list, used twice: the gate (no script on these pages, and a "plausible_ignore" flag while one is open)
// and Plausible's own data-exclude (the script served as script.exclusions.js drops events for them even after in-app navigation).
// A prefix covers the page itself and everything under it (so /reset-password/<token> is covered by "/reset-password").
export const PLAUSIBLE_PRIVATE_PATHS: readonly string[] = ["/sup-min", "/api", "/account", "/advisor", "/my", "/login", "/signin", "/signup", "/register", "/embed"];

export function isPrivatePath(pathname: string): boolean {
  return PLAUSIBLE_PRIVATE_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// Plausible data-exclude syntax: comma-separated, "**" = any depth.
export function plausibleExclude(): string {
  return PLAUSIBLE_PRIVATE_PATHS.flatMap((p) => [p, `${p}/**`]).join(",");
}
