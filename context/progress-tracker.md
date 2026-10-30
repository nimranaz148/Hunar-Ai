# Progress Tracker

Update this file after every completed task. Anyone reading it should immediately know what is done, what is in progress, and what is next.

---

## Current Status — v3

**Source:** `docs/prd/v3-handoff-plan.md` (scope: ADR 0003). Phases V0–V9 and tasks 62–117 are in `context/build-plan.md` under "Hunar v3".
**Phase:** V0 — Credibility fixes (code complete, gate pending; branch `feat/v3-phase0-credibility`)
**Done in V0:** 62–77 built with tests; `verify.sh` api, web, contract lanes green.
**Gate still open (by hand):** run `alembic upgrade head` on each database (0016, 0017), click every screen for fake data or console errors, then blank the LLM keys once and confirm the "Template draft (AI unavailable)" badge on validation, plan, outline and posts.
**V1 — AI post editor:** 78–79 built with tests; PostEditor checked live (Gemini): "make it shorter" 152 to 78 chars, and an ask to add "50% off, 1000 happy customers" was refused. Dev DB migrated to 0018.
**V1 gate still open (by hand):** on /content/items/[id] try a chip, Accept, Reject, Edit then accept, and Restore from Version history.
**Next:** V2 — chat, admin inbox, legal (tasks 80–85). Blocked on the owner approving the admin read-access rule (ADR 0003) before it ships.
**Blockers:** Admin chat read-access rule needs owner approval before V2 ships (ADR 0003). OpenRouter free tier (50 requests/day) is exhausted by a few testers: buy credit before any demo.

## v2 Status (frozen)

**Phase:** Phase 5 — Polish + Rehearsal (IN PROGRESS 🚀)
**Last completed:** 59 Contest demo script rehearsal — `docs/demo-script.md` (Task 59 / PRD §0.1, §0.2, §2.1, §22, §23; created authoritative 4-minute timed walkthrough script covering Roman Urdu onboarding F-003, Validator F-006, Human Gate 1 F-008, Launch Plan F-009, 30-day Content Calendar F-011, Today View F-013, Mentor Marketplace F-018/F-019, Metrics & Weekly Coach Gate 3 F-015/F-016/F-017, Super Admin Cohort Funnel D-003, Stalled Interventions F-029, and Agent Run Explorer traces F-033/F-034; includes pre-demo environment checklist, timing matrix, presenter talk-track, and contingency protocols)
**In progress:** 60 Deployment guide & config — test deployment on FastAPI Cloud, Vercel, and Supabase
**Next:** 60 Deployment guide & config — test deployment on FastAPI Cloud, Vercel, and Supabase
**Blockers:** None

---

## Phase 0 — Foundation (25-26 Sep): Repo structure, Docker Compose, Supabase schema, Alembic migrations, auth (register/login/refresh/logout + 3 roles + user creation paths), audit() helper, llm.py (Gemini client), trace processor (agent_steps), live Gemini smoke test (tool call, structured output, one handoff), Super Admin panel (user management, audit viewer, agent explorer, settings)

