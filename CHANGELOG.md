# Changelog

All notable changes to Sadhana are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-22

### Added
- **Unified day snapshot (`lib/snapshot.ts`)**: Shared server-side day assembly (`loadDaySnapshot`, `loadDaySnapshotOn`, `ruleContextOf`) powering Today, Advisories, Briefing, and diagnostics consistently.
- **Morning and evening check-in (`components/today/day-log-drawer.tsx`)**: Mounted check-in drawer on Today writing sleep, wake, sleep quality, resting HR, mood, energy, morning light, deep-work status, and tomorrow's intention directly to `/api/logs`.
- **Seven playable Mind Gym modules (`components/mindgym/`)**: PVT (1-minute quick check and 3-minute PVT-B), Stroop, Go/No-Go, Digit Span (forward and backward), Corsi Blocks, Dual N-Back, and Insight & Reframe, all keyboard- and touch-operable with practice-run separation.
- **Real Insights visualizations (`lib/insights.ts`, `components/insights/charts.tsx`)**: Recharts Sleep vs PVT dose-response scatter plot with linear regression and Pearson `r`, 90-day adherence heatmap, PVT/sleep trend charts, and forgiving streaks (5/7 weekly rhythm).
- **Quick Log capture (`lib/quicklog.ts`, `components/shell/quick-log-bar.tsx`)**: Deterministic `Cmd+K` / floating `+` parser for logging coffee, tea, meals, water, resting HR, sleep windows, and jumping to Mind Gym.
- **Signed remote auth (`lib/auth.ts`, `app/api/auth/route.ts`, `app/login/page.tsx`)**: Web Crypto HMAC-SHA256 `HttpOnly` session cookies with constant-time verification and login/logout flow.
- **Caffeine decay arc (`lib/caffeine.ts`)**: Pharmacokinetic 300-minute half-life calculation rendered directly inside the Day Ring and summarized on Nourish.
- **Schedule recovery and Focus Runner (`lib/replan.ts`, `components/today/replan-controls.tsx`, `components/today/focus-runner.tsx`)**: Reset-from-now (protecting dinner gap and bedtime), Minimum Viable Day mode, and low-glare sequential runner with Web Audio transition tone and Wake Lock support.
- **Scheduled Web Push delivery (`app/api/cron/notify/route.ts`)**: `SADHANA_CRON_SECRET`-protected cron endpoint calling `notificationsDue()` with idempotent `notification_log` deduplication.
- **Offline indicator (`components/shell/offline-banner.tsx`)**: Quiet hairline banner when connectivity drops.
- **Circadian Phase Twin (`lib/circadian-model.ts`, `components/today/circadian-twin.tsx`)**: Forger-Jewett-Kronauer (1999) van der Pol pacemaker ODE integrated via RK4 with interactive morning light, evening dim, and lux intensity sliders.
- **N-of-1 Self-Experiment engine (`lib/experiments.ts`, `/experiments`, `/api/experiments*`)**: Four pre-registered protocols, ABBA counterbalanced schedules, exact 2^n sign-flip permutation test (`pairs <= 12`) and seeded Mulberry32 Monte Carlo (`pairs > 12`), today's metric autofill (`Use today`), collapsible observation ledger, and Complete/Archive/Reopen/Delete lifecycle controls (`drizzle/0002_experiments.sql`).
- **Local stdio MCP server (`mcp/sadhana-mcp.mjs`)**: Standalone zero-extra-dependency JSON-RPC 2.0 server (`npm run mcp`) exposing 7 read/write tools against SQLite/libSQL without adding any LLM dependency to the web app (preserving ADR-002).
- **Evidence card field notes (`app/api/science/notes*`, `components/science/card-notes.tsx`)**: Activates the `science_notes` table (20/20 schema tables live) with create/delete annotations on `/science/[id]`.
- **Saved library management (`app/api/literature/[id]/route.ts`, `components/science/library-list.tsx`)**: Inline note editing, paper deletion, and real save/error feedback on `/science/search`.
- **Mineral Almanac design system (`app/globals.css`, `docs/design-system.md`)**: Warm mineral graphite dark base, warm archival-paper light mode, desaturated OKLCH dosha and status tokens, shared `@utility field`, `@utility btn`, `@utility btn-accent`, refined `Badge`/`Button`/`Card`/`Field` primitives, and monochrome SVG icons.

