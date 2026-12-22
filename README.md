<p align="center">
  <img src="docs/images/hero-banner.png" alt="Sadhana: Dinacharya OS" width="480" />
</p>

<p align="center">
  <strong>Sunrise-anchored daily routine tracker (Dinacharya OS)</strong><br/>
  Turn an Ayurvedic day into a living, tracked, evidence-tiered system. Zero LLM inside the app.
</p>

<p align="center">
  <a href="https://github.com/pavan-io-labs/sadhana/actions/workflows/ci.yml"><img src="https://github.com/pavan-io-labs/sadhana/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://sadhana-os.cloud.run"><img src="https://img.shields.io/badge/Live_Demo-sadhana--os.cloud.run-6c9a8b.svg" alt="Live Demo" /></a>
  <a href="https://github.com/pavan-io-labs/sadhana/releases/tag/v0.2.0"><img src="https://img.shields.io/badge/Release-v0.2.0-7c86a8.svg" alt="Release: v0.2.0" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-6c9a8b.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-5f7f9e.svg" alt="TypeScript: strict" />
  <img src="https://img.shields.io/badge/Tests-347_passing-6b9a72.svg" alt="Tests: 347 passing" />
  <img src="https://img.shields.io/badge/Next.js-16.5-262930.svg" alt="Next.js 16.5" />
</p>

---

## What It Does

- **Sunrise-anchored, not clock-anchored.** Brahma Muhurta shifts roughly 2 hours across latitudes and seasons. Sadhana computes sunrise, sunset, solar noon, and muhurta windows locally using NOAA solar equations and re-times your routine automatically.
- **Closed-loop circadian modeling.** Includes an interactive Forger-Jewett-Kronauer (1999) Circadian Phase Twin (DLMO and CBTmin projection) and a pharmacokinetic caffeine half-life arc directly inside the 24-hour Day Ring.
- **Tracked and testable.** Log sleep, resting HR, energy, meals, caffeine, hydration, workouts, practices, and 7 cognitive Mind Gym modules, then evaluate hypotheses in counterbalanced N-of-1 ABBA crossover experiments with exact sign-flip permutation tests.
- **Self-explaining and honest.** Every block links to curated evidence cards tiered from Strong to Traditional-only, with Europe PMC + Crossref literature search, saved-paper notes, and card field notes.
- **Deterministic and local-first.** Rules engine advisories, daily Briefing prose, Quick Log parsing (`Cmd+K`), and schedule recovery (Reset from now, Minimum Viable Day) run with zero LLM calls and full SQLite ownership. An optional standalone stdio MCP server (`npm run mcp`) lets external AI clients read and write the same database without adding LLM dependencies to the web app (ADR-002).

---

## Screenshots

<p align="center">
  <img src="docs/images/today-dark.png" alt="Sadhana Today view (Mineral Almanac dark mode)" width="820" />
</p>

<p align="center">
  <img src="docs/images/features-overview.png" alt="Sadhana Features Overview" width="420" />
  <img src="docs/images/architecture.png" alt="Sadhana Architecture" width="380" />
</p>

---

## Views & Capabilities

| View | Route | Purpose |
| --- | --- | --- |
| **Today** | `/` | 24h Day Ring with caffeine decay arc, live dosha accent, Circadian Phase Twin sliders, check-in drawer, Focus Runner, Reset/MVD recovery |
| **Timeline** | `/timeline` | Anchor-based schedule editor (`sunrise`, `sunset`, `wake`, `bedtime`, `solarNoon`, `brahmaMuhurta`, `clock`) with 4 presets and conflict detection |
| **Train** | `/train` | Track A (Gentle) and Track B (Hardcore), progressive overload, deload detection, interactive workout logger |
| **Practice** | `/practice` | Meditation timer, 6-technique breath pacer, Yoga Nidra (NSDR), Surya Namaskar counter, Abhyanga checklist |
| **Nourish** | `/nourish` | Meals, caffeine cutoff and active-mg readout, hydration gauge, editable time inputs, delete controls |
| **Mind Gym** | `/mindgym` | 7 playable modules: PVT (1m / 3m PVT-B), Stroop, Dual N-Back, Go/No-Go, Digit Span, Corsi Blocks, Insight & Reframe |
| **Science** | `/science` | ~40 curated evidence cards with field notes (`/science/[id]`), Europe PMC + Crossref search (`/science/search`), saved library (`/science/library`) |
| **Insights** | `/insights` | Recharts Sleep vs PVT scatter with linear regression and Pearson `r`, 90-day adherence heatmap, trend charts, forgiving streaks |
| **Experiments** | `/experiments` | N-of-1 ABBA crossover trials, exact/seeded permutation tests, today's metric autofill, observation ledger, lifecycle controls |
| **Briefing** | `/briefing` | Morning and evening composed prose backed by unified `loadDaySnapshot()` facts (zero LLM) |
| **Settings** | `/settings` | Location, muhurta mode, timing guardrails, muted rules, rMEQ chronotype questionnaire, 14-day `.ics`, JSON export/import/wipe |
| **Self-Test** | `/selftest` | In-app runtime diagnostics verifying all 20 SQLite tables, snapshot assembly, rules, solar math, and config status |