- [x] 00 Architecture Decision Record + sign-off — write `docs/adr/0001-stack-decision.md` from PRD §3.1 (stack, why, rejected alternatives)
- [x] 01 Repo scaffold — folders per PRD §3.4 (`apps/api`, `apps/web`, `apps/agents`, `infra`, `packages/api-client`), package managers, `.env.example` with empty values
- [x] 02 CI/CD + verification — one workflow per lane (api, web, agents, infra, client) calling `scripts/verify.sh`; secret scan; dependency scan
- [x] 03 Database foundation — PostgreSQL 16 (Supabase free tier) + Alembic; first migration; naming and key conventions from PRD §12.2; migration check in `verify.sh`
- [x] 04 Authentication & authorization — login/refresh/logout, roles and permission matrix from PRD §14.2, enforced in the API
- [x] 05 Audit infrastructure — audit rows for the actions in PRD §14.1, sensitive-field masking, test that each audited action writes a row
- [x] 06 API conventions + contract — versioned base path, error format, OpenAPI, generated client (openapi), drift check in `verify.sh`
- [x] 07 UI foundation — design tokens, layout shell, the mandated form layout (PRD §5.1), reusable grid/form/status components, `context/ui-registry.md` started
- [x] 08 Agent service skeleton — separate service, no database credentials, tool catalog wired to the API with the caller's identity (PRD §36.2-36.4)
- [x] 09 Vertical slice — the smallest end-to-end feature across every layer, to prove the pattern later tasks copy
- [x] 10 Signup — F-001 (Auth; master; P0; roles: public)
- [x] 11 Login — F-002 (Auth; master; P0; roles: public)
- [x] 12 User Management — F-031 (Admin; list; P0; roles: Super Admin)
- [x] 13 Audit Log Viewer — F-032 (Admin; list; P0; roles: Super Admin)
- [x] 14 Agent Run Explorer — F-033 (Admin; list; P0; roles: Super Admin)
- [x] 15 Agent Run Detail (span timeline) — F-034 (Admin; report; P0; roles: Super Admin)
- [x] 16 System Settings — F-035 (Admin; settings; P0; roles: Super Admin)
- [x] 17 Change Password — F-039 (Auth; master; P0; roles: all roles)
- [x] 18 Integration: Gemini API — I-001 (Outbound; HTTPS (OpenAI-compatible))

## Phase 1 — Onboarding agents (27-29 Sep): Orchestrator + Intake + Validator + Pricing + Launch Planner, approval gate (Human Gate 1), plan dashboard, SSE progress streaming, agent progress overlay

- [x] 19 Onboarding Chat — F-003 (Onboarding; transaction; P0; roles: Entrepreneur)
- [x] 20 Business Profile View — F-004 (Business; master; P0; roles: Entrepreneur)
- [x] 21 Product Editor — F-005 (Business; master; P0; roles: Entrepreneur)
- [x] 22 Validation Report View — F-006 (Business; report; P0; roles: Entrepreneur)
- [x] 23 Pricing & Break-even View — F-007 (Business; report; P0; roles: Entrepreneur)
- [x] 24 Plan Approval Gate — F-008 (Onboarding; transaction; P0; roles: Entrepreneur)
- [x] 25 Launch Plan / Tasks — F-009 (Plan; list; P0; roles: Entrepreneur)
- [x] 26 Agent Progress (SSE overlay) — F-042 (System; report; P0; roles: Entrepreneur)

## Phase 2 — Content Engine (30 Sep - 3 Oct): Researcher (Tavily) + Normalizer + Strategist + Writer (4 batches) + Visual Prompt + Content QA, content outline approval (Human Gate 2), content calendar UI, Today View, research report view

- [x] 27 Content Outline Approval — F-010 (Content; transaction; P0; roles: Entrepreneur)
- [x] 28 Content Calendar (month view) — F-011 (Content; list; P0; roles: Entrepreneur)
- [x] 29 Content Item Detail / Editor — F-012 (Content; master; P0; roles: Entrepreneur)
- [x] 30 Today View — F-013 (Content; list; P0; roles: Entrepreneur)
- [x] 31 Research Report View — F-014 (Content; report; P0; roles: Entrepreneur)
- [x] 32 Entrepreneur Home dashboard — D-001 (role: Entrepreneur; KPIs: Tasks completed this week, Posts published, Engagement trend (likes+comments), Revenue this week (PKR))
- [x] 33 Integration: Tavily Search API — I-002 (Outbound; HTTPS REST)

## Phase 3 — Mentor Pro Panel (4-5 Oct): Mentor profile, services CRUD, availability, booking flow (request → accept → complete → review), simulated payment, Mentor Matcher agent, Mentor Brief agent, mentor approval by Super Admin

