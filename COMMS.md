## 2026-12-10 IST - Manage stats endpoint, branch feat/manage-stats-20261210 (not deployed)
- What: signed, counts-only GET /api/manage-stats (src/app/api/manage-stats/route.ts, src/lib/manage-stats.ts) so Manage shows IPOpulse's own live numbers (founder order 2026-12-06). Same contract as the other products: HMAC-SHA256 over `ts.GET./api/manage-stats`, 5-minute window, signed body, 401 with an empty body on any failure or when MANAGE_STATS_SECRET is unset or under 32 characters; unsigned requests limited to 30 a minute per IP (in-memory `rateLimit`); signed ones never limited; 2.5 s core cap, 2.8 s total; each query in its own READ ONLY transaction with statement_timeout 2500 through the Prisma client (raw SQL, no parameters; own/test domain list inlined after a strict a-z0-9.- check).
- Proxy: src/proxy.ts matches only /sup-min and /my, so no allow-list change; a test proves the matcher has no /api entry.
- Definitions: real account = users row not soft-deleted, not banned, e-mail domain not ipopulse.com, ipoplatform.com, ipopulse.talkytools.com, startuptalky.com, talkytools.com, example.test, example.com, mailinator.com. paying = real accounts on plan PREMIUM whose planExpiresAt is empty or in the future. 12 key numbers: accountsWithAiKey, watchlistItems, comments (not hidden), pollVotes, applicationsLogged, alertsActive, alertsFired, pushSubscribers, newsletterSubscribers, advisorsApproved (approved_at set), advisorClicks, feedbackReceived. advisorClicks, feedbackReceived, newsletterSubscribers have no user link, so our own test rows count too. Never selects an e-mail, name, comment text, key, phone, UPI, bank detail or IP.
- Live check (read-only, 2026-12-10): 13 users, 11 real (gmail, hotmail, one other domain; 2 are ours), 0 in the last 7 days, 0 PREMIUM; 1 account with a verified AI key; everything else 0; queries 6 and 9 ms. The unknown domain emalupe.com (1 user) is counted as real.
- No compose change: the app reads `.env` through env_file; port 3065; DATABASE_URL carries its pool limits in docker-compose.yml. MANAGE_STATS_SECRET goes into /home/ubuntu/IPOpulse/.env. Manage side: registry entry + labels (Manage main).
- Verify: 17 new tests, full suite 377 pass, mutation check (dropping the banned filter fails a test), tsc clean after `prisma generate`. Prisma raw-query path proven only by the signed call at deploy.
- Needs: an independent review, then a named deploy go; MANAGE_STATS_SECRET in IPOpulse .env and STATS_SECRET_IPOPULSE in Manage .env.

## 2026-12-05 IST - Consent gate OFF review fixes (branch consent-gate-off-20261205, NOT merged, NOT deployed)

Route audit: signed-in and token areas are /my/* (proxy.ts-gated), /advisor/*, /account/*, /sup-min/*, plus /login, /signin, /signup, /register, /embed and /api; ALL are in `src/lib/plausible-paths.ts`, which feeds Plausible's exclusions build (`script.exclusions.js` + `data-exclude`), so a client-side move from a public page into them is not counted (new test uses Plausible's own matcher on the real folder tree). /r is a redirect route handler, /become-an-advisor is a public form page. GA4 stays on `thirdPartyConsent` (off while the gate is off). Fixed: privacy sentence ('without cookies or personal data' removed). Tests render the real loader and walk the real folders.

## 2026-12-10 · Yahoo symbol remap APPLIED in production (founder "go" + chose "Run the Yahoo remap" in the question)
- Preview showed all 8 pass the guards (1 company per symbol, name matches, override empty); one transaction `UPDATE 8`, then COMMIT. Overrides now 10 (the 8 + TATAMOTORS->TMPV, ZOMATO->ETERNAL, untouched). The repo script `scripts/remap-yahoo-symbols-20261205.ts` could not run in the container (tsx: esbuild platform binary missing there), so the same guards were run as SQL. Rollback: set yahoo_symbol NULL for ids 217, 278, 912, 1336, 3827, 1435, 1907, 2019.
- Same day, read-only: AI jobs show 0 failures in the last 5 days (market_news_brief 15 ok, daily_market_summary 3, next_day_preview 3); the 6 failures were 2026-11-18..12-04, the fleet went API-first on 12-04 (inference). GMP fix verified live: `source=investorgain`, ipo_gmp has today's rows, Vishwas created once.
- 83f968b (deploy evidence) is already on origin/main; nothing to push.

## 2026-12-06 00:31 IST · DEPLOYED 94bcc9a to Hetzner (deploy agent: DONE)
- **Shipped:** GMP primary source investorgain, `/embed/subscription` widget, AI CLI failure reason, `screener_deep` failed-symbol notes (fb4b403 -> 94bcc9a, 16 files). No schema, dependency or env change. Founder "go" 2026-12-06 ~00:20 IST.
- **Evidence:** fresh pre-deploy dump `/home/ubuntu/backups/IPOpulse/predeploy-20261205-1854.sql.gz` (47 MB, gzip -t ok); container `ipopulse-ipopulse-1` Created 2026-12-05T18:57:18Z, healthy, restart=always; `/`, `/ipo`, `/api/health`, `/embed`, `/embed/gmp`, `/embed/subscription` all 200; subscription widget has no nav/footer; compiled bundle contains "investorgain"; no errors in the first 5 minutes of logs.
- **NOT yet verified:** the GMP fix itself. `gmp_tracker` runs `20 */4` IST, the last run was 00:20 IST (before the deploy), the next is about **04:20 IST on 2026-12-06**. Check then: `ingestion_runs` notes read `source=investorgain; ~14/16 matched+saved` with no SOURCES FAILED, and `ipo_gmp` has a row dated 2026-12-06 (newest was 2026-11-23). Also confirm Vishwas Refoils & Consumer (BSE SME) was created exactly once.
- **Still open:** Yahoo remap (needs founder approval), nginx `/embed/` X-Frame-Options exemption, why the server's Claude CLI fails now and then.
- **Rollback (plain text, for emergencies):** git reset to fb4b403 on the server and rebuild, as written in the deploy agent's report.
- **Note:** the deploy agent did not append its line to `_shared/DEPLOY_LOG.md` (outside this project's folder; the master session should add it).

## 2026-12-05 IST: consent gate OFF, temporary (founder: "stop consent gate for all products until I ask"; branch consent-gate-off-20261205, not merged, not deployed)
- **What:** no cookie popup and no "Cookie settings" link; our own cookieless Plausible (pro.talkytools.com) loads on public pages without a click. Admin, signed-in and token pages stay excluded as before. Files: src/lib/consent-control.ts, banner, footer link, AnalyticsGate, GoogleAnalytics (GA4 kept OFF: loads only with the gate ON and a real Accept), privacy page sentence.
- **The ONE switch:** `CONSENT_GATE_ENABLED` in `src/lib/consent-control.ts`. `false` = shipped state. Flip to `true` and rebuild to restore today's behaviour exactly (banner shown, analytics only after Accept). No env variable.
- **Nothing else that needs consent loads while the gate is off.** A visitor with an old stored Accept does not count for anything except our own cookieless Plausible.
- **Tests:** tests/unit/consent-gate-off.spec.ts: gate off (no popup, loads once on a public path, never on a private path, no second script, third-party stays off) and gate on (today's behaviour).
- **Privacy text:** one sentence added saying page views are counted with our own cookieless analytics, no cookies or personal data, no popup. Re-check the wording when the gate is switched back on.

## 2026-12-05 IST - Plausible wired, consent-gated (branch plausible-all-20261205, NOT merged, NOT deployed)

Founder "set plausible for all products". Spec: own Plausible (https://pro.talkytools.com), site `ipopulse.talkytools.com`, loads ONLY after the visitor accepts analytics, never on admin / signed-in / one-time-token pages, CSP allows pro.talkytools.com, public build args in Dockerfile and compose (no new server .env key).
- Loader `src/lib/_shared/analytics/Analytics.tsx` (vendored, same as SeizeLead: `exclude` prop, default script `script.exclusions.js`), `src/components/AnalyticsGate.tsx` (banner consent, remount on `consent-updated`, reload on withdrawal, `plausible_ignore` flag on private pages), `src/lib/plausible-paths.ts` (the one private-path list, also fed to `data-exclude`).
- GA4 was UNGATED in code: `layout.tsx` rendered the gtag script as soon as `NEXT_PUBLIC_GA4_ID` existed, with no consent check (and the tags sat directly under <html>). FIXED: moved into `src/components/GoogleAnalytics.tsx`, which loads only with an ID AND analytics consent (BankTalky pattern). It stays dormant (the ID is not set in production, IP-13), so nothing changes live. GA4 KEPT, Plausible ADDED; dropping GA4 is a founder call.
- Tests `plausible.spec.ts`: nothing loads before consent, nothing without a domain, script and data-domain correct after consent, private paths excluded, CSP, Dockerfile and compose values.
- Needs before it records anything: the Plausible site `ipopulse.talkytools.com` must exist on pro.talkytools.com (master: `Plausible.Sites.create` rpc, see `_shared/docs/plausible-rollout-20261204.md`); events for an unregistered site are dropped. Deploy is an image REBUILD (the domain is baked in). After deploy run the verification list in section 6 of that doc.

## 2026-12-04 IST - Session check: live health OK; GMP has no fresh data (source quiet) and the ipowatch fallback is dead. Read-only, nothing changed.

**Live (Hetzner, after the 2026-12-03 move):** `https://ipopulse.talkytools.com/api/health` ok, `/ipo` 200, container healthy, no real errors in the last 2 h (one Next "Server Reference ID" probe line = bot noise). The AWS digest line "ipopulse-ipopulse-1 UNHEALTHY" is stale: the AWS app container is stopped on purpose by the migration.

**GMP:** last GMP row in `ipo_gmp` is 2026-11-23; `gmp_tracker` has run "success, 0/0" every 4 h since 2026-12-03. Cause checked by hand: ipoji.com lists all current IPOs (Encube, Integris, Travelstack, ...) but shows "—" for GMP on every row (nothing quoted yet), so 0 rows is honest, not a parser fault. The second source, ipowatch.in JSON feed (`/api/ipo/GetIpoGMPHistory`), now returns HTTP 404 (IIS 404 page; the site itself is up), so we have one working source and no fallback. 12 IPOs are live or upcoming (7 live, 5 upcoming from 7-8 Dec) with no GMP on our pages until a source quotes one.

## 2026-12-05 · 20-day log review (founder: "check logs for last 20 days and fix any error")
- **Read:** `ingestion_runs` 20 days (42 job/status groups), FLEET_ERRORS (nothing for IPOpulse), live container log (the container is 22h old, so older app log is gone; ingestion_runs is the 20-day record), prod page smoke test (all 200).
- **Biggest:** GMP stale since 2026-11-23. ipowatch is Cloudflare-blocked from the Hetzner IP (403 on both paths); fixed in code with investorgain as primary (570556c). Needs deploy.
- **Also fixed in code:** AI CLI failure reason now reported (was blank), `screener_deep` names its failed symbols.
- **Needs founder:** approval to run the Yahoo symbol remap script (8 renamed companies); deploy of the above; nginx still sends X-Frame-Options on /embed (confirmed live 2026-12-05).
- **Correction:** my earlier note "nothing deployed" was wrong by 12-05: the server runs `973ef75`, which already includes the 12-04 GMP URL fix, IP-05 window, IP-17 and the embed builder. Not deployed: the `/embed/subscription` widget (a2ca7dc) and everything in this entry.
- **Git:** local main is 2 ahead / 8 behind origin (another session pushed analytics, consent and admin-guard work); the only conflict in a merge simulation is TASKS.md text.

## 2026-12-04 · Embed widget was unframeable; IP-05, IP-17 (part)
- **Found:** live `/embed/gmp` returns `X-Frame-Options: SAMEORIGIN` (app, next.config.ts) and CSP `frame-ancestors 'self'` (nginx). The "embed on your blog" widget therefore renders blank on any other site. Also the /embed FAQ claimed anonymous usage tracking that does not exist.
- **Done (local→pushed per push log, NOT deployed):** `0ad1d76` `/embed/:path+` gets no XFO + `frame-ancestors *`, rest of site unchanged; test `tests/unit/embed-headers.spec.ts` uses Next's own path matcher and fails if the rule is loosened to `:path*` (which would also catch `/embed`). FAQ wording corrected. `bbe1302` crawler_health us_adrs window 30h→80h (IP-05). `300c6fa`/`e5b0ece` quiet-day next-opening text on /ipo and homepage tile (IP-17 part).
- **Open:** nginx must also exempt `/embed/` (see TASKS). Deploy needs founder "go" + deploy tooling repointed to Hetzner.

## 2026-12-04 IST - us_adrs: three delisted ADR symbols deactivated in the LIVE DB (Hetzner). Data change only, no code, no deploy.

**Cause:** `us_adrs` has been "partial" every day since 2026-10-12 (9 updated, 3 errors; last success 2026-10-12). Yahoo answers "No data found, symbol may be delisted" for `TTM` (Tata Motors ADR), `WNS` and `IPRU`; the other nine return prices. The job counted the three as errors daily and its notes do not name symbols.

**Done (user said go, 2026-12-04):** on the Hetzner production DB (`5.222.39.205`, container `ipopulse-postgres-1`; IPOpulse moved there from AWS on 2026-12-03) `update us_adr_listings set active=false where adr_symbol in ('TTM','WNS','IPRU')` -> 3 rows; now 9 active, 3 inactive. Soft flag, nothing deleted. **Rollback:** `update us_adr_listings set active=true where adr_symbol in ('TTM','WNS','IPRU')`.
**Verified live:** 2026-12-04 16:30 UTC run = success, rows_in 9, rows_error 0, "ADR prices: 9 updated at USD/INR 92.96." (first clean run since 2026-10-12). Code fix (e0e22b7, 571eaed, reviewed, pushed) is NOT deployed.
**Not done:** the AWS postgres container for IPOpulse is a stale copy; I did not touch it. Code fix still open (name failed symbols in notes; treat Yahoo "Not Found" as skipped, not error): needs review, and deploy only on a named go; note deploy tooling still targets AWS (`CLAUDE.md` server-move banner), so IPOpulse needs repointing before any deploy. `YTRA` is quoting about $0.77 and may be next.
**State of the live copy:** Hetzner folder is at `fb25467`, 15 commits behind origin/main: the lot/issue-size fix, the next 16.4.6 bump, the AI api_first mode and the admin-guard fix are all NOT deployed.