---

## Architecture & Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, React 19) |
| Language | TypeScript (`strict`) |
| Styling | Tailwind CSS v4 (Mineral Almanac OKLCH token system, dark + warm-paper light mode) |
| Database | SQLite / libSQL via `@libsql/client` + Drizzle ORM (20 tables, 3 migrations) |
| Validation | Zod v4 on API boundaries |
| Client Cache | TanStack Query v5 |
| Visualization | Recharts v3 + custom SVG Day Ring and Forger-99 waveform |
| Push & Auth | `web-push` (VAPID) + HMAC-SHA256 Web Crypto session cookies |
| Local MCP | Standalone Node.js stdio JSON-RPC 2.0 server (`mcp/sadhana-mcp.mjs`) |
| Tests | Vitest 3.2 (16 files, 347 unit tests) |

### Key Design Decisions

| Decision | Record |
| --- | --- |
| SQLite over PostgreSQL | [ADR-001](docs/decisions/001-sqlite-over-postgres.md) |
| No LLM in-app | [ADR-002](docs/decisions/002-no-llm-in-app.md) |
| Anchor-based scheduling | [ADR-003](docs/decisions/003-anchor-based-scheduling.md) |
| Proxy auth gate | [ADR-004](docs/decisions/004-proxy-auth-gate.md) |
| Evidence tiering | [ADR-005](docs/decisions/005-evidence-tiering.md) |

---

## Quick Start

```bash
git clone https://github.com/pavan-io-labs/sadhana.git
cd sadhana
npm ci
cp .env.example .env.local    # Optional for local loopback dev
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. First-run onboarding configures your city, wake offset, sleep target, and training track.

### Optional Local MCP Server

```bash
npm run mcp
```

Exposes `get_settings`, `get_day_log`, `list_recent_logs`, `log_check_in`, `log_caffeine`, `log_hydration`, and `list_experiments` over stdio against `SADHANA_DB_URL` (default `file:.data/sadhana.db`). See [docs/integrations.md](docs/integrations.md).

---

## Evidence System

Every recommendation carries an honest evidence tier:

| Tier | Meaning |
| --- | --- |
| **Strong** | Multiple RCTs, meta-analyses, or systematic reviews |
| **Moderate** | Some RCTs or consistent observational data |
| **Weak** | Limited studies, small samples, or inconsistent results |
| **Traditional** | Practiced for centuries; limited modern clinical evidence |

---

## Live Demo & Deployment Architecture

**Live Demo:** https://sadhana-os.cloud.run (default Cloud Run URL: https://sadhana-9976403899.asia-southeast1.run.app, hosted on Google Cloud Run Starter Tier, `$0/month`, HTTPS). Note: the public demo runs with `SADHANA_DEMO_MODE=true` and ephemeral `/tmp/sadhana.db` storage, so data resets when the container restarts.

For your own persistent instance (`$0/month`):

- **App:** Vercel Hobby or Google Cloud Run (HTTPS, CI/CD)
- **Database:** Turso Starter (`$0/month`, libSQL over HTTPS via `SADHANA_DB_URL` and `SADHANA_DB_AUTH_TOKEN`)
- **Auth:** Set `SADHANA_PASSCODE` (non-loopback hosts fail closed with HTTP `503` when unset)
- **Optional Cron Push:** Schedule `POST /api/cron/notify` with `x-cron-secret: $SADHANA_CRON_SECRET`

Because Sadhana uses Next.js App Router server routes and SQLite/libSQL storage, static-only hosts like GitHub Pages cannot run its API routes or database. See [docs/operations/deployment.md](docs/operations/deployment.md) and [docs/operations/environment.md](docs/operations/environment.md).

---

## Quality Checks

```bash
npm run typecheck             # next typegen && tsc --noEmit
npm run lint                  # ESLint (0 errors, 0 warnings)
node --check mcp/sadhana-mcp.mjs
npm run test                  # 347 unit tests across 16 files
npm run verify                # Runs typecheck + lint + test
npm run build                 # Production build (58 dynamic routes)
```

---

## Documentation

- [Design System: Mineral Almanac](docs/design-system.md)
- [Architecture Overview](docs/architecture/overview.md)
- [Data Model](docs/architecture/data-model.md)
- [Schedule Engine](docs/architecture/schedule-engine.md)
- [Getting Started](docs/getting-started.md)
- [Deployment](docs/operations/deployment.md)
- [Environment Variables](docs/operations/environment.md)
- [Integrations & MCP](docs/integrations.md)
- [Security](docs/security.md)
- [Testing](docs/testing.md)
- [Changelog](CHANGELOG.md)

---

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Licensed under [MIT](LICENSE).