- [x] 34 Browse Mentor Services — F-018 (Mentor; list; P1; roles: Entrepreneur)
- [x] 35 Book a Service — F-019 (Mentor; transaction; P1; roles: Entrepreneur)
- [x] 36 My Bookings — F-020 (Mentor; list; P1; roles: Entrepreneur)
- [x] 37 Mentor Profile Editor — F-021 (Mentor; master; P1; roles: Mentor)
- [x] 38 Service CRUD — F-022 (Mentor; master; P1; roles: Mentor)
- [x] 39 Availability Editor — F-023 (Mentor; master; P1; roles: Mentor)
- [x] 40 Mentor Dashboard — F-024 (Mentor; list; P1; roles: Mentor)
- [x] 41 Mentee View (brief + progress) — F-025 (Mentor; report; P1; roles: Mentor)
- [x] 42 Earnings View — F-026 (Mentor; report; P1; roles: Mentor)
- [x] 43 Session Notes — F-027 (Mentor; master; P1; roles: Mentor)
- [x] 44 Mentor Approval — F-030 (Program; transaction; P1; roles: Super Admin)
- [x] 45 Mentor Application — F-040 (Auth; master; P1; roles: public)
- [x] 46 Review Form — F-041 (Mentor; master; P1; roles: Entrepreneur)
- [x] 47 Mentor Dashboard dashboard — D-002 (role: Mentor; KPIs: Pending requests, Upcoming sessions this week, Total earnings (simulated), Average rating)

## Phase 4 — Metrics + Coach + Admin (6-7 Oct): Manual metrics entry form, performance charts, Weekly Coach agent (Human Gate 3), Super Admin cohort panel (cohort funnel, stalled list), feature flags, usage stats, notifications inbox

- [x] 48 Metrics Entry Form — F-015 (Metrics; master; P0; roles: Entrepreneur)
- [x] 49 Performance Charts — F-016 (Metrics; report; P1; roles: Entrepreneur)
- [x] 50 Weekly Review Approval — F-017 (Metrics; transaction; P1; roles: Entrepreneur)
- [x] 51 Cohort Dashboard — F-028 (Program; report; P1; roles: Super Admin)
- [x] 52 Stalled List — F-029 (Program; list; P1; roles: Super Admin)
- [x] 53 Feature Flags — F-036 (Admin; settings; P1; roles: Super Admin)
- [x] 54 Usage Stats — F-037 (Admin; report; P1; roles: Super Admin)
- [x] 55 Notifications Inbox — F-038 (System; list; P1; roles: all roles)
- [x] 56 Cohort Dashboard dashboard — D-003 (role: Super Admin; KPIs: Funnel: signed up → plan approved → first post → first order, Stalled count, Active mentors, Bookings this week)
- [x] 57 System Dashboard dashboard — D-004 (role: Super Admin; KPIs: Active users today, Agent runs today (success/fail), Avg agent latency, Error rate, Top 5 users by runs)

## Phase 5 — Polish + Rehearsal (8-9 Oct): Seed data script, demo script rehearsal, bug fixes, README, deployment guide, user manual, final UI polish

- [x] 58 Seed data script — `scripts/seed.py` generating demo accounts, mentors, businesses, calendars and bookings
- [x] 59 Contest demo script rehearsal — end-to-end rehearsal of the 4-minute demo walkthrough
- [ ] 60 Deployment guide & config — test deployment on FastAPI Cloud, Vercel, and Supabase
- [ ] 61 Documentation & polish — final README, user manual, and UI polish


## Decisions Log

_Date — decision — reason. Append only._