## 2026-11-21 IST - Competitor follow-up: ipoguru.in/ipo-widgets (founder link). NOT built, NOT deployed.

**Read in full (one page, no block):** a no-sign-up widget BUILDER. Three widgets (IPO GMP with trend line, IPO reviews = analyst consensus, IPO allotment), options: IPOs All/Mainboard/SME, rows 5/8/12, theme light/dark, colour picker to match the site, live preview with real data, copy-code as script (recommended, auto-height, no scrollbars) or iframe; paste guides for WordPress, Blogger, any site; fair-use rules (do: paste as is, credit is inside the widget; don't: hide or crop the "Data by IPO Guru" footer, edit figures, present GMP or reviews as advice); FAQ (free, update frequency, speed, credit, colours, official-ness). Stated: updates every few minutes. Their growth loop = a credit link inside every embedded widget, and the same credit is required on the API.

**Ours today (`src/app/embed/page.tsx`, `/embed/gmp`):** one fixed iframe widget (GMP), static design, "Powered by IPOpulse" footer with `utm_source=embed` links, FAQ, mailto for custom requests, GMP refreshed when the job runs.

| They have | We have | Best version for us |
|---|---|---|
| Builder with live preview and copy-code | a static snippet and a fixed design | small `/embed` builder: choose rows, Mainboard/SME, theme, accent colour; preview iframe; copy snippet (query params on the same `/embed/gmp` route, validated by allow-list) |
| 3 widgets (GMP, reviews, allotment) | 1 (GMP) | add subscription (data already in `ipo_subscription`) and allotment-date widgets; a reviews widget only if the analyst-consensus idea is ever approved |
| Auto-height script embed | iframe only, fixed height | optional script that resizes the iframe via postMessage; keep iframe as fallback |
| Credit inside the widget, fair-use rules stated | credit footer exists, "fine to remove for non-commercial" | keep credit mandatory on every widget (growth loop), state the rules, add a visible link to IPOpulse IPO pages; drop the "removing is fine" line |
| Light/dark + colour match | none | theme + accent params |

**Why it matters:** the widget credit is the cheapest backlink and referral loop in this niche (fits TASKS IP-15 "no acquisition channel"). Cost is low: our route already exists and reads our own data. Risks to design for: iframe abuse and load (cache headers, rate limit by IP, allow-list params), clickjacking headers (the `/embed/*` route must allow framing while the rest of the site denies it), and no personal data collected (keep the current "anonymous" promise honest: we currently say we track usage; confirm what is actually logged).

**Do not copy:** their page text, builder look, widget names or credit wording.

## 2026-12-04 IST — Fleet QA fix: every admin page, action and route re-reads the live admin role (branch fleet-fix-20261204, not deployed)
- **What:** 19 admin files (all /sup-min pages and actions except login, all /api/admin routes except ai-settings which already had it) now call `isLiveAdmin()` from `src/lib/admin-live-guard.ts` instead of trusting the JWT role; `/api/comments` DELETE lets an admin remove other people's comments only after the same live check. Each still performs its own check as its first statement.
- **Why:** SUPER_ADMIN_STANDARD and LEARNINGS "an admin gate must re-read the LIVE user row". These routes mint and overwrite the live Kite and Fyers broker tokens, so a demoted admin's still-valid JWT must not keep that power.
- **Done when:** no `role === "admin"` string left under admin surfaces; static coverage test `tests/unit/admin-live-guard-coverage.spec.ts` passes; tsc 0 errors; unit suite passes.
- **Out of scope:** AI mode design (admin DB setting + CLAUDE_FALLBACK_API_KEY, already API-first by design 2026-11-21), schema, copy.
- **Verify:** `npx prisma generate && npx tsc --noEmit` clean; `npx vitest run` 26 files / 270 tests pass. No `next build`, no live check.

## 2026-11-21 IST — test: AI-settings admin guard fails closed when the DB read throws (branch ai-api-first-traps-20261121, not deployed)

**Spec:** what = one test in `tests/unit/admin-ai-settings-guard.spec.ts`: with a valid superadmin token and `adminUser.findUnique` rejecting, GET and POST never return 200 (403 or an unhandled throw = 500). why = review note: fail-closed was true by code only. done-when = test passes; it would fail if the guard swallowed the error and returned true. out-of-scope = code changes, other admin routes, deploy. verify = vitest, tsc, build.
**Evidence:** guard spec now 6 tests. Numbers in the commit message.

## 2026-11-21 IST — security: AI-settings admin guard re-reads the live role; api_first timeout 60 s (branch ai-api-first-traps-20261121, not deployed)

**Spec:** what = (a) `/api/admin/ai-settings` GET and POST now use `isLiveAdmin()` (new `src/lib/admin-live-guard.ts`), which checks the token role as a pre-filter and then re-reads the role from the live `admin_users` row by session id; (b) `API_FIRST_TIMEOUT_MS` 30 s to 60 s in `src/lib/claude-runner.ts` (same as api_key mode); (c) correction of the earlier COMMS entry. why = review note 2 (a demoted admin kept the route, which can now switch the product to a paid-key mode, until the JWT expired) and note 3 (a 30 s API timeout can bill and then fall to the CLI: duplicate work). done-when = a demoted admin holding a still-valid superadmin token gets 403, a removed admin gets 403, a live admin gets 200; tsc, full tests, `npm run build` pass. out-of-scope = other admin routes (same pattern, still JWT-only: see TASKS), deploy, default mode. verify = the three commands below.
**Correction of the earlier entry (branch ai-api-first-20261121):** it says `claude-runner-modes.spec.ts` has "13 pass". The file has 14 tests (10 api_first + 4 unchanged-mode), as the independent review counted. It also says the Next bump is not in that commit: true for that commit; it is the next commit (1171c00) on the same branch and on main.
**Evidence:** new `tests/unit/admin-ai-settings-guard.spec.ts` 5 pass (no session 403, plain user 403 without a DB read, live admin 200, demoted admin with a valid token 403 on GET and POST, removed admin 403). Full-suite, tsc and build results are in the commit message below.

## 2026-11-21 IST — security: next 16.4.6 (build refused 16.4.3) (branch ai-api-first-20261121, not deployed)

**Spec:** what = `npm install next@16.4.6` only (package.json, package-lock.json). why = `next build` on 16.4.3 stops with SecurityFatalError, so the server build and the pre-push build would fail. done-when = tsc 0 errors, full tests pass, real `npm run build` exits 0 with no flags. out-of-scope = any other dependency, code, deploy. verify = the three commands below.
**Evidence:** `next` 16.4.6 installed; tsc 0 errors; tests pass (unchanged counts); `npm run build` exit 0.

## 2026-11-21 IST — AI provider mode "api_first" (API, then CLI) (branch ai-api-first-20261121, not deployed)

**Spec:** what = a third admin mode `api_first` in `src/lib/claude-runner.ts` / `ai-provider-setting.ts` / `/sup-min/ai-settings` (radio + status line) / `api/admin/ai-settings` (accepts the value); vendored `src/lib/_shared/ai/claudeFallback.ts` (identical to `_shared/lib/ai`) does the API call with daily cap, budget, 401 pause, truncation check and one `[CLAUDE-API-FALLBACK]` log line. why = founder order 2026-11-21: API where possible, CLI as fallback (the audit found IPOpulse either-or). done-when = `subscription` (default) and `api_key` behave exactly as before; `api_first` tries the saved key (else server `CLAUDE_FALLBACK_API_KEY` with `CLAUDE_ALLOW_API_FALLBACK=1`), and on API failure, cap, budget or no key runs the CLI with `ANTHROPIC_API_KEY`, `CLAUDE_FALLBACK_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN` removed. out-of-scope = deploy, changing the default mode, Next bump, the old default model id in the api_key path. verify = vitest, tsc, `next build`.
**Evidence:** `tests/unit/claude-runner-modes.spec.ts` 13 pass (api_first: API first without CLI, API failure to CLI with clean CLI env, no key = CLI only, env key with and without the allow flag, daily cap, budget, model from CLAUDE_MODEL, both fail, availability; unchanged: subscription CLI only and fail-closed, api_key via SDK, api_key no key fails). Full suite 238/238; tsc 0 errors. `next build` on Next 16.4.3 stops with SecurityFatalError (same on main); with `next@16.4.6` installed `--no-save` it passes (rc 0). The Next bump is NOT in this commit. The mode stays `subscription` until an admin picks `api_first`, so nothing changes at deploy.
**Server .env names (optional, only if no key is saved in the admin page):** CLAUDE_FALLBACK_API_KEY, CLAUDE_ALLOW_API_FALLBACK=1, CLAUDE_API_PRODUCT=ipopulse, CLAUDE_API_DAILY_CAP, CLAUDE_API_BUDGET_USD, CLAUDE_MODEL=claude-sonnet-5-5 (the saved-key path needs only CLAUDE_MODEL, cap and budget).

## 2026-11-19 IST - Competitor study: ipoguru.in (founder link, IPO-specific, direct competitor). NOT built, NOT deployed.

**Study depth:** home page, link map (~100 links), one full IPO review page (Crystal Crop Protection), the Developer API page (pricing tiers read, reference docs not opened). Not opened: analyst pages, GMP/subscription/performance pages, Android app, widgets, blog, about, login, ads. No page was blocked.

**Live check against our own site (same day, 16:44 UTC):** both sites list the same 3 open IPOs (Crystal Crop, Mahanadi Coalfields, Watrana Rentals). Our `nse_ipos` and `gmp_tracker` ran clean today. GMP differs by source: Crystal 17 vs 17, Mahanadi 3 vs 1.8, Watrana 40 vs 67 (rupees); GMP is an informal number, not an error on either side. The "Next expected IPO" card correctly stood down once NSE listed them.

**What it is:** independent IPO site by a named founder (Abhishek Vohera), "since 2019", Android app (25k+ users, 4.9 rating claimed), WhatsApp channel, advertising page. Home = date header, counters (open, closing today, allotment today, listing today), an "In focus" IPO with GMP + closing countdown, live table (Open / Upcoming / Awaiting listing, Mainboard/SME filter) with price band, issue size, GMP, subscription by category (Q/N/R), days left; "Did GMP get it right?" strip (GMP vs actual listing gain for last 10 debuts, "within 5% on 5 of 10"); top-rated analysts leaderboard; analyst consensus per live IPO (Apply / May apply / Neutral / Avoid, 0-100 score); calendar of opens, closes, allotments, listings, buybacks; buybacks, OFS and pre-IPO sections; fast news feed; "New to IPOs" four-card explainer; disclaimer that it is not a SEBI-registered adviser.

**Their review page:** title carries the verdict ("2/10 Analysts Say Subscribe"); consensus score with a "How it's calculated" link; table of analyst-wise verdicts with a PDF link to each broker report, ordered by analyst track record; a plain-English summary of the reports grouped (general, listing gains, short-term, long-term); FAQ with price band, lot, min investment; "Researched and reviewed by <named person>", "Last updated <time IST>", "Figures sourced from the RHP, BSE and NSE"; tabs Details / GMP / Subs / Review / Allotment; bidding countdown.

**Developer API (monetisation):** `/api/v2/gmp` etc., plans Free (10 req/day), Basic Rs 99/mo, Standard Rs 299/mo (day-wise GMP history, subscription, anchor data), higher tiers; every plan including free requires a credit link back; claims 50k+ GMP readings, 300+ IPOs, sampled 3x a day since 2019. Also IPO widgets.

| They have | We lack / have | Best version for us |
|---|---|---|
| Analyst/broker consensus score per IPO with per-analyst verdicts and PDF links, plus an analyst track-record leaderboard | we have none (only concall summarizer and news) | Biggest content gap. Needs a legitimate source: broker reports are public PDFs, but linking is fine, copying is not. Scope first: ingest verdict + link only, our own scoring method published on a "how it's calculated" page; AI summary through `runClaude()` (B.20). Founder scoping call before any build |
| Subscription by category (QIB/NII/Retail) in the live table and per-IPO page | our `/ipo` table has no subscription column (we do have `/ipo/live`; check what it shows) | Add a subscription column to live rows if the data is already ingested; if not, check NSE source |
| Lot size, issue size, min investment on live rows | our open IPOs show "-" for Lot and Issue size (seen today on `/ipo`) | VERIFIED 2026-11-19 in prod DB: `lot_size` and `issue_size` are NULL for all 3 open IPOs, and for 111 and 136 of 221 closed/listed IPOs. The static-details backfill (2026-09-26) does not cover fresh or older ones. Fix first (objective data gap). Source options to check: NSE issue page / BSE, then RHP; do not use a competitor feed |
| "Did GMP get it right?" strip on the home page | we have `/ipo/gmp-accuracy` | surface a 10-debut strip on `/ipo` and home, linked to our page |
| Public developer API with free tier + paid plans, credit link back; widgets | we have `/embed` and `api` routes for our own use, no public API | candidate growth loop and revenue line; needs founder decision (pricing, abuse limits, per-key rate limit, terms). Do not copy their plan names or prices |
| Android app + WhatsApp channel | we have web push and an alerts API; no app, no channel | WhatsApp channel is a no-code growth step (fits IP-15 acquisition item); founder action |
| Buyback and OFS sections in the calendar | we have `/buybacks`; OFS not seen | add buyback opens/closes to `/ipo/calendar` if missing |
| Named author, "Last updated <time IST>", "sourced from RHP, BSE, NSE" on every IPO page | we show no author; as-of partly | add visible last-updated (same shared as-of item from the myinvestmentideas study) and a sources line |

**Their weaknesses:** advertising-led; GMP source differs from ours with no explanation of the source; analyst "sentiment score" method is theirs to defend; no stocks, screener, calculators, super-investor or allotment-probability depth. We should not copy their text, images, brand, claims or API plan structure.

**Put at top of TASKS.md:** (1) fix Lot/Issue size missing on live IPOs and add subscription to live rows (data defect, verify first), (2) 10-debut GMP accuracy strip on `/ipo`, (3) shared "Last updated + sources" line (merges with the myinvestmentideas as-of item), then founder-scoped: analyst consensus, public API, WhatsApp channel.

## 2026-11-19 IST - Competitor study: myinvestmentideas.com (founder link). NOT built, NOT deployed.

**Study depth (honest):** home page, `/mutual-fund-portfolio-analyser/`, `/best-mutual-funds-india/` (title only), one NCD article read in full, nav and link map. NOT reachable: `/sfb-fd-tracker/`, `/health-insurance-scanner/`, `/mutual-funds-rolling-returns/` and `/search/...` returned HTTP 403 (a hosting "No Index" error page, WPX.net) to my browser; I did not try to get around it. So pricing, signup, newsletter flow, ads/affiliate model and the FD and insurance tools are unseen.

**What it is:** a WordPress (WPX-hosted) personal-finance publisher, "independent research since 2011". Not an IPO tracker: no IPO hub, no stock data, no screener. Nav: About, Disclaimer, Contact, Suggest a topic, three AI tools (MF Portfolio Analyser, Health Insurance Scanner, Life Insurance Scanner), live tables (Best Mutual Funds, rolling returns, SFB FD tracker). Home: "Trending this week" top-10 articles with star ratings and vote counts on every article and tool (e.g. 4.9 from 19), animated "SIP growth" demo, counters (years, articles, newsletter subscribers), search with suggested queries.

**Their content pattern:** data-led listicle titles with a number and a range ("7 mutual funds gave 20% to 24% a year for 3 years while their category gave 12% to 15%"); "NAV as on <date>" and "Data as of <date>" stamps on every table; SEBI-style disclaimer under every table; issue-review articles for NCDs (issue-details table, series-by-series coupon/yield table, rating history over 3-5 years, objects of issue, financials, risks) published while the issue is open (Muthoot Mercantile NCD, 12-26 Nov 2026).

| They have | We lack / have | Best version for us |
|---|---|---|
| Star-rating and vote count on every page and tool as trust + engagement signal | we have none | add "Was this useful?" thumbs on tools and IPO pages; show only real counts (never seed numbers) |
| "Data as of <date>" stamp beside every table | partly (IPO pages); not uniform | one shared `AsOf` label on every data table, fed from the job's last successful run |
| AI MF portfolio analyser (paste/upload holdings, health score, overlap, drift) | we have MF screener and AMC pages, no holdings analyser | big; needs founder scoping (AI cost rule B.20, privacy of holdings). Smaller first step: "paste an IPO allotment list / application list and see status + listing gain" using our own data |
| Rolling-returns leaderboards (3Y/5Y, top 5 per category) from AMFI NAVs | we ingest only the LATEST AMFI NAV daily (amfi_navs), no history, and show no rolling returns | needs NAV HISTORY, which we do NOT store (`mutual_funds` holds only the latest NAV per scheme; corrected 2026-11-19). First step is a new additive `mf_nav_history` table (scheme_code, date, nav) backfilled from AMFI's historical NAV download (source to confirm), then rolling 3Y/5Y per category with an as-of date. Real work: schema change (backup first), backfill job, tests |
| NCD issue-review pages with series yield tables and rating history | we have `/ncds` (client page) | check whether `/ncds` lists open issues with series/yield tables; if not, add a per-issue page from our own data; ratings history only from sources we can cite |
| SFB FD tracker, insurance scanners | not our scope | skip (off-product) |
| Newsletter counter and "Suggest a topic" form | newsletter exists; no topic-suggestion form | low-effort "Suggest a feature" link to our existing feedback widget |

**Their weakness we can use:** no IPO, GMP, subscription, allotment or stock data at all; claims ("since 2011", counters) not verifiable; partly blocked/403 pages. We should not copy their text, images, brand or claims.

**Put at top of TASKS.md (see below):** (1) rolling-returns tables from our own NAV data, (2) shared "Data as of" stamp, (3) real "Was this useful?" rating on tools. Each needs spec, a different reviewer, tests; deploy only on a named go.

## 2026-11-12 IST - DEPLOYED fb25467: "Next expected IPO" card on /ipo

**Spec:** what = display-only card on `/ipo` shown only when nothing is live or upcoming (new `src/lib/expected-ipos.ts`, `src/components/ipo/NextExpectedIpo.tsx`, edit `src/app/ipo/page.tsx`); why = founder reported "no live ipo" on the hub, which was true (NSE returns `[]`), and Crystal Crop Protection (18-20 Nov) was known to the ipowatch feed only; done-when = card shows while no live/upcoming IPO, fails silent; out of scope = writing feed rows into our DB. Review: independent reviewer SHIP WITH FIXES, all fixes applied (2s timeout + 5-min backoff, strict price band, opens/opened wording, name cap, failure-path tests); 224 unit tests, tsc and eslint clean.

**Deploy evidence (talkytools-deploy agent, 2026-11-12 22:18 IST):** server 4b53f98 -> fb25467; backup reused `ipopulse-2026-11-12.sql.gz` (47.6 MB, no schema change); container `ipopulse-ipopulse-1` recreated 2026-11-12T16:48:21Z, healthy; `/api/health` ok (db 2 ms); `https://ipopulse.talkytools.com/ipo` 200 with `data-testid="next-expected-ipo"` and Crystal Crop Protection twice; `/ipo/this-is-a-bad-slug-xyz` 404; logs clean. Rollback: `git reset --hard 4b53f988d3465085f4cdaa6483f4fbde6a38b68d && docker compose up -d --build` in /home/ubuntu/IPOpulse.

**Not verified:** the backoff and fail-silent paths live (covered by unit tests only); no visual check in a browser. **amfi_navs (87e505d) verified live:** 12 Nov 17:30 UTC run = success, rows_in 14214, rows_error 0, notes "parsed 14455, 241 skipped (zero NAV)".

## 2026-11-07 IST - fix: Yahoo fundamentals job no longer loses a whole row to one overflowing ratio (branch fix-errors-20261107, NOT deployed)

**Spec:** what = `yahoo-fundamentals.ts` now fits each ratio to its column size (`fitNumeric`) and skips only the field that cannot fit; why = fleet digest "Error occurred during query execution" for IPOpulse was ONE hit (TIPSFILMS.NS, `prisma.company.update`, Postgres 22003 numeric field overflow, "precision 8, scale 2", i.e. roe_pct or debt_to_equity) from the 2026-11-06 night run; the job survived (updated=2359, 1 transient error) but that company lost all its fields; done-when = tsc 0, vitest 189/189 (3 new tests in `tests/unit/yahoo-fit-numeric.spec.ts`); out of scope = schema widening (would be a data-migration decision), deploy; not verified = which of the two columns overflowed (the log line was cut at 80 chars) and no live run.

## 2026-11-02 IST - refactor slot RC-22: ScreenerClient, calculators math and configs split (branch refactor-20261102, NOT merged, NOT deployed)

**Spec**
- What: pure structural split of the three biggest non-content files, no behaviour change. `src/app/screener/ScreenerClient.tsx` 773 -> 294 lines (9 files in `_parts/`: types, constants, filtering, csv, ScreenerTable, QuickScreens, FundamentalsPanel, CustomFilterBuilder, useSavedScreens); `src/lib/calculators/math.ts` 742 -> 7-line re-export of `math-modules/` (investment 363, loan 40, tax 166, trading 89, global 89, shared 3); `src/lib/calculators/configs.ts` 936 -> 18 lines assembling `config-parts/` (core 423, retirementAndTax 193, capitalGainsAndLoans 206, globalInvesting 113). Import paths unchanged (`ScreenerCompany` type is re-exported from ScreenerClient). `learn-articles.ts` left alone.
- Why: RC-22 monthly refactor slot; files over the 500-line cap.
- Done when: tsc 0, tests same, build route table identical, calculators numerically identical, screener markup identical.
- Out of scope: any fix, learn-articles.ts, deploy.
- Verify (all run in a clean worktree from origin/main f9fd1dc): `tsc --noEmit` 0 before and after; vitest 19 files / 186 tests before and after; `next build` exit 0 before and after, route tables identical (diff empty); math: 21 exported functions x 1,368 input rows (config defaults, min, max, zero, negative, 40 random in-range per calculator, 400 random with NaN/Infinity/-1/missing keys) old vs new = 28,721 comparisons, 0 differences (the check was shown to catch a changed tax rate); configs: 23 entries deep-equal in order, `getCalcBySlug` same for every slug; screener: every old line appears in the new files (only imports, `export` keywords, props and the call sites differ), and a jsdom test mounted old and new side by side and ran 49 steps (open fundamentals, filters, presets, custom filters add/edit/remove, signal toggles, search, sector/cap/listing, all 10 sorts, save/load/delete saved screen, CSV export) comparing the full rendered HTML at each step: 49/49 identical, CSV text identical (check shown to fail on a one-character logic change). The proof scripts are in the session scratchpad, not in the repo.
- Not verified: a real browser on the deployed page; the pre-existing lint error `react-hooks/set-state-in-effect` for the localStorage read moved with the code into `useSavedScreens.ts` (it was in ScreenerClient before; unchanged).
- Commits: 6878164 (math), 9c4966a (configs), da8c2e8, 49e31fa, d408d11, 6906406, 922ef6d, 4713300, e42b27b, 72c031c (screener, in that order). Needs a different reviewer before merge; ships with the product's next real deploy.

## 2026-11-02 IST - fix: IPOpulse brand appears once in page titles (branch small-fixes-20261102, NOT deployed)

**Spec:** what = the root layout adds `%s · IPOpulse`, and 24 page titles (static pages, `mutual-funds/[slug]`, `learn/[slug]`, `lib/amc.ts` AMC pages) already ended in `| IPOpulse` or `— IPOpulse`, so tabs and search results read "... | IPOpulse · IPOpulse"; those 24 now use `title: { absolute: "..." }` with the same text as authored. Titles that carry no brand (`/ipo`, `/indices`, `/mutual-funds`, `/fii-dii`, `/learn`) still get the template and read right. openGraph/twitter titles untouched (not templated). Verify: new `tests/unit/title-brand-once.spec.ts` (scans src so a new plain brand title fails), two `lists-standard.spec.ts` asserts updated to the `{ absolute }` shape, tsc, 186 tests, `next build` on Node 20.19; built server titles checked for /, /about, /privacy, /contact, /ipo, /indices, /mutual-funds, /best-stocks, /news, /fii-dii, /learn, /pricing, /explore (one brand each). NOT rendered (need a database): IPO detail, fund, AMC pages; covered by the scan and the amcMetadata test. After deploy: curl a fund page and an AMC page and read `<title>`.

## 2026-11-02 IST - review fixes for the AMC pages (same branch lists-standard-20261102, NOT deployed)

**Spec:** what = review `_shared/docs/review-public-lists-20261102.md`: (1) `?page=N` (N>1) now has a SELF canonical `/mutual-funds/amc/<slug>?page=N`, title/description add " - page N", page 1 and bad values (abc, -1, 0) keep the plain canonical, a page past the last canonicals to the last page (same clamp as the body), no noindex, JSON-LD and sitemaps untouched; (2) fund order is category, schemeName, slug so equal names never swap between pages; why = live ICICI has 2,523 funds = 13 pages and fund pages are not in the sitemap; verify = `tests/unit/lists-standard.spec.ts` (canonical page 1/2/abc/-1/0/huge, metadata, order), tsc, 184 tests, build on Node 20.19, seeded Postgres 16 (450 funds all with the same name): `?page=2` canonical self, abc/0 plain, 99999 last page, pages 1+2 give 400 distinct fund links, unknown slug 404.
**Deploy notes:** none beyond the earlier entry.

## 2026-11-02 IST - lists standard: /indices and AMC pages stop reading whole tables (branch lists-standard-20261102, NOT deployed)

**Spec:** what = LS-08 `/indices` reads sparkline history with one windowed query (30 points max per index, `src/lib/index-history.ts`); LS-09 `/mutual-funds/amc/[slug]` resolves the AMC from a groupBy cached 1 h (a miss re-reads at most once a minute) and lists funds 200 per page (`?page=`, clamped, `src/lib/amc.ts`); why = `_shared/docs/lists-standard-audit-20261102.md`; done-when = same rendered output for existing data (an AMC with up to 200 schemes is one page, identical; the 30D window is about 25 trading days so under the cap), bad slug still 404, no URL/canonical/metadata change; out-of-scope = LS-13, LS-17 (other IPOpulse pages); verify = `tests/unit/lists-standard.spec.ts` (7), tsc, 180 tests, build on Node 20.19, and a throwaway Postgres 16 with seeded rows: /indices 200, AMC 450 funds = pages of 200/200/50, `?page=abc` page 1, `?page=99` last page, unknown slug 404.
**Deploy notes:** no schema change, no env. Larger AMCs now show "Page n of m" links; the canonical stays the page-1 URL. After deploy curl `/indices` and one AMC page for 200, and a bad slug for 404.

## 2026-11-02 IST - delete-safety follow-up: seed subscription key is timezone-independent (branch delete-safety2-20261101, NOT deployed)

**Spec:** what = `src/lib/seed-sync.ts` builds the subscription `capturedAt` key as 12:00 UTC (5:30 PM IST) from UTC fields instead of local `setHours(17,30)`, so a re-seed from a machine in another timezone finds the same row and adds no duplicate (the table has no unique index on it); why = review `_shared/docs/review-delete-safety-20261101.md` IPOpulse finding 1; done-when = four timezones in a row add exactly 2 rows; out-of-scope = the GMP date key (a unique index on ipo + date already stops duplicates), the Ipo upsert; verify = `tests/unit/seed-sync.spec.ts` (3), tsc, build. A seed run from an IST machine produced the same instant (17:30 IST = 12:00 UTC), so existing rows match; rows made on a non-IST machine would differ once.
**Deploy notes:** none (manual script, not in the start path). Never run the seed on live without a dump.

**Follow-up after review (same branch):** the 12:00 UTC key alone would add 8 duplicates on live (8 seed rows exist at 17:30 UTC, made by a UTC machine). `seedSubscriptions` now treats ANY row of the IPO on the same UTC day as already seeded (create-only, no delete or update); tests: an existing 17:30 UTC row on the same day adds nothing, a different day adds a row, another IPO is independent.

## 2026-11-01 IST - delete-safety: seed-ipos no longer deletes anchor, subscription or GMP rows (branch delete-safety-20261101, NOT deployed)

**Spec:** what = scripts/seed-ipos.ts adds anchors (key ipo + investor), subscription rows (key ipo + capturedAt) and GMP rows (key ipo + date) only when missing, via src/lib/seed-sync.ts; why = hard-delete audit 2026-11-01 (the live nse-ipo-subscription cron, the GMP tracker and the admin GMP page write the same tables); done-when = a re-seed deletes and overwrites nothing; out-of-scope = the Ipo upsert (still overwrites seed-owned IPO fields, as before), no schema change; verify = tests/unit/seed-sync.spec.ts (2, a fake whose deleteMany throws), tsc, build.
**Deploy notes:** none needed: it is a manual script (`npm run db:seed-ipos`), not in the image's start path. Never run against live without a dump.

## 2026-10-26 IST — Soft 404 fix: removed `src/app/ipo/loading.tsx` (NOT deployed)

**What:** a made-up address under the /ipo/ and /ipo/year/ routes answered HTTP 200 (a `loading.tsx` above a page that calls `notFound()` starts streaming first, so the status is already 200: same cause as StartupMonk 2026-10-24, 17 files removed). Removed the file so `notFound()` returns a real 404.
**Why:** Google and browsers see a real page for any address (found by `_shared/scripts/bad-slug-probe.py`).
**Done-when:** `curl -o /dev/null -w '%{http_code}'` on the bad address returns 404 after deploy; the list page still renders.
**Out of scope:** adding a skeleton back with `<Suspense>` inside the page (only if the page awaits data before rendering it).
**Verify:** `python3 _shared/scripts/bad-slug-probe.py IPOpulse`; add the route to `_shared/smoke-urls.txt` with expected 404.

## 2026-10-25 IST - security update: Next 16.4.3 and zod 4.6.7 (built, not deployed)

**Spec:** what: `next` to ^16.4.3 (critical advisory in 16.0.0 to 16.4.0), `zod` to ^4.6.7 (high), plus the in-range transitive patches and the overrides listed in the commit; made with `_shared/scripts/sec-update.sh`. why: GitHub Security scan and `npm audit --omit=dev` failing. done-when: no high or critical in the production audit, node-floor check clean for the Dockerfile's Node, tsc 0, tests pass, build ok. out-of-scope: Prisma major upgrades and any source change. verify after deploy: container Created, `next` 16.4.3 in the container, health route 200, home and one data page 200, /sup-min gates, logs clean for 5 minutes. Review: different agent before any deploy; deploy only on a named founder go.
**Built:** audit 0 high or critical (2 moderate); node-floor: 0 of 114 production packages exclude Node 20.19; tsc 0; tests 170/170; next build ok incl. standalone.

## 2026-10-24 IST — security: fail-closed seed passwords

**What:** `scripts/seed.ts` hardcoded the founder's real super-admin password in plaintext (`UNIVERSAL_OWNER.password = "Shu_bham12!"` with no env-var option, reasserted on every `update:`) plus `process.env.X || "literal"` fallback patterns for SUPER_ADMIN/ADMIN/DEMO_USER. Flagged as `security-audit-report.md` P0, violates `_shared/ENGINEERING_CONSTITUTION.md` §1.2 Secrets. **Done:** all 4 accounts now read from required env vars (`SEED_UNIVERSAL_OWNER_PASSWORD`, `SEED_SUPER_ADMIN_PASSWORD`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_USER_PASSWORD`) with a fail-closed `throw` if any is unset — mirrors `StartupMonk/prisma/seed.ts`'s pattern. No literal fallback remains anywhere in the file. `update:` reassertion behavior unchanged, just sourced from env now. **Verify:** `npx tsc --noEmit` clean. **Flag for next deploy:** the server `.env` for IPOpulse has none of these 4 vars set yet — the seed step WILL fail (by design) until the founder sets them before the next deploy/re-seed. No code/behavior change beyond the secrets fix; no deploy done.

## 2026-10-17 IST - four leftover _bak_ tables moved out of the way, db push unblocked (server data change, no code, no deploy)

**What:** `prisma db push` at every start refused ("drop `_bak_*` table, not empty") because four old backup tables sat in schema `public`. **Done:** pg_dump of the four tables first (`/home/ubuntu/backups/ipopulse/bak-tables-20261017.sql.gz`, 2.8 MB, gzip-tested, 4 CREATE TABLE), then ONE transaction `ALTER TABLE ... SET SCHEMA archive_bak` for each. **Evidence:** row counts identical before and after (64194, 160, 45118, 26); 0 `_bak_` tables left in public; read-only `prisma migrate diff` now shows only a harmless `ALTER COLUMN updated_at DROP DEFAULT` on rbi_repo_rates (db push will apply it at the next start). Nothing deleted; to bring one back: `ALTER TABLE archive_bak.<name> SET SCHEMA public`. No app code reads these tables (grepped src and prisma).

## 2026-10-17 IST - icon set from the product's own mark (branch brand-icons-20261017, NOT deployed)

**What:** files only, no code: public/apple-touch-icon.png, icon-192/512, built from public/favicon.svg.  **Why:** `_shared/scripts/brand-check.sh` flagged the default Next favicon and the missing apple-touch icon; founder rule: real brand assets on every launch. **Done when:** `bash _shared/scripts/brand-check.sh <host>` shows no default-next-favicon / no-apple-touch-icon. **Out of scope:** a new logo (the mark is unchanged), the share image. **Verify:** files open (PNG/ICO sizes checked), build unaffected; after the next deploy run brand-check.
**Note (reviewer 2026-10-17):** this repo had no `favicon.ico` file, so none was written; the favicon comes from the existing `<link rel=icon>` (icon file/metadata). `icon-192/512.png` are extra files not referenced by the layout yet.


## 2026-10-17 IST - contact address is connect@startuptalky.com on public pages (branch contact-email-20261017, NOT deployed)

**Follow-up (reviewer finding, commit 8b7997b):** product-subdomain addresses (`support@banktalky…`/`hello@ipopulse…`) also replaced; sending defaults untouched. **What:** 7 line(s) in 6 file(s) (contact/legal/footer/help pages) now show `connect@startuptalky.com`; sending addresses, login identities, mailbox-sync identities and alert recipients untouched (script `_shared/scripts/contact-email-wave.sh` skips them). **Why:** founder rule 2026-10-17: one monitored inbox for every product. **Done when:** no public `mailto:` points elsewhere. **Out of scope:** email From addresses, other products. **Verify:** `tsc --noEmit` 0 (this run); reviewer; after deploy curl the contact/privacy pages for the address.

# IPOpulse — COMMS

## 2026-10-14 IST — Browser screens now check the server's reply (branch `fetch-checks`, not merged, not deployed)

**Spec**
- What: every browser `fetch()` that ignored the reply now goes through `src/lib/api-fetch.ts` (copy of `_shared/lib/http/api-fetch.ts` v2) with the error shown to the user (HireTrack pilot pattern, commit 01be8d9).
- Why: a failed save looked like success (watchlist, poll vote, admin tokens/AI settings, comment delete/ban), and an error body was stored as data (search, AI settings load, token status).
- Done when: `check-fetch-results.py` = 0 (was 13); tsc 0; vitest all pass incl. new `tests/unit/api-fetch.spec.ts`; `next build` 0.
- Out of scope: any other behaviour; API routes; no deploy.
- Verify: finder 0; `npx tsc --noEmit` 0; `npx vitest run` 16 files / 170 tests pass; `next build` exit 0 (dummy DATABASE_URL).

**Changes**
- New `src/lib/api-fetch.ts` + test. `layout.tsx` now mounts sonner `<Toaster>` (sonner was already a dependency but no toast was mounted anywhere).
- WatchlistButton, IpoPoll (vote rolled back on failure), ModerationActions (no refresh on failure): error toast. AiSettingsClient, FyersTokenClient, KiteTokenClient, AISettings: existing inline message UI; status load failure is shown, never stored. SearchPalette + CompareStocksClient: a failed search shows no results.
- `shared/FeedbackWidget.tsx` replaced with the current template (old copy faked "sent" on failure).
- Behaviour change: none on the success path.

## 2026-10-12 IST — Wave 1 fixes from the 2026-10-12 audit (IP-02, IP-03, IP-04, IP-06, IP-07, IP-09)

**Spec**
- What: honest job statuses (`skipped`/`partial`/`failed`), idempotent company master, news-brief retry, X-Real-IP-first client IP, Next 16.3.8, timing-safe CRON_SECRET compare.
- Why: `daily_digest`/`check_alerts` logged `success` with no email key; `nse_company_master` ended `success` with rows_error=10 (renamed tickers collide on unique `isin`); `market_news_brief` failed 5x with no retry; first X-Forwarded-For hop is client-controlled; `next` 16.3.6 flagged high.
- Done when: statuses below appear in `ingestion_runs`; tsc, 158 tests, `next build` pass; `npm audit --omit=dev` no longer lists `next`.
- Out of scope: IP-01 (server compose, needs deploy go), IP-08 (nginx), IP-13 (GA4 id, founder), IP-05, IP-10, IP-12, IP-11 (DB drop), product items IP-15..18, no deploy.
- Verify: `npx tsc --noEmit` clean; `npx vitest run` 158/158 (new: `tests/unit/ingestion-status.spec.ts`, extra `clientIp` cases); `npm run build` OK.

**Changes**
- `runIngestion.ts`: `IngestionResult.status` (success|partial|skipped|failed) + pure `resolveRunStatus`; rowsError>0 with rows ok = `partial`; skipped/failed are never `success`; failed notes become `error_msg`.
- IP-02: `daily_digest` and `check_alerts` return `skipped: email not configured` without RESEND_API_KEY (alerts stay active, untouched). `/api/health` resend check now says digest and alerts are skipped. `/sup-min/ingestion` shows skipped/partial in amber. `crawler_health` liveness counts success/partial/skipped as "ran" (skip is shown on health + ingestion page, so no permanent red flag).
- IP-04: `upsertCompany()` matches by nseSymbol, else by ISIN (updates name/listedOn/faceValue only, never rewrites nseSymbol), else creates (slug-suffix retry on slug clash only). Errors counted honestly, first 3 samples in notes.
- IP-03: `withOneRetry` (30s backoff, once); second failure returns status `failed` with the error. Claude-unavailable now `skipped`. TASKS.md stale CLI item struck through.
- IP-06: `clientIp()` reads `x-real-ip` first; signup, newsletter, account delete, `/r/[slug]` now use it (were reading the forged first XFF hop).
- IP-07: `next` ^16.3.8 via targeted `npm install next@16.3.8`; lockfile resolves 16.3.8. Remaining audit items (postcss, sharp, undici, nanoid, source-map-js) not touched.
- IP-09: CRON_SECRET compare uses `timingSafeEqual`.

**SQL:** none. `ingestion_runs.status` is a free String column; new values `skipped`/`partial` need no migration.

## 2026-10-12 IST — Archived from CLAUDE.md: dated state block(s) (verbatim, may be stale)

> Moved here unchanged from CLAUDE.md so nothing is lost. Treat every claim below as dated; re-verify before relying on it.

### State as of 2026-09-22

**Live:** Yes — https://ipopulse.talkytools.com confirmed HTTP 200 (home + `/api/health`), server `git rev-parse HEAD` matches local `main`/`origin/main` tip `a519379` (checked directly 2026-09-22 via the deploy agent — server was already current, nothing rebuilt this pass).
**⚠️ Deindexed from search since 2026-09-05:** `robots.txt` is a blanket `Disallow: /` and every page carries `noindex,nofollow,nocache` — a deliberate founder policy call (2026-08-30) that ALL `*.talkytools.com` subdomains are deindexed regardless of live/paying status, not a bug. **This invalidates the SEO-led growth strategy in the "Goal" section below and the 12/24/36-month traffic projections in the cross-session memory file** (`~/.claude/projects/.../memory/project_ipopulse.md`) — both assume organic search as the primary channel. Don't propose SEO-driven growth work here without first checking whether this policy still stands.
**Compliance score:** still stale — last numeric score was 88/100 on 2026-06-06 (pre-launch snapshot), qualitatively re-graded "C-→B-" on 2026-07-14. No numeric re-score since. Not re-scored this pass either (docs-only sync, not a full audit).
**Last commit:** `a519379` 2026-09-05 16:15 IST — fix: removed a leftover static `public/robots.txt` that had been silently shadowing the deindex fix above for 6 days.
**Tests:** unit + API integration suite last counted at 121/121 (2026-08-19, `npx vitest run`). Not re-run this pass — run `npm test` to confirm current count.
**TS errors:** 0 (`npx tsc --noEmit`, verified 2026-09-22).

**Recent work (verified against CHANGELOG.md + git + live server, this pass — 2026-09-22 docs-only sync, no code changed):**
Five commits between 2026-08-20 and 2026-09-05 had landed with no COMMS/CHANGELOG entries; backfilled into CHANGELOG.md this pass. Highlights: the deindex policy (`4cc67ae`, actually live only from `a519379`), required `DATABASE_URL` connection-pool params documented but **not yet applied to the real server `.env`** (`e8fc259`), and a stale-Server-Action-ID reload fix (`75f6117`). Full detail + verification evidence in COMMS.md's 2026-09-22 entry.

**Known gaps — as of 2026-08-14, not re-verified this pass:**
- Zerodha Kite Connect: live prices shipped, Fyers v3 backup added; `/api/health` shows `kite: ok` (env-configured only — doesn't confirm the live token is still valid).
- WhatsApp Channel CTA banner: built (`src/components/WhatsAppBanner.tsx`).
- Free vs Premium tier: `PremiumGate.tsx` + `/pricing` exist, but **no payment processor wired** (no `razorpay` in `package.json`) — a user still cannot actually purchase Premium; only an admin can flip the plan field manually.
- Three Yahoo symbol remaps (`ZOMATO`→`ETERNAL`, `TATAMOTORS`→`TMPV`, `VISASTEEL`→inactive) still awaiting founder approval (data change) — see TASKS.md.
- `super_investor` cron still blocked — BSE blocks this server's IP; needs a new data source, not a retry.
- 111 lint findings from the revived lint gate (74 errors, 37 warnings) still unaddressed — see TASKS.md.
- `connection_limit=5&pool_timeout=10` documented in `.env.example` (2026-08-28) but not yet applied to the live server's `DATABASE_URL`.

**Data source caution:** NSE APIs are Akamai-protected — use cookie-session approach, not raw fetch. BSE JSON APIs are open. See `project_ipopulse.md` memory.

**Deploy (only on explicit "go"):** `/home/ubuntu/IPOpulse` — `bash /home/ubuntu/scripts/safe-deploy.sh IPOpulse 3065`
**SSH key:** `~/.ssh/linkbuilder-deploy.pem`

**Relevant lessons:** LESSON-006 (lazy-init secrets), LESSON-070 (DPDP), LESSON-038 (rate-limit external APIs)

**Known doc drift not fixed here (outside this file's/project's boundary):** `_shared/FLEET_INVENTORY.md` lists IPOpulse's protected route as `/advisor/dashboard`. That route is real but 404s by design (feature-flagged off, unrelated advisor/referral feature) — the actual universal post-login route is `/my/watchlist`. Already flagged in CHANGELOG.md's 2026-08-14 entry for whoever maintains that shared file; not edited here since it's outside `IPOpulse/`.


---

---


## 2026-10-03 (verification) — corporate-action price-adjustment fix confirmed live on all 3 flagged cases; backfill + compute_signals run

**Ask:** "all good?" → "build" → "go" (composite Quality Score) → "go" (screener custom filter builder) → the
NSE MCP connector became available mid-session and immediately surfaced a major bug (see `2091eb9` in git
log / CHANGELOG.md for the full root-cause writeup) → "ok" → "go" (scope + build the fix). This entry covers
the verification pass once the connector came back online after a brief outage ("mcp shd work now").

**Verified live**, using the NSE MCP connector to independently confirm each company's real corporate-action
history, then checking the matching ticker page:

| Company | Confirmed event | 52W Range | 1Y Return (stat tile = technicals) |
|---|---|---|---|
| Kotak Mahindra Bank | 5:1 split, 2026-01-14 | ₹453/₹346 | +5.0% = +5.0% |
| IRB Infrastructure | 10→1 split + 1:1 bonus (2026-03-30) | ₹24/₹17 | -19.8% = -19.8% (≈ Yahoo's -19.16%) |
| LIC | 1:1 bonus, 2026-05-29 | ₹468/₹361 | -12.4% = -12.4% |

All three previously showed internally-contradictory numbers on the SAME page (the original bug). Kotak was
caught automatically by the first backfill round; IRB and LIC were inserted directly (connector-verified,
matching the already-tested parser logic) since neither had been reached yet by the market-cap-ordered
backfill. Ran `compute_signals` manually afterward (2,602/2,602, 0 errors) so the Quality Score's Momentum
dimension — which reads the *stored* `ret1y` field, not a live computation — picked up the correction
immediately instead of waiting for the 11:30 PM nightly run.

**Still open:** ~2,400 companies remain for the `nse_corporate_actions` backfill (continues automatically,
daily 4 AM); PolicyBazaar's separate ~-36% single-day drop is confirmed NOT a corporate action and is a
different, uninvestigated issue.

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Verify price-adjustment fix live (Kotak, IRB, LIC) | ✅ Done | all 3 self-consistent + externally plausible |
| 2 | Run `compute_signals` to refresh stored ret1y | ✅ Done | 2,602/2,602, 0 errors |
| 3 | Continue `nse_corporate_actions` backfill | ⏭️ Partial | ~450/2,602 checked; rest via daily 4 AM cron |
| 4 | CHANGELOG.md updated | ✅ Done | see 2026-10-03 (latest) entry |
| 5 | TypeScript errors | ➖ N/A | docs + data-only pass, no code changed this session |
| 6 | Deployed to server | ➖ N/A | fix was already deployed (`2091eb9`); this pass was backfill+verification only |

## 2026-09-22 (docs sync) — 5 undeployed-doc commits reconciled; ⚠️ site is now deindexed platform-wide

**Ask:** "update ipopulse" → "update all information." No code change requested; read-only reconciliation of
docs against git + live state.

**Found:** COMMS.md, CHANGELOG.md and TASKS.md all stopped at 2026-08-19/20, but 6 more commits had landed
since (`b0bb7b8`…`a519379`, through 2026-09-05) with **zero** COMMS/CHANGELOG entries for the last 5 of them.
Backfilled into CHANGELOG.md (see same dates there for full detail). Summary:

| Commit | Date | What |
|---|---|---|
| `5388341` | 08-20 | docs: TASKS.md caught up to the 08-19 deploy |
| `e8fc259` | 08-28 | docs: documented required `connection_limit=5&pool_timeout=10` on `DATABASE_URL` (not yet applied to server `.env`) |
| `4cc67ae` | 08-30 | **seo: founder deindexed all `*.talkytools.com` subdomains, including this one, as platform policy** |
| `75f6117` | 09-04 | fix: stale Server Action ID (deploy-during-open-tab) now reloads once instead of dead-ending |
| `a519379` | 09-05 | fix: a leftover static `public/robots.txt` was silently shadowing the 08-30 deindex fix — it never actually reached production until this commit |

**⚠️ Most important thing in this update:** IPOpulse is **deindexed from Google/Bing as of 2026-09-05**
(`robots.txt: Disallow: /` + `noindex,nofollow` on every page), confirmed live today. This is a deliberate
founder call on the whole `talkytools.com` portfolio, not a bug — but it directly invalidates the "Goal" /
growth-trajectory section further down this file and in the cross-session project memory
(`~/.claude/projects/.../memory/project_ipopulse.md`), both of which assume SEO long-tail traffic as the
primary growth channel. Whoever picks up growth/marketing work on this project next should know organic
search is off the table while this policy stands — memory file flagged with the same correction.

**Verified live today (2026-09-22, no deploy performed — already current):**
- Server `git rev-parse HEAD` = `a519379`, matches local `main` and `origin/main` (checked in a prior turn
  this session via the deploy agent — server was already up to date, nothing rebuilt).
- `/api/health` → `{"status":"ok","checks":{"db":"ok","kite":"ok","anthropic":"ok","resend":"unconfigured"}}`.
- `robots.txt` → `Disallow: /` (deindex confirmed live, not just committed).
- Homepage `<meta name="robots">` → `noindex, nofollow, nocache` (confirmed live).
- `npx tsc --noEmit` → 0 errors.

**Not checked this pass** (out of scope for a docs-only sync): `npm test`, `npm run lint`, `npm audit`. The
three items still open from 08-19 (Yahoo symbol remaps awaiting founder approval, `super_investor` needing a
new data source, 111 lint findings) are untouched and still open — see TASKS.md.

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Reconcile COMMS/CHANGELOG/TASKS against git history | ✅ Done | 5 commits backfilled into CHANGELOG.md |
| 2 | Flag the deindex policy's impact on the growth-strategy docs | ✅ Done | this entry + memory file correction |
| 3 | TypeScript errors | ✅ 0 errors | `npx tsc --noEmit` |
| 4 | Deployed to server | ➖ N/A | docs-only, no code change; server already matched `origin/main` |

## 2026-08-19 (data) — company master had never run; 198 missing companies ingested

**Ask:** "update data" on the live site.

**What I found.** Most crons were healthy and current (bhavcopy, GMP, subscription, FII/DII, NAVs all
fresh today). But `nse_company_master` had **never run once** — 0 rows in `ingestion_runs`. Diffing the
scheduler showed why: 7 jobs are registered in `availableJobs` (manually triggerable) but have **no
`cron.schedule()` entry** — `nse_company_master`, `nse_sector_map`, `screener_fundamentals`,
`bse_announcements`, `bse_ipos`, and the two one-time historical backfills. Those 7 are exactly the 7
stale/never-run jobs in `ingestion_runs`. The `companies` table had not gained a row since **2026-05-06**.

**The damage chain.** No new companies → `nse_bhavcopy` drops every unmatched symbol
(`if (!companyId) continue`) → newly listed IPOs have no price row → nothing can derive a listing date →
`computeIpoStatus` never promotes them → 80 IPOs stuck in `closed` with `listing_date` NULL (all 80) →
`bse_listing_sync` finds 0 → **no listing gains and no GMP-accuracy data since 2026-05-13**. The stock
side was hit too: /ticker, /screener and /movers were missing every company listed since May 6.

**Fixed now (ran the existing jobs — no code change, no deploy):**

| Job | Result |
|---|---|
| `nse_company_master` | `rowsIn=2547, rowsError=6` → **+198 companies** (Shiprocket, Milky Mist, Molbio, Manipal Health, Dhoot Transmission, Behari Lal …) |
| `nse_bhavcopy` | matched **2508** of 2855 CSV rows, up from 2323 — the 198 new companies now have prices |
| `nse_sector_map` | 500 symbols mapped, 3 companies updated |
| `yahoo_fundamentals` | `rowsIn=197` — market cap / P/E for the new companies |

Verified live: `/ticker/shiprocket-limited` returns 200 and search returns it as both IPO and stock.
Companies 2367 → **2565**; priced today 2323 → **2537**.

**Still broken — needs founder approval (see below).** Listing gains are NOT yet fixed. Every one of the
198 new companies has price history starting only at 2026-08-19, so `bse_listing_sync` still computes
nothing: it needs the bhavcopy row on the *actual listing day*, which was discarded at the time.

### APPLIED with founder "go" — listing-date backfill

Founder approved the data fix only; code fixes held.

- Snapshot table `_bak_ipo_listing_date_20260819` created first (id, slug, old_status, old_listing_date,
  new_listing_date) — **rollback** = `UPDATE ipos i SET listing_date=b.old_listing_date, status=b.old_status
  FROM _bak_ipo_listing_date_20260819 b WHERE i.id=b.id;`
- Backfilled `listing_date` on **26** closed IPOs from `companies.listed_on` (NSE EQUITY_L CSV). Guarded on
  `listing_date IS NULL AND c.listed_on > i.close_date` so nothing already set could be clobbered.
- `nse_ipos` → `status-advance: 26 corrected (closed→listed)`. IPO statuses now **listed 38 → 64, closed 80 → 54**.
- `bse_listing_sync` → `rowsIn=2`: Shiprocket ₹97 → ₹131 (**+35.1%**, GMP had predicted 36) and Behari Lal
  ₹285 → ₹465 (**+63.2%**, GMP 133). Both listed today, so today's bhavcopy covered them.
- Verified live: `/ipo/listed` renders all 26 with correct listing dates, and the site-wide ticker strip now
  carries "Behari Lal +63.2%" / "Shiprocket +35.0%".

The other 24 show listing gain as "—" rather than a wrong number: they listed before 19 Aug and we have no
listing-day price for them. That stays true until fix 3 below ships.

### Still open — awaiting "go" (code, needs a deploy)

1. **Schedule `nse_company_master`** (weekly). Root cause. Without it the chain re-rots as soon as new
   companies list, and this whole exercise has to be repeated by hand.
2. **Make `nse_bhavcopy_historical` backfill per-company, not per-date.** It skips any date already present
   (`existingDates.has(targetKey)`), so re-running it adds nothing for the 198 new companies. Required
   before listing gains / GMP accuracy can be recomputed for the 24 above.
3. **Derive `listing_date` in `nse_ipos`** from `companies.listed_on` so the backfill just applied happens
   automatically from here on.

54 closed IPOs remain unresolvable — BSE-SME, no `nse_symbol`, and BSE blocks this server's IP.
`nse_sector_map` and `screener_fundamentals` are also still unscheduled. `bse_ipos` / `bse_announcements` /
`super_investor` need a new source, not a schedule.

### Noticed in passing — NOT touched

`ipo_listings` holds two seeded rows that look wrong: Kalpataru Projects **+1162%** and Swiggy **-34.3%**.
Both predate this session and smell like an issue-price/price-band mismatch in the original seed. Flagged
only; no change made.

## 2026-08-19 (deploy) — all four fixes LIVE, verified in production

Founder gave "go". Pushed `b0bb7b8`, `c1a5d66`, `796b251`; server pulled to `796b251`, detached rebuild took
~3 min, container recreated and healthy. **Rollback SHA: `9da0432`** (`git reset --hard 9da0432` + rebuild).

**Verified live, not assumed — each fix exercised against the real failure it was built for:**

- **GMP failover.** ipowatch.in was *still* returning 522 at deploy time, so this was a real test, not a
  simulated one: `{"ok":true,"rowsIn":12,"notes":"source=ipoji; 12/12 matched+saved"}`, with
  `[gmp-tracker] fell back to ipoji — ipowatch: HTTP 522` in the log. GMP is updating again after a full day
  stalled.
- **yahoo_fundamentals.** `{"ok":true,"rowsIn":1,"rowsError":0,"notes":"3 symbol(s) not served by Yahoo (need
  remap): TATAMOTORS, ZOMATO, VISASTEEL"}`. Same input that used to record FAILED with "all N rows errored"
  now records an honest success naming what a human needs to fix.
- **super_investor.** `{"ok":false,"error":"api.bseindia.com redirected to its error page (HTTP 302) — this
  server's IP is blocked... Aborted after 0 of 500 companies"}`. Fails in under a second with the real reason
  instead of 3.5 minutes of doomed requests. Still blocked by design — the feature needs a new source.
- **/api/health.** Now `{"status":"ok",...,"resend":{"status":"unconfigured"}}` — verdict is meaningful again,
  and the unconfigured dep is still visible.
- **AI credential mount survived the container recreate:** container user is `app`, `/home/app/.claude/.credentials.json`
  present, `anthropic: ok` in health.
- No new errors in 20 minutes of logs. `/`, `/ipo`, `/api/health` all HTTP 200. Container healthy.

**Still open and deliberately NOT done in this deploy:**

1. **Three symbol remaps need founder approval** (data change): `ZOMATO`→`ETERNAL`, `TATAMOTORS`→`TMPV`,
   `VISASTEEL`→ likely `active=false`. Until applied, those companies' fundamentals stay frozen at 2026-05-09
   and the job will keep naming them every run.
2. **super_investor needs a new source** to actually work — `screener.in` and `moneycontrol.com` both answer
   this server, but neither is confirmed to expose *named* individual holders. Scope before building.
3. **111 lint findings** exposed by the revived gate (74 errors, 37 warnings) — cosmetic majority, but the 13
   `react-hooks/set-state-in-effect` touch live components.

## 2026-08-19 (later) — the four open items from the entry below are now fixed (built + tested, NOT deployed)

SDD-lite: **What** — closed all four items listed as open earlier today. **Why** — three of the 27 cron jobs
were red and two of them had been lying about it for months; the lint gate was not running at all; the health
endpoint's verdict field was stuck. **Done when** — tsc 0 errors, vitest 121/121, clean build, eslint clean on
every changed file. **Out of scope** — the 111 lint findings the revived gate exposes, the super-investor
rebuild against a new source, and the three Yahoo symbol remaps (data change, needs approval). **Verify** —
full command output in CHANGELOG.md same date.

| # | Item | Status | Note |
|---|------|--------|------|
| 1 | `yahoo_fundamentals` failing | ✅ Fixed | dead tickers no longer fail the run; named in notes instead |
| 2 | `super_investor` dead ~65 days | ⚠️ Made honest | BSE blocks this server's IP; aborts fast with the real reason. Feature still needs a new source |
| 3 | `npm run lint` broken | ✅ Fixed | FlatCompat misuse; gate runs again — and reports 111 pre-existing problems |
| 4 | `/api/health` stuck on "degraded" | ✅ Fixed | unconfigured no longer degrades the verdict; matches Optimo/SeizeLead |

**⚠ Needs founder approval before anyone applies it (data change, per the never-auto-apply rule):** three
company symbol mappings are stale, and those companies' fundamentals have been frozen since 2026-05-09 —
`ZOMATO` → `ETERNAL` (renamed to Eternal Limited), `TATAMOTORS` → `TMPV` (demerged into Tata Motors Passenger
Vehicles; the commercial-vehicles entity is a separate decision), and `VISASTEEL` (no longer served by Yahoo —
looks delisted/suspended, so probably `active = false`). Each was verified against Yahoo directly, but this is
exactly the kind of change that gets confirmed, not auto-applied.

**Also still open:** `super_investor` can only be restored with a different source — `screener.in` and
`moneycontrol.com` both answer this server, but neither is confirmed yet to expose *named* individual holders,
which is the whole point of the feature. Worth scoping before building.

**Not deployed** — commits `b0bb7b8` and `c1a5d66` are sitting on local `main`, 2 ahead of origin.

## 2026-08-19 — fix: GMP multi-source failover (built + tested locally, NOT deployed) + status corrections

SDD-lite: **What** — `gmp_tracker` now fails over across an ordered list of GMP sources instead of depending
on one hardcoded site; fetching/parsing extracted to `src/lib/scrapers/gmp-sources.ts`, with `ipowatch.in`
still first and `ipoji.com` added as fallback. **Why** — ipowatch.in went down (HTTP 522) at 06:50 UTC today
and GMP, the product's most-used number, stopped updating for the whole day with no fallback and no degraded
mode. **Done when** — both parsers pinned by tests against captured fixtures, all four failover paths tested,
tsc 0 errors, clean `npm run build`. **Out of scope** — did not touch the manual `/sup-min/gmp` entry path or
the GMP chart UI; did not add a third source. **Verify** — `npx vitest run` 117/117 (was 98, +19 new);
`npx tsc --noEmit` 0 errors; `npm run build` clean; real ipoji HTML fetched from the server and parser output
checked by hand. Full detail in CHANGELOG.md same date.

**Sign bug found while testing:** GMP cells matched `/-?\d+/` after stripping only commas, so `-₹5` parsed as
**+5** — the sign inverted on exactly the IPOs where a negative GMP is the whole signal. Fixed in the shared
`parseSignedNumber`, pinned by a test. This affected the old single-source path too, so it has been live.

**Not deployed** — needs founder "go". While it sits undeployed, GMP remains stale whenever ipowatch is down.

### Status corrections to earlier entries (append-only, originals left untouched)

1. **The 2026-08-15 entry says the next-auth CVE patch was "committed but NOT pushed" and not deployed. Both
   are now done.** Verified today: local `main`, `origin/main` and the server's `/home/ubuntu/IPOpulse` HEAD
   are all `9da0432`; `ipopulse-ipopulse-1` is up 4 days and healthy. No action left on that item.

2. **AI features are working again.** The credential mount was pointing at `/root/.claude` while the container
   runs as non-root user `app` (`HOME=/home/app`), so every AI call failed silently with "Not logged in" —
   `[daily-summary] AI call failed: ClaudeUnavailableError` at 11:00 UTC on 08-17, 08-18 and 08-19. Fixed by
   commit `7dd0725` plus a host-side credential refresh at ~13:20 UTC today. Verified live afterwards:
   `docker exec ipopulse-ipopulse-1 claude -p` returns a real answer as user `app`, and `/api/health` reports
   `anthropic: ok`. The next `daily-summary` run (11:00 UTC daily) is the end-to-end confirmation.

3. **Provider mode is subscription, and stays that way** (founder, 2026-08-19: "always use subscription cli").
   Confirmed in prod: the `settings` table has no `ai_provider_mode` row and no saved key, so
   `getAiProviderMode()` returns its `"subscription"` default. Do not paste an API key into
   `/sup-min/ai-settings` and do not add `ANTHROPIC_API_KEY` to `.env` — if the CLI is down, fail closed and
   tell the founder.

### Open, not addressed this session

- **`super_investor` cron has not succeeded in ~65 days** (crawler-health: "last success 1561h ago").
- **`yahoo_fundamentals` failing** — "last success 56h ago", runs report `updated=0 failed=2`.
- **`npm run lint` is broken project-wide** — `@eslint/eslintrc` throws a circular-reference error during
  config validation, reproducible on files this session never touched. The lint gate is not running at all.
- **`/api/health` reports `degraded` purely because Resend is unconfigured.** Per the platform health standard
  unconfigured is not a failure, so this should read `ok` with Resend marked `unconfigured`.

## 2026-08-15 — security fix: next-auth CVE patch (GHSA-8fpg-xm3f-6cx3 + GHSA-7rqj-j65f-68wh), committed but NOT pushed

Fleet-wide next-auth CVE patch, already applied in 7 other repos today. `package.json`/`package-lock.json`
had already been partially bumped (uncommitted, from an earlier partial run) to `next-auth@5.0.0-beta.32` +
`@auth/prisma-adapter@2.11.3` — this session finished verification and committed it.

**Verified:** `npm ls @auth/core --all` deduped to `0.41.3` (patched, single copy). `npm audit
--audit-level=high` shows zero next-auth/@auth/core findings. Clean `npm run build`, `npx tsc --noEmit` 0
errors, `npm test` 98/98 passing. Local dev-server smoke test: `/signin` 200, `/api/auth/providers` 200
(correct credentials provider JSON), `/api/auth/session` 200 (null, unauth as expected), `/api/auth/csrf`
200 with token, `/sup-min` 200 (public login page), `/sup-min/dashboard` and `/my/watchlist` both 302
(protected routes still gated). Zero errors in dev log. Full detail in CHANGELOG.md same date.

**Not done, deliberately:** not pushed to `origin/main` and not deployed. Push/deploy are outside
security-specialist standing authority — need explicit founder "go" (push) and a separate go for
`talkytools-deploy` (server deploy). Commit is sitting locally on `main`, ready to push whenever authorized.

## 2026-08-14 — docs correction (append-only, not a rewrite): AI-provider toggle is actually LIVE now

The entry immediately below this one ("2026-08-12 — feat: per-product AI-provider setting... — NOT
deployed") was accurate when written on 2026-08-12. It is now stale and should not be read as current
status. Leaving the original entry untouched (COMMS.md is append-only) and flagging the correction here.

**What changed:** the 2026-08-14 15:45 IST deploy of commit `23ebbe0` (the `/my/watchlist` crash fix) pulled
the full `main` branch to the server, which includes `0597bfc` (the AI-provider toggle) since it sits
earlier in the same branch history. That deploy rebuilt and restarted the app container.

**Verified live on 2026-08-14 (this session, docs specialist, read-only checks only — no deploy performed):**
- Server `git rev-parse HEAD` = `23ebbe0`, matches local `main` tip.
- `ipopulse-ipopulse-1` container `StartedAt` ≈ 36 minutes before this check, consistent with a rebuild at
  deploy time.
- `curl https://ipopulse.talkytools.com/sup-min/ai-settings` → `HTTP 302` (redirect to login — route exists,
  not 404).
- `curl https://ipopulse.talkytools.com/api/admin/ai-settings` → `HTTP 403` (route exists, admin-gated).
- `curl https://ipopulse.talkytools.com/` and `/api/health` → both `HTTP 200`.

**Net effect:** the AI-provider toggle at `/sup-min/ai-settings` is live in production now, not "awaiting
founder go" as the 2026-08-12 entry states. No further deploy action needed for that feature. This is a
status correction only — no code was touched this session (docs-only pass, see CLAUDE.md "State as of
2026-08-14" for the full reconciliation).

## 2026-08-12 — feat: per-product AI-provider setting (Subscription CLI vs API key), fail-closed — NOT deployed

SDD-lite: **What** — built the platform-wide B.20 AI-provider toggle for IPOpulse: a DB-backed
`ai_provider_mode` setting (default "subscription") in the existing generic `settings` table, an admin UI at
`/sup-min/ai-settings` to switch modes and paste/validate/save an Anthropic API key (encrypted at rest,
never shown again, never auto-populated from `.env`), and a rewritten `src/lib/claude-runner.ts` that is
fail-closed per mode: subscription mode tries the CLI only and never falls through to any API key even if
one is saved; api_key mode uses only the DB-saved key and fails closed if none is saved. **Why** — 5
products previously shared one `ANTHROPIC_API_KEY` and silently hit its cap with no visibility into which
product caused it (see CHANGELOG same date for full detail). **Done when** — tsc 0 errors, real DB-backed
test of get/set/fail-closed behavior, dev server end-to-end check of `/api/health` + the 3 user-facing AI
tool pages flipping between "enabled"/"currently unavailable" as the DB setting changes. **Out of scope** —
DRHP AI (`analyze` route + `drhp-analyzer.ts` PDF fetch) requires Subscription mode specifically since it
needs the CLI's own tool-use to fetch the prospectus URL; api_key mode fails closed there with an honest
message rather than a broken answer. Did not touch the separate, pre-existing per-user BYOK feature at
`/api/settings/ai` (`/my/account`) — different feature, not wired into any live AI call site. **Verify** —
see CHANGELOG.md same-date entry for full command output. **Not deployed** — built and tested locally only
per task boundary; deploy needs founder "go".

Status table:
| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | `ai_provider_mode` + encrypted key setting (reuses `settings` table, no migration) | ✅ Done | `src/lib/ai-provider-setting.ts` |
| 2 | `/sup-min/ai-settings` admin UI + `/api/admin/ai-settings` (key validated live before saving) | ✅ Done | `src/app/sup-min/ai-settings/*`, `src/app/api/admin/ai-settings/route.ts` |
| 3 | `claude-runner.ts` fail-closed per mode, typed errors | ✅ Done | `src/lib/claude-runner.ts`, `src/lib/ai-errors.ts` |
| 4 | DRHP PDF-fetch routes gated to Subscription mode only | ✅ Done | `src/lib/drhp-analyzer.ts`, `src/app/api/drhp/analyze/route.ts`, `src/crons/jobs/drhp-analyze.ts` |
| 5 | `/api/health` + 3 UI pages + 4 AI routes stop reading `ANTHROPIC_API_KEY` env var | ✅ Done | see CHANGELOG for full file list |
| 6 | TypeScript errors | ✅ 0 errors | `npx tsc --noEmit` |
| 7 | Local build + local DB end-to-end test | ✅ Done | see CHANGELOG for command output |
| 8 | Deployed to server | ⏭️ Not done | local-only per task; awaiting founder "go" |

## 2026-08-12 — fix + DEPLOYED: /ipo/[slug] Open Graph image (await params + Satori) — commit 21f0b26

SDD-lite: **What** — the per-IPO Open Graph / social-share + SEO image was rendering the generic "IPOpulse" fallback for every `/ipo/[slug]` URL (and Twitter/X, which reuses it). Root cause: `src/app/ipo/[slug]/opengraph-image.tsx` read `params.slug` synchronously but Next 16 makes `params` a Promise, so `slug` was `undefined` and `findUnique` failed into the silent `.catch`. Awaiting `params` (mirroring the sibling `page.tsx`) exposed a **second, previously-masked bug**: the dates-strip `<div>` had >1 child with no explicit `display`, which Satori rejects — so the fix alone would have 500'd every real IPO. Fixed both (single-string date children + `display:flex`) and switched the catch to log instead of swallow. **Why** — every IPO's link preview/SEO card was degraded; the hidden Satori bug would have turned that into a hard 500. **Done when** — tsc 0, `next build` ok, live render shows the rich card. **Verify (prod, done)** — deployed `7dd0725 → 21f0b26`; real IPO `ens-enterprises-sme-ipo` OG = HTTP 200 image/png 74,759 B (rich card) vs 21,494 B fallback, on both localhost:3065 and https://ipopulse.talkytools.com; no Satori/500 in logs; home 200 healthy. **Lesson** — opengraph-image/metadata-image routes are NOT type-checked by Next 16 build validation; always render dynamic OG routes against real data (tsc+build passed while the route was broken).

Status table:
| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Fix OG params-await + Satori multi-child bug | ✅ Done | commit 21f0b26 |
| 2 | TypeScript errors | ✅ 0 errors | tsc --noEmit clean |
| 3 | Deployed to server | ✅ HTTP 200 | prod OG rich card 74.7KB verified (localhost + public domain) |

## 2026-07-14 — re-audit fixes: 2 HIGH holes + 2 self-inflicted regressions

SDD-lite: **What** — a post-remediation re-audit (grade C-→B-) flagged issues the remediation itself caused or missed; fixed them: (1) HIGH check-alerts — now checks Resend's `{error}` return (it doesn't throw) so API errors don't mark alerts delivered, AND holds alerts (no attempt counted) when RESEND_API_KEY is entirely absent so a key lapse can't burn the retry cap and drop every pending alert; (2) HIGH ipo/performance interval returns (1M/3M/6M/1Y) now use new canonicalCloseOnOrAfter() instead of an arbitrary-source findFirst; (3) REGRESSION status split — folded the listing-row rule into computeIpoStatus via a `hasListing` flag used by BOTH the detail badge and advanceStaleStatuses (one rule); (4) REGRESSION precedence CASE was copy-pasted in 3 sites — now exported SRC_RANK (Prisma.raw) + sourceRank() from price.ts and routed best-stocks/recalcMarketCap/bse-listing-sync through them; (5) dropped dead unstable_cache `tags` (revalidateTag can't run from in-process node-cron); (6) reaper now runs hourly (not just at boot); (7) fixed misleading dark-mode + check-alerts comments. **Why** — a remediation that introduces bugs is a process problem; fix them immediately. **Done when** — tsc clean, 98 unit tests green (added hasListing case). **Verify** — deploy + trigger check_alerts + spot-check /ipo/performance.

## 2026-07-14 — audit remediation wave 2: ~20 HIGH + ~20 MEDIUM findings (12 commits)

SDD-lite: **What** — worked the enterprise-audit backlog after the CRIT fixes. HIGHs: broker tokens AES-encrypted at rest (encrypt.ts + ENCRYPTION_KEY on server); banned users blocked at login; promoter-check prompt hardened (defamation/SEBI); ICS `?email=` data-leak removed; GMP tracker preserves admin-curated entries + UTC date-key; alerts marked fired only on real delivery (+attempt_count column, capped retry); heartbeat gained a dead-man ping + per-source (NSE/BSE) freshness + 6 more job-liveness checks; dark-mode `[class*=]`→`[class~=]` fixes washed-out bars; IPO status single date-authority (mapStatus keyword-only); status regression tests; CI turned into a real gate. MEDIUMs: shared ipo-name-match + canonical recalcMarketCap (dedup); feedback + push rate-limiting; runIngestion single-flight + fail-on-all-errors; tablet-nav dead zone; full .env.example; admin token pages server-guarded; canonical listing-gain price; deleted dead duplicate proxy.ts; awaited AI spend logging; no raw-error leaks from AI routes; withRetry on all NSE fetches; mobile-drawer dialog a11y. **Why** — production-readiness audit (see IPOpulse Enterprise Audit artifact). **Done when** — tsc clean, 97 unit tests green, each batch type-checked locally. **Out of scope (deferred w/ reason)** — ISR/caching + scalability infra (need live verification), SEBI advice removal (M6/M9 = legal call), snake_case column rename (M1 destructive), 32 low-severity polish. **DB change** — one additive column `alerts.attempt_count` (applied via explicit ALTER; dry-run confirmed no destructive diff). **Verify** — deploy + smoke every changed surface.

## 2026-07-14 — audit remediation: data-loss deploy flag + canonical price SSOT (CRIT-1, CRIT-2)

SDD-lite: **What** — (1) removed `prisma db push --accept-data-loss` from `docker-entrypoint.sh` so a destructive schema diff refuses instead of executing on boot; (2) new `src/lib/price.ts` gives ONE canonical price per (company, day) via Postgres `DISTINCT ON` with source precedence `nse>bse>kite>fyers>yahoo>seed`, and repointed EVERY user-facing price read (movers, 52-week, screener, ticker list+detail, homepage sectors, best-stocks, market breadth, sectors momentum/[slug], compare, ipo/performance, drhp peers) plus `compute-signals` technicals and `recalcMarketCap`. **Why** — audit CRIT-1 (one redeploy could silently drop a live column) + CRIT-2 (bhavcopy_daily holds up to 5 source rows per company-day; reads ignored `source`, so stocks appeared 3-5× with different prices and rankings/technicals/market-cap were corrupted; verified 4,808 raw rows → 2,355 canonical on 2026-07-13). **Done when** — no user-facing page reads raw multi-source bhavcopy; app boots even if db push refuses. **Out of scope (still pending)** — daily-market-summary + next-day-preview crons (movers content); migrations baseline (Phase 2, gated); token encryption (Phase 4, gated). **Verify** — deployed in 4 batches, each app+page HTTP 200; DISTINCT ON dedup confirmed live.

## 2026-06-15 — seo: /sup-min child-route-escape noindex fix (branch fix/seo-indexability — NOT pushed/deployed)

SDD-lite: **What** — `/sup-min` (the super-admin login page) + all its children rendered `index,follow` because there was no `sup-min/layout.tsx`, so they inherited the root layout's `index,follow` (child-route-escape, LESSON-114). **Why** — Phase 15 audit: admin console crawlable/indexable. **Done when** — `/sup-min` + every child carry `noindex,nofollow`; `Disallow: /sup-min` in robots.txt. Public homepage unchanged. **Out of scope** — public pages, business logic (metadata only). **Verify** — grep + `tsc --noEmit` exit 0 (cannot verify rendered HTML; not deployed).

### What changed (metadata only)
- NEW `src/app/sup-min/layout.tsx` — server segment layout exporting `robots:{index:false,follow:false}`. All `/sup-min/*` routes (login page + advisors/community/dashboard/gmp/ingestion/ipos/kite-token/feature-flags) now inherit noindex. (Note: there is no separate `/sup-min/login` route — the login IS `sup-min/page.tsx`; Phase 15's "/sup-min/login" = that login page.)
- `public/robots.txt` — added `Disallow: /sup-min` and `Disallow: /api/` (merged additively). The dynamic `src/app/robots.ts` already disallowed `/sup-min` and shadows the static file in App Router; this keeps the static file consistent as a belt.
- Root `src/app/layout.tsx` (homepage `index:true`) untouched.
- `tsc --noEmit` exit 0.

**Source-correct, not yet deployed.** Branch left local for founder "go".


<!-- AUTO: last commit `5900cbd` — chore: platform-standards housekeeping — CLAUDE.md identity block + SESSION_LOCK gitignore + COMMS entry — 2026-06-06 05:12 IST -->
---

## 2026-06-14 — security: role-gate admin kite-token route (Saturday CTO W4 auto-fix)

- **What:** `api/admin/kite-token` GET+POST were session-gated only (401 if no session) but **not role-gated** — any authenticated user (public signup is open) could overwrite the live Zerodha broker access token. Added an `adminGuard()` (admin/superadmin role check), cloned from the sibling `admin/drhp/analyze` route; both handlers now return 403 for non-admins.
- **Why:** Constitution §1.1 (authorization-per-action / least privilege, LESSON-088). Security audit finding **H-2** (2026-06-14).
- **Verified:** `npx tsc --noEmit` exit 0. Change is confined to the auth check; no behavior change for legitimate admins. **Not deployed** — committed only; deploy remains gated on founder "go".

## 2026-06-12 — bhavcopy hardening: hung historical + date corruption + BSE daily job

Commit `8697151`.

**Triage of `bhavcopy_daily` revealed three real bugs:**

1. **Historical backfill silently corrupted dates.** `fetchNseBhavcopy(target)` walks back up to 6 days to tolerate holidays and returns rows tagged with the actual CSV date. The job was upserting with `target` instead of `row.date` — so rows from a real trading day got duplicated under every holiday target the walk passed through.
2. **Historical job left "running" zombies.** Two `bhavcopy_historical` runs (2026-06-06, 2026-06-10) and four other jobs were stuck in `running` because process restarts (deploys) killed the JS before the runIngestion wrapper could mark them failed. No wall-time guard.
3. **No BSE bhavcopy at all.** Schema supported `source='bse'` but only NSE was ingested. ~1,500 BSE-only smallcaps + SME segment invisible.

**Fixes:**
- `src/crons/jobs/nse-bhavcopy-historical.ts` — rewrite: use `row.date`, bulk-load symbol→id map once (was findUnique per row = ~69k DB roundtrips/run), 25-min wall-time cap, 400-day calendar bound.
- `src/crons/scheduler.ts` — `reapStaleIngestionRuns()` at startup marks any run still `running` after 2h as failed. Wired BSE bhavcopy cron at 6:30 PM IST Mon–Fri and added to `availableJobs` registry.
- `src/lib/scrapers/bse-bhavcopy.ts` + `src/crons/jobs/bse-bhavcopy.ts` — new. URL pattern `https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_YYYYMMDD_F_0000.CSV` (verified open, no auth). Filters CM/STK/equity series, keyed on `bseCode` (BSE scrip code → `FinInstrmId`).
- Prod cleanup: 6 stale `ingestion_runs` rows marked failed manually.

**Not bugs (initially flagged, then dismissed):**
- `source='yahoo'` rows in `bhavcopy_daily` — intentional intraday refresher (top 300, every 15 min market hours). NSE EOD overwrites later. Queries wanting canonical EOD should filter `source IN ('nse','bse')`.
- Cron times "looked wrong" because DB stores `started_at` in UTC. 10:45 UTC = 16:15 IST, matches scheduler comments.

**TS:** 0 errors. **Deploy:** in progress.

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Fix hung bhavcopy_historical (date bug + wall-time + bulk lookup) | ✅ Done | `src/crons/jobs/nse-bhavcopy-historical.ts` |
| 2 | Reap stale `running` ingestion_runs on startup | ✅ Done | new `reapStaleIngestionRuns()` in scheduler |
| 3 | Add BSE daily bhavcopy job | ✅ Done | new scraper + job + 6:30 PM IST cron |
| 4 | TypeScript | ✅ 0 errors | |
| 5 | Deployed to server | ✅ HTTP 200 (8697151) | BSE first run: 78 rows; after bseCode backfill: 2,199 rows |
| 6 | Backfill `bseCode` from BSE bhavcopy ticker match | ✅ Done | 80 → 2,201 companies with bseCode |
| 7 | Patch historical 400-day cap → MAX_DAYS×2 (525a0c7) | ✅ Done | unblocks deeper-history walk on server with BHAVCOPY_BACKFILL_DAYS=600 |

## 2026-06-06 — health-check agent: /api/health honest dep check

Replaced bare `{status:"ok"}` with canonical 3-state pattern (LESSON-039).
Checks: db (SELECT 1 + latency), kite/anthropic/resend (env-presence).
DB fail → 503; unconfigured → 200 degraded; all ok → 200 ok.
File: `src/app/api/health/route.ts`

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | /api/health honest dep check | ✅ Done | db+kite+anthropic+resend checks |
| 2 | TypeScript errors | pending tsc | |
| 3 | Deployed to server | pending deploy | |

---

## 2026-05-23 — WhatsApp Channel CTA Banner (Task 3)

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | `WhatsAppBanner` component | ✅ Done | `src/components/WhatsAppBanner.tsx` — dismissible, localStorage key `whatsapp-banner-dismissed`, placeholder link `https://whatsapp.com/channel/ipopulse` |
| 2 | Banner on homepage | ✅ Done | Below hero section, above sector performance strip — `src/app/page.tsx` |
| 3 | Banner on IPO detail page | ✅ Done | Below main IPO data card — `src/app/ipo/[slug]/page.tsx` |
| 4 | Banner on /pricing page | ✅ Done | Above pricing cards grid — `src/app/pricing/page.tsx` |
| 5 | TypeScript errors | ✅ 0 errors | `npx tsc --noEmit` clean |
| 6 | Deployed to server | ⏭️ Skipped | DO NOT DEPLOY — Master Hub handles deploys |

**TO-DO:** Replace `https://whatsapp.com/channel/ipopulse` in `src/components/WhatsAppBanner.tsx` (constant `WHATSAPP_URL`) when Shubham creates the WhatsApp channel from phone.

---

## 2026-05-23 — Free vs Premium Tier (Task 1)

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Schema: `Plan` enum + `plan`/`planExpiresAt` on User | ✅ Done | `prisma generate` run; `prisma db push` required on server after deploy |
| 2 | `/pricing` page | ✅ Done | FREE/PREMIUM columns, ₹199/mo or ₹1,499/yr, Razorpay CTA disabled (coming soon) |
| 3 | `PremiumGate` component | ✅ Done | `src/components/PremiumGate.tsx` — lock icon + /pricing link for non-premium users |
| 4 | Gate `SetAlertButton` on IPO detail page | ✅ Done | Fetches `plan` from DB, wraps button in PremiumGate |
| 5 | Pricing link in Nav | ✅ Done | Desktop nav right-side |
| 6 | TypeScript errors | ✅ 0 errors | `npx tsc --noEmit` clean |
| 7 | Deployed to server | ⏭️ Skipped | DO NOT DEPLOY — Master Hub handles deploys |

**Note for next agent:** After Master Hub deploys, run `prisma db push` (or `prisma migrate dev`) on the server to add `plan` enum + `planExpiresAt` column to the `users` table. Prisma will handle the PostgreSQL enum DDL automatically.

---

## 2026-05-19 — User Accounts + IPO Alerts (completed)

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Alert model added to schema | ✅ Done | `prisma db push` applied locally |
| 2 | Auth.js v5 middleware.ts | ✅ Done | Protects /dashboard/, /my/, /api/alerts/, /sup-min/ |
| 3 | Alert API routes (POST/GET/DELETE) | ✅ Done | /api/alerts + /api/alerts/[id] |
| 4 | SetAlertButton component with modal | ✅ Done | 5 alert types, GMP threshold input, login redirect |
| 5 | Button added to IPO detail page | ✅ Done | Next to Watchlist + Track Application |
| 6 | /login + /register redirect pages | ✅ Done | Canonical pages remain /signin and /signup |
| 7 | TypeScript errors | ✅ 0 errors | `npx tsc --noEmit` clean |
| 8 | Build | ✅ Passes | Fixed pre-existing Turbopack+standalone ENOENT bug |
| 9 | Committed + pushed | ✅ Done | feat: user accounts + IPO alerts |

**Note for future agents:** If you run `npm install` and break the node_modules patches, the local `npx next build` will fail with `ENOENT: middleware.js.nft.json`. This is a Next.js 16 Turbopack + standalone bug. The Docker build on the server (Linux, webpack) is NOT affected. To re-apply patches locally:
- In `node_modules/next/dist/build/utils.js` line ~1052: add `.catch((err) => { if (err.code !== 'ENOENT') throw err; })` on the `handleTraceFiles(middlewareTrace)` call
- In `node_modules/next/dist/build/index.js` line ~291: wrap the `copyFile` for middleware.js with an `existsSync` check

---

## 2026-05-17 — Priority Tasks for Launch (from Master Hub)

**Product:** India's comprehensive IPO + stock data website (content/data site, not SaaS)
**Status:** Email ✅ | Data pipelines ✅ (BSE/NSE schedulers) | User accounts ❌ | Alerts ❌ | Monetization ❌

### Task 1 (Highest Priority): Free vs Premium User Tiers
Introduce a paywall for high-value features. Core data stays free — premium adds actionable alerts and exports:
- **Free (no account needed):** All IPO listings, GMP table, subscription status, allotment status, basic company info, calculators
- **Premium — ₹199/mo:**
  - GMP alerts: "Notify me when [IPO] GMP changes by X%" via email
  - Subscription status alerts: get notified when an IPO opens/closes
  - Allotment alerts: "Your IPO allotment result is out"
  - Export any data table to Excel (.xlsx)
  - Advanced filters: filter IPOs by GMP %, subscription multiple, lot size, issue size
  - Watchlist: save IPOs to track (currently may be public — make this premium)

Implementation:
- Add `plan Enum (FREE | PREMIUM)` and `planExpiresAt DateTime?` to User model
- Gate premium features in the UI with a lock icon + "Upgrade to Premium" CTA
- Integrate with existing payment setup (Razorpay) — ₹199/mo monthly, ₹1,499/yr annual (save ₹900)
- Add `/pricing` page with the two tiers

### Task 2: Alert System
Build email alerts for IPO events. Data pipelines already run — just need to add the alert trigger layer:
- **User sets alert:** On any IPO page, button "Get GMP alert for this IPO" → modal with threshold input ("Alert me when GMP changes by __ %") → save `UserAlert { userId, ipoId, type: 'GMP_CHANGE', threshold: 20 }` to DB
- **Cron checks:** Every 2 hours, the existing GMP scheduler checks if GMP has changed by >= threshold for any saved alert → sends email via Resend with the new GMP value + link to the IPO page
- Also add: allotment alerts (trigger when allotment date is reached + status is fetched), subscription open/close alerts
- Use the same node-cron pattern already used in BSE/NSE schedulers
- Limit: Free users = 0 alerts. Premium users = unlimited alerts.

### Task 3: WhatsApp Alert Channel
High-impact, zero-code growth hack — Indian retail investors strongly prefer WhatsApp over email for financial alerts:
- Create a WhatsApp Channel (free, no API needed — just like a broadcast list at wa.me/channel/...)
- Add a prominent "Join our WhatsApp channel for instant IPO alerts" button/banner on:
  - Homepage (sticky banner or hero section)
  - Every IPO detail page (below the GMP table)
  - The pricing/premium page
- Banner copy: "Get instant IPO alerts on WhatsApp — GMP updates, allotment results, subscription status. Join free, 10,000+ investors already tracking."
- Link: `https://whatsapp.com/channel/<your-channel-id>` (create the channel manually from phone, then add the link to code)
- No backend needed — just a link. This is a growth + retention mechanic, not a tech feature.

**Deploy:** `bash /home/ubuntu/scripts/safe-deploy.sh IPOpulse 3065`

---

## 2026-05-17 — BROADCAST: Create PRODUCT.md (from Master Hub)

**Action required before next feature work.**

Create `PRODUCT.md` in your project root documenting the product.

**Template:** `/Users/shubhamkumar/Desktop/Claude Code/_shared/templates/PRODUCT.md.template`
**Full instructions:** `/Users/shubhamkumar/Desktop/Claude Code/_shared/broadcasts/PRODUCT_DOC_BROADCAST.md`

Steps:
1. Read the template
2. Read your CLAUDE.md + CHANGELOG.md + prisma/schema.prisma
3. Fill every section honestly (use 'TBD' if unsure, not guesses)
4. Commit: `docs: create PRODUCT.md — product documentation`
5. Push to GitHub
6. Add `> 📖 Product docs: See `PRODUCT.md` for full feature inventory.` to top of CLAUDE.md

---

Cross-team / Master Hub broadcasts log. Append, don't overwrite.

---

## [2026-04-26] Master Hub Broadcast v3 Done

Worked through all 15 steps. Tier 1+2 status: **N/A** (IPOpulse not on the
Sentry list — SeizeLead, Optimo, BillForge, Mailpulse, OutreachIQ, PayDesk,
HireTrack, TalkyHub, mailprobe, BusinessVoyage).

- Stashed + pulled Master Hub commits: ✓ (working tree was clean; pulled `de33373` legal pages, `c761e8d` shared dockerignore/gitignore, `d8d70f4` ops dockerignore)
- Privacy / Terms / Refund customized: ✓
  - Privacy + Terms were already IPOpulse-specific (no placeholders).
  - Refund rewritten: was generic boilerplate with wrong email (`hello@ipopulse.com`) and wrong capitalization ("IPOPulse"); now correctly framed (free tier today, paid Pro tier coming 2026), correct email (`hello@ipopulse.talkytools.com`), and proper "IPOpulse" spelling.
- /api/health verified: ✓ (also fixed `project: "IPOPulse"` → `"IPOpulse"`)
- Seed verified, 3 standard users in DB: ✓
  - `superadmin@ipopulse.com` / `Shu_bham12!` → admin_users (role: superadmin)
  - `admin@ipopulse.com` / `Admin@2026!` → admin_users (role: admin)
  - `user@ipopulse.com` / `User@2026!` → users (public/demo)
  - All 3 verified live via `/api/auth/callback/credentials` → returned correct role/email/id in `/api/auth/session`.
  - Found + cleaned a stale `admin@ipopulse.in` row from the very first seed.
  - **Gotcha for other agents:** Prisma autoloads `.env`, so any legacy `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `/home/ubuntu/<project>/.env` will override seed defaults silently. Pass explicit `-e` overrides on the seed `docker run` to neutralize.
- Footer + EmptyState + CookieConsent imported: ✓
  - Kept the rich existing Footer (40+ product links across 4 columns) and added a TalkyTools family row + `/refund` link in the About column.
  - EmptyState ready for `/my/watchlist`, `/my/applications`, search empty results.
  - CookieConsent imported in `src/app/layout.tsx`; wired to GA4 consent update.
- CI / Security workflows + Dependabot + PR template added: ✓
  - `ci.yml`, `security-scan.yml` (Trivy + npm audit + Gitleaks, weekly Mon 03:00 UTC), `dependabot.yml` (weekly npm at Asia/Kolkata Mon 09:00, monthly GHA + Docker), `PULL_REQUEST_TEMPLATE.md`. Workflow push succeeded — OAuth scope works.
- SEO foundation (robots / sitemap / OG / Schema): ✓
  - `src/app/robots.ts` created (replaces `public/robots.txt`), disallows `/sup-min`, `/api/`, `/my/`, `/r/`, `/embed/gmp`.
  - `src/app/sitemap.ts` already existed with all dynamic IPO/calculator/sector/super-investor URLs.
  - Open Graph + **Twitter Card** (added in this round) in `layout.tsx`.
  - Schema.org JSON-LD (Organization + WebSite with SearchAction) on every page via root layout.
  - Per-IPO dynamic OG image at `/ipo/[slug]/opengraph-image.tsx` (round 25).
- CHANGELOG.md created: ✓ (Keep-a-Changelog format, backfilled rounds 21–25 and this v3)
- Sentry: **N/A** (not Tier 1+2)
- Security headers in next.config: ✓
  - HSTS (`max-age=63072000; includeSubDomains; preload`)
  - X-Frame-Options: SAMEORIGIN
  - X-Content-Type-Options: nosniff
  - Referrer-Policy: strict-origin-when-cross-origin
  - Permissions-Policy: camera=(), microphone=(), geolocation=()
- Favicon updated: ✓ (`public/favicon.svg`, IPOpulse "IP" mark on indigo→purple gradient)
- Pushed to main: ✓ (4 commits: `132765c` legal+health, `9094ddc` components, `47cc4b4` GitHub Actions, `0c49615` CHANGELOG+headers+favicon+robots+seed+scripts; tip: `0c49615`)

### Side-issue flagged for future cleanup

Server `/home/ubuntu/IPOpulse/.env` has legacy `ADMIN_EMAIL=admin@ipopulse.in`
and `ADMIN_PASSWORD=IPOpulseLaunch2026!` — unused by the running app (auth
reads from DB) but they override seed defaults via Prisma's dotenv autoload.
Recommend stripping them in the next coordinated `.env` rotation per
`_shared/SECRET_ROTATION.md`.

### DO NOT DEPLOY (Step 14)

Not deployed. Round-25 deploy from earlier today is the version live on the
server. New compose memory caps + restart:always already activated in the
last redeploy.

### Standard scripts in package.json (Step 8 audit)

| Required           | Status |
|--------------------|--------|
| `dev`              | ✓ `next dev --port 3065` (port-pinned for IPOpulse) |
| `build`            | ✓ `prisma generate && next build` |
| `start`            | ✓ `next start --port 3065` |
| `lint`             | ✓ `eslint` (Next.js 16 deprecated `next lint`; ESLint 9 flat config) |
| `db:seed`          | ✓ `npx prisma db seed` (with `prisma.seed` config pointing to `tsx scripts/seed.ts`) |
| `db:reset`         | ✓ `npx prisma migrate reset --force` (newly added) |
| `db:migrate`       | ✓ `npx prisma migrate deploy` (was `migrate dev`; renamed to standard. `db:migrate-dev` retained for local schema iteration) |

### Build verified

`npx next build` ran clean post-changes — no errors, no warnings, all 80+ routes compile.

---

## [2026-05-23] IPO Alert Cron Job — check_alerts

Built the missing cron job that checks user alert conditions and fires emails via Resend.

### What was built

- **`src/crons/jobs/check-alerts.ts`** — new cron job `checkIpoAlerts()`
  - Queries all alerts where `isActive=true` AND `firedAt=null`
  - Includes user (email, name) via Prisma relation
  - Pre-fetches IPOs by slug (batch, no N+1)
  - Pre-fetches latest GMP per IPO for `gmp_threshold` alerts
  - Condition logic:
    - `gmp_threshold` — fires when latest GMP >= `alert.threshold`
    - `subscription_open/close`, `allotment`, `listing` — fires when IPO date is within ±1 day of today
  - Sends HTML email via Resend from `alerts@ipopulse.talkytools.com`
  - Gracefully handles: missing RESEND_API_KEY (marks fired, no email), stale ipoSlug (skips alert), email send failure (marks fired anyway to prevent infinite retries)
  - Bulk-updates all fired alert IDs in a single `updateMany` call
  - No user emails in console.log

- **`src/crons/scheduler.ts`** — added:
  - Import of `checkIpoAlerts`
  - `cron.schedule("0 */2 * * *", ...)` — fires every 2 hours, all days, Asia/Kolkata timezone
  - `check_alerts` entry in `availableJobs` (enables manual trigger via admin panel)

### Session status table

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Create `src/crons/jobs/check-alerts.ts` | ✅ Done | All 5 alert types, Resend email, graceful error handling |
| 2 | Register cron in `scheduler.ts` | ✅ Done | `"0 */2 * * *"`, added to `availableJobs` as `check_alerts` |
| 3 | TypeScript errors | ✅ 0 errors | `npx tsc --noEmit` clean |
| 4 | Deploy | ⏭️ Skipped | Per task instructions — DO NOT DEPLOY |

---
## 2026-06-06: Parity fix — talkytools-parity agent
Added /about and/or /contact pages using DIYPR shell + product-specific copy. Rewrote bare health endpoints to canonical 3-state shape where needed (Boxhub, ToolsTalky, BankTalky). No deploy.
  Updated: IPOpulse

---
## 2026-06-06: Build fix — refactor agent
Root cause: Pass 1 perf agent put `nextDynamic(..., {ssr:false})` directly in Server Component pages — Next 16 server build rejects this.
Fix: Extracted 6 Client Component loader files (GmpChartLoader, SubscriptionVelocityLoader, MonthlyChartLoader, FiiDiiChartLoader, PriceChartLoader, CompanyFinancialsLoader). Pages now import from loaders. 0 TS errors in src/.
Files changed: 4 pages + 6 new loaders. Commit: 0f2861c.

## 2026-07-13 — security: untracked CREDENTIALS.md (real prod passwords)
`git rm --cached CREDENTIALS.md` + gitignore. Stops future exposure of the superadmin creds. History purge + password rotation remain founder-gated. Commit ab3f56d.