### Changed
- Upgraded `next` to `16.5.3`, `zod` to `4.6.7`, `vitest` to `3.2.7`, and `eslint-config-next` to `16.5.3` (production `npm audit --omit=dev`: `0` vulnerabilities).
- Updated JSON export/import (`app/api/export/route.ts`, `app/api/import/route.ts`) to support transactional `merge` and `replace` modes, full wipe, and `experiments`/`experimentLogs`.
- Updated `/api/ics` and `lib/ics.ts` to export actual resolved solar-adjusted blocks over `?days=1..30` with cross-midnight date handling.
- Expanded Settings with `caffeineCutoffHours`, `dinnerGapTargetMinutes`, `notifyEnabled`, persisted `mutedRules` (`drizzle/0001_muted_rules.sql`), mounted `ChronotypeQuestionnaire`, 14-day `.ics` download, and JSON backup/restore/wipe.
- Updated `/selftest` to verify all 20 schema tables, unified day snapshot assembly, rules wiring, and runtime config status.
- Removed emojis, unicode checkmark/cross symbols, raw Tailwind color overrides, and double-hyphen UI copy across the application.
- Expanded CI workflow (`.github/workflows/ci.yml`) to run `npm run typecheck` and `node --check mcp/sadhana-mcp.mjs`.

### Fixed
- **Next.js 16 localhost proxy gate (`proxy.ts`)**: Fixed HTTP `503` on direct local requests caused by Next.js 16 populating `x-forwarded-host` from `Host` internally, while still failing closed on non-loopback forwarded hosts and client IPs.
- **Forger-99 circadian model (`lib/circadian-model.ts`)**: Fixed photic drive unit scaling (`min^-1` for `B_hat`), clamped outdoor/dim windows within waking hours, applied the `0.97h` `CBTmin` offset, and aligned baseline/perturbed integration windows for exact zero-override delta.
- **MCP concurrency (`mcp/sadhana-mcp.mjs`)**: Serialized JSON-RPC stdio processing, replaced SELECT-then-INSERT with atomic SQLite upserts, and ensured parent directories exist for configured `file:` URLs.
- **Dead advisory rules (`lib/assist.ts`)**: Wired `day_logs`, `caffeine_logs`, and `mutedRules` so `caffeine-late`, `resting-hr`, and `social-jetlag` evaluate against real data.
- **Briefing data (`lib/briefing.ts`)**: Replaced hardcoded `0`/`null` values with `loadDaySnapshot()` facts and removed literal `**` markdown.
- **Sleep duration across midnight (`lib/time.ts`)**: Added `sleepDurationMinutes()` handling pre-midnight, post-midnight (`>1440`), and negative values.
- **Cognitive scoring (`lib/scoring/index.ts`)**: Fixed even-length median and `slowest10` slicing in `scorePvt`, and applied Hautus log-linear correction in `scoreNback`.
- **Literature classification (`lib/literature.ts`)**: Replaced naive substring matching with structured `pubTypes` + word-boundary regexes, descending saved-paper sort, and `SADHANA_CONTACT_EMAIL` support.
- **Puzzle catalog (`data/puzzles.ts`)**: Fixed `ip-05` Roman numeral answer and replaced duplicate `ip-08`.
- **Environment docs (`.env.example`, `docs/operations/environment.md`, `docs/operations/deployment.md`)**: Fixed `DATABASE_URL`/`DATABASE_AUTH_TOKEN` mismatch to `SADHANA_DB_URL`/`SADHANA_DB_AUTH_TOKEN`, documented `SADHANA_CRON_SECRET`, `SADHANA_CONTACT_EMAIL`, `SADHANA_TRUSTED_LOCAL_HOSTS`, HTTP `503` fail-closed behavior, and `npm ci` build steps.
- **Missing CSS utilities (`app/globals.css`)**: Defined `@utility field`, `@utility btn`, and `@utility btn-accent`, eliminating unstyled inputs/buttons across six routes, and cleared Quick Log FAB overlap on `/settings` and scrolled pages.
- **Hardcoded `text-white` contrast gaps**: Replaced with `text-accent-contrast` across Workout Logger, Abhyanga Checklist, and Dual N-Back.
- **Mounted orphaned UI**: Workout Logger (fixed payload to match `workoutInputSchema`), Nourish Loggers, all 5 Practice tools (with guarded auto-logging and `BreathPacer` persistence), and Chronotype Questionnaire.

## [0.1.0] - 2024-09-17

### Added
- Initial Next.js 16 App Router scaffold, Drizzle + libSQL schema (18 tables), NOAA solar equations, muhurta and dosha engines, anchor-based schedule engine, training/practice/nourish/mind-gym/science/insights/briefing foundations, PWA manifest/service worker, and 321 unit tests.