- 2026-10-01 — Phase 0 completed and verified. Super Admin panel (Tasks 12-16), Change Password (Task 17), and Gemini 2.5 Flash SDK Integration (Task 18) built and verified with `verify.sh` across all lanes (`api`, `web`, `contract`).
- 2026-10-01 — Task 18 smoke tests verify tool execution, structured output schemas, and multi-agent handoffs using OpenAI Agents SDK with Gemini endpoint.
- 2026-10-01 — Task 19 Onboarding Chat (F-003) built with persistent conversation (`onboarding_messages`), real-time SSE streaming, Gemini-powered Intake Agent with rule fallback, automatic `businesses` and `products` creation upon profile completion, and append-only audit logging (`business.created`).
- 2026-10-05 — Task 34 Browse Mentor Services (F-018) completed. Implemented Alembic migration 0009_mentor_profiles_and_services, MentorProfile and MentorService models, GET /api/v1/services and GET /api/v1/mentors with pagination and search/niche/type filters, generated TypeScript SDK, responsive Next.js marketplace UI with slide-over drawer, and comprehensive acceptance test suite across api, web, and contract lanes.
- 2026-10-06 — Task 35 Book a Service (F-019) completed. Implemented Alembic migration 0010_bookings_and_payments_sim, Booking and PaymentSim models with escrow status machine (requested -> held), POST/GET /api/v1/bookings endpoints with role enforcement and participant scoping, generated BookingsService client SDK, responsive booking checkout UI at /mentors/book with notes and escrow guarantees, and verified across all lanes.
- 2026-10-06 — Task 36 My Bookings (F-020) completed. Implemented PATCH /api/v1/bookings/{id} supporting booking status transitions (cancellation with automatic escrow refund in payments_sim and booking.cancelled audit logging), synced TypeScript SDK, created responsive My Bookings dashboard view at /mentors/bookings with tabs and detail drawer, and verified across all lanes.
- 2026-10-07 — Task 48 Metrics Entry Form (F-015) completed. Implemented Alembic migration 0013_metrics_snapshots, MetricsSnapshot model, metrics logging and progress endpoints with 3-day coaching unlock threshold indicator, append-only `metrics.logged` audit events, generated TypeScript SDK, responsive Next.js MetricsEntryModal and /metrics performance page, and verified with 10 backend + 9 frontend tests across all lanes.
- 2026-10-08 — Task 49 Performance Charts (F-016) completed. Implemented aggregated analytics endpoint GET /api/v1/businesses/{id}/metrics/charts supporting days and platform filters, Recharts integration in Next.js web application, dual-axis revenue & orders chart, engagement activity multi-bar chart, channel share donuts, top performing content cards, and comprehensive test coverage (14 backend tests, 14 web tests, Next.js optimized production build).
- 2026-10-08 — Task 50 Weekly Review Approval (F-017) completed. Implemented Weekly Coach L3 agent with Gemini/deterministic fallback, Gate 3 3-day metrics requirement enforcement, proposal storage in proposals table, approve/reject flows updating draft content items and writing append-only audit logs, generated ProposalsService TypeScript SDK, responsive WeeklyReviewGateModal, and full automated test verification (8 backend tests, 5 web tests).
- 2026-10-08 — Task 51 Cohort Dashboard (F-028 / D-003) completed. Implemented GET /api/v1/admin/cohort/dashboard with conversion funnel (Signed Up → Plan Approved → First Post → First Order), D-003 KPI cards, early-warning stalled businesses detection (>5d no post, >7d no metrics, overdue tasks), program batch filtering, synced TypeScript CohortService SDK, responsive Next.js /admin/cohort dashboard with Recharts visualization, and verified with 5 backend tests + 6 web tests across all lanes.
- 2026-10-09 — Task 52 Stalled List (F-029) completed. Refactored shared stalled detection pipeline in `CohortService`, added paginated directory endpoint `GET /api/v1/admin/cohort/stalled` with reason filter pills and text search, added nudge intervention action `POST /api/v1/admin/cohort/stalled/{business_id}/nudge` logging `admin.business.nudged` audit entries, synced TypeScript SDK, and built responsive Next.js drilldown page at `/admin/cohort/stalled` with diagnostic tags and instant confirmation toasts. Verified with 9 backend tests and 7 frontend tests across all lanes.
- 2026-10-09 — Task 53 Feature Flags (F-036) completed. Implemented Alembic migration `0014_feature_flags_table` and `FeatureFlag` SQLAlchemy model with default seed flags (`weekly_coach_agent`, `mentor_marketplace`, `meta_connect`, `vision_metrics`, `user_registration`), added endpoints `GET /api/v1/admin/feature-flags` and `PATCH /api/v1/admin/feature-flags` with append-only `feature_flag.changed` audit trail logging and public runtime read `GET /api/v1/feature-flags`, generated TypeScript SDK models and services in `@hunar/api-client`, and created responsive Next.js admin interface at `/admin/feature-flags` with search, status filters, and instant switch toggles. Verified with 4 backend + 6 frontend tests.
- 2026-10-09 — Task 54 Usage Stats (F-037 / D-004) completed. Implemented `GET /api/v1/admin/usage` restricted to `super_admin` returning aggregated daily KPIs (distinct active users across audit logs and runs today, total/succeeded/failed agent executions, average runtime duration in seconds, error rate percentage), 24-hour hourly activity buckets (`runs_per_hour`), workflow duration and failure breakdown (`workflows`), and top 5 users leaderboard (`top_users`). Generated TypeScript SDK models and client methods in `@hunar/api-client`, and built responsive Next.js Super Admin view at `/admin/usage` featuring 4 KPI cards, 24-hour Recharts bar chart with stacked status, workflow performance table, and top users leaderboard with direct Agent Explorer links. Verified with 2 backend pytest tests, 4 Vitest web tests, clean lint/typecheck, and optimized Next.js production build.
- 2026-10-09 — Task 55 Notifications Inbox (F-038) completed. Implemented Alembic migration `0015_notifications_table` and SQLAlchemy `Notification` model with bigserial primary key and user-scoping. Added endpoints `GET /api/v1/notifications` (paginated, unread filter), `GET /api/v1/notifications/unread-count` (fast count for top-bar badge), `PATCH /api/v1/notifications/{id}/read` (mark single read), and `POST /api/v1/notifications/read-all` (mark all user notifications read). Generated TypeScript client SDK models and methods in `@hunar/api-client`. Built responsive Next.js `NotificationBell` in `AppShell` header with live badge counter, and full-featured inbox page at `/notifications` with "All" / "Unread" tabs, single-click "Mark all as read", semantic category icons, relative timestamps, and direct deep links. Verified with 2 backend pytest tests, 8 Vitest web tests, clean lint/typecheck, and optimized Next.js production build.
- 2026-10-09 — Task 58 Seed Data Script (PRD §12.5) completed. Implemented `scripts/seed.py` database seeder CLI (`--clean`, `--dry-run`) generating realistic Pakistani market demo data: 1 Super Admin (`admin@hunar.pk`), 1 sample cohort program ("Lahore Batch 1"), 5 verified mentors with realistic niches, services, and availability slots, 20 entrepreneurs across all 4 funnel stages (intake, plan approved, first post, first order) with Pakistani business profiles, products, validation reports, pricing models, launch plans, plan tasks, content calendars, 150 daily content items, research reports, 35 metrics snapshots, simulated bookings, escrow payments, 5-star reviews, in-app notifications, and 5 system feature flags. Verified with 6 unit/integration tests in `tests/test_seed.py`, clean linting, and mypy.
- 2026-10-09 — Task 59 Contest Demo Script Rehearsal (PRD §0.1, §0.2, §2.1, §22, §23) completed. Authored `docs/demo-script.md` containing the definitive, timed 4-minute contest demonstration walkthrough (240s) for contest judges. Structures presentation into 5 sequential acts: Act 1 Problem Hook & Roman Urdu Onboarding Chat (`F-001`, `F-003`, `F-006`), Act 2 Human Gate 1, Unit Economics & 30-Day Launch Roadmap (`F-007`, `F-008`, `F-009`), Act 3 Content Engine, Today View & Mentor Marketplace (`F-011`, `F-013`, `F-018`, `F-019`), Act 4 Daily Metrics Analytics & Weekly Coach Growth Loop (`F-015`, `F-016`, `F-017`, `F-038`), and Act 5 Super Admin Cohort Funnel, Stalled Interventions & Agent Span Tracing (`D-003`, `D-004`, `F-029`, `F-033`, `F-034`). Includes pre-demo environment checklist, timing matrix, presenter talk-track, and fallback contingencies.

