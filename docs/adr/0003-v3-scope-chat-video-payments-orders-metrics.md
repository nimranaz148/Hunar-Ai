# ADR 0003: v3 scope — chat, video, manual payments, orders and screenshot metrics

- **Status:** Accepted (scope and build order). **Proposed** (admin read-access rule for mentor-mentee chats; needs the owner's explicit approval before phase 2 ships).
- **Date:** 2026-10-31
- **Decider:** Product Owner (Anees), via `docs/prd/v3-handoff-plan.md`

## Context

`docs/prd/PRD.md` lists chat, video, real or manual payments, orders and screenshot metrics as out of
scope for v2. The v3 handoff plan (`docs/prd/v3-handoff-plan.md`) adds all of them, plus an AI post
editor, a computed mentor track record and a mentor verification checklist. `AGENTS.md` forbids
building screens, fields or rules that the source documents do not contain unless a change request
is recorded. This ADR is that record for every v3 phase.

## Decision

`docs/prd/v3-handoff-plan.md` becomes a source document for scope, next to the PRD. Where the two
disagree, the v3 plan wins for the features it names, and the PRD wins for everything else.

Settled decisions, not to be reopened without a written reason:

| Topic | Decision |
| --- | --- |
| Video | Agora RTC, audio first, camera optional, one room per accepted booking, never recorded |
| Chat | One in-house chat system behind a `ChatProvider` interface, also shown inside the video room. Not Agora Chat (Free plan limits and missing report tools) |
| Admin chat | Admin may message any user. Admin reads a mentor-mentee chat only through a report or flag; every read is written to `admin_chat_access_log` and the audit log. **Proposed** until the owner approves it, and it must be stated in Terms and Privacy |
| Post editing | "Ask AI to improve" proposes a change, never overwrites; every accept is a version that can be restored |
| Track record | Upwork-style, computed by the server from platform events; no coins, nothing typed in |
| Verified mentors | A visible per-check checklist; CNIC is checked by hand and never stored |
| Payments | `payment_mode` flag: `demo` or `manual` (receipt upload, admin confirms). "Escrow" is renamed "payment hold". No gateway and no real money held at scale until a legal check |
| Earning | Public shop page, WhatsApp order button, customer-confirmed orders. Only confirmed orders count toward stats |
| Metrics | Screenshot upload with vision extraction; the user confirms every number; every metric has a `source`. Meta API only if the pilot justifies it; scraping never |

Build order is the phase table in the v3 plan (phases 0 to 9), mirrored in `context/build-plan.md`.
A phase starts only after the previous phase's gate is met.

## Consequences

- New tables (all Alembic migrations): `content_item_versions`, `conversations`,
  `conversation_participants`, `messages`, `blocks`, `reports`, `admin_chat_access_log`,
  `mentor_verification_checks`, `payments_ledger`, `session_presence`, `feedback`, `mentor_stats`,
  `founder_stats`, `orders`, `product_images`, `mentorships`, plus new columns on `bookings` and
  `metrics_snapshots`.
- New secrets: `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` (server only).
- Every new feature sits behind a feature flag and ships with an owner-scoping test, a role test and
  a happy-path test.
- Still out of scope: recording, screen sharing, group calls, attachments, voice notes, typing
  indicators, online payment gateways, delivery tracking, inventory, scraping.

## Rejected alternatives

- **Agora Chat or Supabase Realtime for messaging.** Agora Chat's Free plan is capped and lacks
  reporting tools; Supabase Realtime would bypass API authorization. In-house chat over SSE keeps
  the API as the owner of the messages.
- **Coins or self-reported outcomes for mentor reputation.** Easy to game; only server-computed
  events and customer-confirmed orders count.