- 2026-10-21 — Web redesign (ADR 0002, branch `ui-ux-devamp`). New flat purple/pink design system, rebuilt landing page (GSAP/ScrollTrigger/Lenis chapters, reduced-motion and mobile fallbacks), dashboard shell (grouped sidebar, Ctrl+K search, floating top bar), new `StatCard`/`DataGrid`/`FilterChips`/`PageHeader`, rebuilt `/dashboard` overview, restyled auth pages. **Repo health fixes found on the way:** `apps/web/lib/` had never been committed because the root `.gitignore` rule `lib/` swallowed it (rebuilt `api`, `format`, `permissions`, `utils`, `schemas/*` from call sites and tests, and added `!apps/web/lib/`); vitest lacked `matchMedia` (polyfilled in `vitest.setup.ts`); Tailwind v4 compiled `text-[var(--text-*)]` to a colour (590 occurrences replaced with `text-*`); `pnpm-lock.yaml` re-synced to `package.json`. 184/184 web tests pass. Not built, needs PRD change request: LinkedIn connection, per-agent pages, Learning, Messages (landing shows LinkedIn as "Coming soon"). Placeholders to replace are listed in `docs/design/content-todo.md`; hero artwork prompts in `docs/design/hero-prompts.md`.

- 2026-10-31 — v3 adopted (ADR 0003, `docs/prd/v3-handoff-plan.md`); phases V0–V9 added to the build plan as tasks 62–117.
- 2026-10-31 — V0: every agent call goes through `run_agent`/`run_traced`, which opens an SDK trace with the run's id and saves its spans to `agent_steps`; the SDK's default OpenAI exporter is replaced. `generated_by` ("ai"/"template") is decided per run: template if any fallback branch ran or no LLM call was answered; content posts are labelled per post.
- 2026-10-31 — V0: the daily budget (PRD §36.18, default 5, Super Admin setting) counts only runs she starts on purpose: validation, pricing, launch_plan, content_strategy, content_writing, weekly_review, guide, post_editor. Onboarding chat turns, outline research and mentor briefs are not counted. Super Admin is exempt. The day resets at midnight Asia/Karachi. Kill switch is now read from the settings table, so it survives restarts.
- 2026-10-31 — V0: flags enforced on the API: `mentor_marketplace` (browse services, create booking), `weekly_coach_agent` (trigger review), `user_registration` (sign-up). A flag with no row counts as on.

- 2026-10-31 — V1: PostEditor proposes, never saves. Accept stores a `content_item_versions` row (the first accept also keeps the original), Restore adds a new version rather than deleting. Behind flag `ai_post_editor` (on), metered as `post_editor`. Output types must be strict-schema models: a `dict` field made every live call fall back to the template.

## Open Questions

_From PRD §0.4. Resolve or escalate before the task that depends on it._

- Q-001 Real payment integration timing and provider selection (blocks §36+ (Phase 6+))
- Q-002 Exact Gemini API quota limits on free tier and fallback strategy (blocks §36, P0)
- Q-003 Tavily free tier (1000 searches/month) sufficient for content research at scale? (blocks §36, P2)
- [RESOLVED 2026-10-01] Q-004 Handoff behavior with Gemini via OpenAI compatibility endpoint: OpenAI Agents SDK `handoffs` parameter correctly transfers execution context between agents with specialized instructions while `DbTraceProcessor` records continuous spans in `agent_steps`.
