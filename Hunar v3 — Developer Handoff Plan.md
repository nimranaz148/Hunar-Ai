# Hunar v3 — Developer Handoff Plan

Oct 31, 2026 · @Mohummad Anees

This plan turns every request from our discussions into ordered, self-contained developer prompts: chat, Agora video, admin inbox, AI post editor, track record, verification, payments, orders and metrics. It builds on the Hunar v2 current-state overview. Phases 0 to 4 are enough for a real pilot; phases 6 to 8 should be tuned with pilot data.

## Decisions already made

These are settled. The developer should not reopen them without a written reason.

| Topic | Decision | Note |
| --- | --- | --- |
| Video | Agora RTC, audio first, camera optional, one room per accepted booking | Free tier is 10,000 participant-minutes a month on legacy accounts; verify the account's billing model |
| Chat | One in-house chat system, also shown as a side panel inside the video room | See the Agora Chat note below |
| Admin chat | Admin can message any user; admin reads a mentor-mentee chat only if reported or flagged, and every read is audited | Must be stated in Terms and Privacy |
| Post editing | Every post gets an "Ask AI to improve" box with before/after, accept/reject and undo | Counts toward the daily agent limit |
| Track record | Upwork-style computed history (sessions, mentees, rating), no coins | Server-computed only, never typed in |
| Verified mentors | Admin approves against a visible checklist; data is structured | Every decision audited |
| Payments | Demo mode plus manual pilot mode (receipt upload, admin confirms); rename "escrow" to "payment hold" | No gateway yet |
| Earning | Shop page, WhatsApp order button, customer-confirmed orders | Only confirmed orders count toward stats |
| Metrics | Screenshot upload with vision extraction now; Meta API later | User must confirm numbers; source field on every metric |
| Scope control | Pilot with 5 to 10 women after phase 4 | Later phases are tuned from pilot data |

**Agora Chat note.** Agora's own chat product has a Free plan limited to 500 monthly active users, and the next plan costs $349 a month ([Agora pricing](https://docs.agora.io/en/realtime-media/im/reference/pricing)). A third-party comparison also reports a 50-connection cap and 7-day message retention on Free; I did not confirm those two on Agora's own pages. Reported-message tools are listed as unavailable on Free. Admin support chat, broadcasts, audited moderation access and booking-scoped rules are also easier to enforce when the API owns the messages. So build chat in-house behind a `ChatProvider` interface. Agora Chat can be swapped in later without touching the screens.

## Phase order

Build in this order. Do not start a phase before the previous gate is met. Effort figures are my rough relative estimates for one developer using AI coding help, not promises.

| Phase | Scope | Rough effort | Gate before the next phase |
| --- | --- | --- | --- |
| 0 | Credibility fixes | 2 to 3 days | Every item in the phase 0 checklist verified by hand |
| 1 | AI post editor with versions | 1 to 2 days | Edit, accept, reject and undo work on real LLM output |
| 2 | Unified chat, notifications, admin inbox, report/block, Terms and Privacy | 6 to 8 days | Two users chat live; a report reaches admin; unread counts correct |
| 3 | Mentor verification checklist, manual payment mode, meeting-link fallback | 3 to 4 days | A full booking completes end to end in manual mode |
| 4 | Agora rooms, in-room chat panel, verified minutes, reminders, session summary | 5 to 6 days | Two real phones complete a 10-minute audio session on mobile data |
| 5 | Pilot with 5 to 10 women and 2 to 3 mentors | 2 to 3 weeks of watching | At least 15 completed sessions and written feedback |
| 6 | Track record and tiers | 3 to 4 days | Thresholds retuned from pilot numbers |
| 7 | Shop page, WhatsApp order, customer-confirmed orders | 4 to 5 days | At least 10 customer-confirmed orders from pilot users |
| 8 | Screenshot metrics; Meta API only if justified | 3 to 4 days | Extraction accuracy measured on 30 real screenshots |
| 9 | AI quality, Urdu UI toggle, voice input, mobile pass | 4 to 5 days | Eval set passes; every screen usable at 375 px width |

## Rules for the developer

These apply to every phase. They come from the project's AGENTS.md and the v2 overview.

1. The API owns all business logic and data. The web only decides what to show.
2. Every route enforces a role. Every query is scoped to the owner or the participants.
3. Every schema change is an Alembic migration. Fix the 32-character revision-ID limit first (see phase 0).
4. Validate all input: Pydantic on the API, Zod on the web. Regenerate `packages/api-client` and keep the CI drift check green.
5. Every important action writes to the append-only audit log.
6. Every new agent has a rule-based fallback and is traced in `agent_steps`.
7. Every new feature sits behind a feature flag and has an owner-scoping test, a role test and a happy-path test.
8. No real money, no recording and no storage of ID images in this plan. If a phase seems to need one, stop and ask.
9. Do not add new screens without a mobile layout at 375 px width. Most users will be on phones.
10. Update `docs/adr/` with an ADR 0003 before phase 2, because chat, video, orders and screenshot metrics change the PRD's out-of-scope list.

For each phase, work in this loop: write the migration and models, then the API with tests, regenerate the client, then the screens, then run `bash scripts/verify.sh` and walk the acceptance checklist by hand. Report what passed and what did not.

## Phase 0 prompt: credibility fixes

**Goal.** Remove everything a reviewer can attack in five minutes, before adding features.

**Build these, in order:**

1. Fix Alembic revision IDs 0007 and 0009 so a fresh Postgres migrates cleanly without manually widening `alembic_version.version_num`. Add a CI step that migrates an empty database.
2. `/admin/audit`: delete the hard-coded sample rows. On any failure show an error card with Retry. The CSV export must export server data only, never whatever is on screen.
3. Label template content. When an agent falls back to rules, store `generated_by: "template"` on the record and show a visible badge "Template draft (AI unavailable)" on validation, plan, outline and posts. Add a "Regenerate with AI" button.
4. Replace "Escrow", "Escrow Ledger" and "Raast / Direct Bank Active" with "Payment hold", "Payment Ledger" and a "Demo payment" badge, until real payments exist.
5. Define "verified mentor" in the UI: show the exact checks passed (the full checklist arrives in phase 3). Until then, change the wording to "Approved by Hunar admin".
6. Landing page: change "Twelve agents. One team." to a true statement, and describe the system as specialist agents plus one orchestrator, not a debating team. Update the card count to match.
7. Remove internal IDs from the UI (D-001, F-006, "PRD §36.12" and similar). Keep them in code comments only.
8. Fix the confidence label: show "Confidence: 35% (low)" with a colour scale, never "35% High Confidence".
9. Sidebar: highlight only the exact active item. Fix `/mentor/mentees` and `/mentor/earnings` so they render inside the shell.
10. Expired session: on a 401, clear state and redirect to `/login?next=...`. Never show "Unauthorized" next to "No business profile found".
11. Pricing: if a product has no cost data, show a warning and hide the margin instead of showing 100 percent.
12. Notifications: create a `notify(user_id, kind, title, body, link)` service and call it for booking requested, accepted, declined, cancelled, completed and for plan, outline and weekly-review gates ready.
13. Replace the hard-coded `http://localhost:8000` fallback with a startup error when `NEXT_PUBLIC_API_URL` is missing.
14. Enforce feature flags and the per-user daily agent limit on the API, and add tests. Add a clear "daily limit reached" message in the UI.
15. Admin Agent Explorer: trace every agent run, not only onboarding and the Guide.
16. Check every database seeded earlier (including Supabase) for the old `cost_pkr` key and migrate it.

**Acceptance.** `bash scripts/verify.sh` passes. A reviewer clicking through every screen finds no fake data, no unexplained label and no console error. Kill the LLM keys once and confirm every template badge appears.

## Phase 1 prompt: AI post editor

**Goal.** She can improve any single post by typing an instruction, and nothing is ever overwritten silently.

**Where.** `/content/items/[id]`, `/content/today`, and the preview panel on the calendar.

**Build:**

1. A box "Ask AI to improve this post" with free text and quick chips: Shorter, More urgent, Friendlier, More Roman Urdu, Change CTA, New hashtags, New image prompt.
2. New endpoint `POST /content/items/{id}/ai-edit` with body `{instruction, fields?}`. It returns a proposal, not a saved change: `{before, after, qa_notes, version_id}`.
3. New agent `PostEditor`. Context passed in: the post, her business profile, the pillar and weekly theme from the approved outline, brand tone, languages, and the instruction. It must keep the post's format and pillar unless told otherwise.
4. Run the result through the existing Content QA agent: no invented prices, no medical or income claims, no guaranteed results. Show QA notes if anything was changed.
5. UI shows before and after side by side, highlighting changed text, with `Accept`, `Reject` and `Edit then accept`. Accept writes the post.
6. Table `content_item_versions(id, content_item_id, fields_json, source ['user'|'ai'|'qa'], instruction, created_by, created_at)`. Every accept creates a version. Add a Version history drawer with `Restore`.
7. Rate limit: counts toward the daily agent limit. Show remaining runs. Add a rule-based fallback that does simple edits (shorten, swap CTA) and labels itself as a template edit.
8. Trace the run in `agent_steps` and write an audit row `content.ai_edit.accepted`.

**Later, not now.** "Apply to the whole week" (for example add an Eid offer to days 12 to 18). Build only after the single-post version is stable.

**Acceptance.** Instruction "make it shorter" returns a shorter caption with the same hook intent. Reject leaves the post unchanged. Restore returns an older version. An entrepreneur cannot edit another's post (test). Hitting the daily limit shows a clear message.

## Phase 2 prompt: unified chat, notifications, admin inbox, legal pages

**Goal.** One messaging system that serves mentor-mentee chat, admin support chat and admin announcements, with safety controls from day one.

**Write ADR 0003 first** (chat, video, orders, screenshot metrics, manual payments), because they change the PRD's out-of-scope list.

**Conversation types**

| Type | Participants | Opens when | Closes |
| --- | --- | --- | --- |
| `booking` | Mentor and mentee of one booking | Booking is accepted | Read-only 14 days after the session |
| `support` | Admin and one user | Either side starts it | Admin marks resolved; user can reopen |
| `announcement` | Admin to a cohort, a role or everyone | Admin sends | One-way, no replies |

Mentors cannot message anyone they have no accepted booking with. This is the main safety rule.

**Data model.** `conversations(id, type, booking_id?, status, created_at)`, `conversation_participants(conversation_id, user_id, last_read_message_id, muted)`, `messages(id, conversation_id, sender_id, body, kind ['text'|'system'], created_at, deleted_at)`, `blocks(blocker_id, blocked_id)`, `reports(id, reporter_id, message_id?, conversation_id, reason, status, resolved_by, created_at)`, `admin_chat_access_log(id, admin_id, conversation_id, reason, report_id?, created_at)`.

**API.** List conversations with unread counts; get messages with cursor paging; `POST` a message; mark read; `GET /conversations/{id}/stream` over SSE for live delivery; block and unblock; report a message. Use SSE for receiving and normal POST for sending, matching the existing onboarding stream and cookie auth. In-memory pub/sub is fine for the pilot, with a clear note to move to Redis before running more than one API instance. Do not use Supabase Realtime directly, because it would bypass API authorization.

**Safety rules**

- Rate limit: 20 messages a minute per user; body max 2,000 characters.
- Before a booking is paid or confirmed, mask phone numbers and links in messages, and show an honest line: "Kept inside Hunar so payment protection and refunds apply." After confirmation, allow them.
- Report and Block on every message and conversation. A block ends the conversation for that pair.
- Admin can read a `booking` conversation only through a report or a flag. Each read writes `admin_chat_access_log` and an audit row, and the UI tells the admin the access is logged.
- Admin support chat and broadcasts are unrestricted.

**Admin screens.** `/admin/inbox`: list of support conversations with status, assignee and unread; reply box. `/admin/reports`: open reports, a read-the-conversation button that logs access, and actions (warn, suspend user, dismiss). `/admin/broadcast`: write a message and choose cohort, role or everyone; sends an `announcement` plus a notification.

**User screens.** `/messages` inbox for all roles with unread badge in the shell, a thread view, a "Contact Hunar support" button on every role's sidebar, and a Chat button on every accepted booking card. Mobile layout first.

**Notifications.** Use the phase 0 `notify` service for new message (batched, at most one per conversation per five minutes), report received, report resolved and broadcast.

**Legal.** Add `/terms` and `/privacy` pages written with plain statements covering: chat is private except reported chats, which admins may read with logging; sessions are not recorded; how to delete an account and its data. Link from the footer and signup. Add account deletion or export request. Have a lawyer review before launch.

**Do not build yet.** Typing indicators, read receipts, message editing, attachments, voice notes, group chats.

**Provider interface.** Put messaging behind a `ChatProvider` interface (send, list, stream, mark read) so Agora Chat or another provider could replace the in-house one later.

**Acceptance.** Two browsers chat live with correct unread counts. A mentor with no accepted booking cannot start a chat (test). A masked phone number shows before payment. A report appears in the admin queue, and reading it creates an access-log row. Announcement reaches every user in a chosen cohort.

## Phase 3 prompt: mentor verification, manual payments, meeting fallback

**Goal.** "Verified" means specific, visible checks. Payments are honest in demo mode and workable in manual pilot mode. A booking never fails because video is down.

**A. Mentor verification**

1. Extend the mentor profile with structured fields: years of experience, niches, languages, a "what you will walk away with" line, a 60-second intro video link, and proof links (her own business page, portfolio, references).
2. New table `mentor_verification_checks(mentor_id, check_key, status ['pending'|'passed'|'failed'], note, checked_by, checked_at)`. Keys: `email_verified`, `identity_checked`, `experience_reviewed`, `intro_video_reviewed`, `trial_session_passed` (optional).
3. Admin approval screen shows this checklist with a note per check. Approve is disabled until the required checks pass. Every change writes an audit row.
4. Identity: the admin checks the CNIC manually. Do not store the image. Store only that the check passed, who did it and when.
5. Public mentor card and profile list the exact checks passed. Remove the generic tick.

**B. Payments, two modes behind a flag `payment_mode`**

- `demo`: auto-confirms, labelled "Demo payment" everywhere.
- `manual`: booking requested, then payment instructions (Easypaisa, JazzCash or bank account details set by admin), then she uploads a receipt screenshot, then an admin screen `/admin/payments` confirms or rejects it, then status `held`. After the session is completed, status `released` and the admin marks the mentor payout as paid with a reference number.
- Ledger table `payments_ledger(id, booking_id, kind ['charge'|'refund'|'payout'], amount_pkr, fee_pkr default 0, reference, status, created_by, created_at)`. The fee column exists now, set to 0.
- Written refund rule shown at checkout: full refund if the mentor declines or does not show; no refund after the session is delivered unless admin decides.
- Rename every "escrow" label to "payment hold". Store receipts privately (signed URLs, owner and admin only).
- Do not hold real customer money at scale without a legal check on whether it is a regulated activity in Pakistan. The manual pilot is the safe interim.

**C. Meeting-link fallback**

Add `meeting_url` and `phone_contact` fields on a booking, editable by the mentor after acceptance and shown to the mentee only. Phase 4 adds in-app rooms; this field stays as the fallback when video fails.

**Acceptance.** An unverified mentor cannot be approved. A booking completes in manual mode: request, receipt upload, admin confirm, session, notes, payout marked. A mentee never sees another mentee's receipt (test). Receipts are not publicly accessible by URL.

## Phase 4 prompt: Agora rooms, in-room chat, verified minutes

**Goal.** A mentor and mentee meet inside Hunar by audio or video, chat beside the call, and the platform records verified session minutes.

**Build:**

1. Agora RTC Web SDK. Add `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` as server secrets. The certificate never reaches the browser.
2. Endpoint `POST /bookings/{id}/room/token`. It returns a short-lived token only to that booking's mentor or mentee, only when the booking is `accepted` or `scheduled`, and only inside the join window: 10 minutes before the slot to 15 minutes after its end. Channel name is derived from the booking ID. Token lifetime equals the remaining slot plus a small buffer.
3. Room page `/sessions/[bookingId]`. Audio on by default, camera off by default and optional, mute and leave buttons, a connection-quality indicator, and a visible "Not recorded" label. Mobile-first layout.
4. **In-room chat.** The same `booking` conversation from phase 2 appears as a side panel, a drawer on mobile. Do not add a second chat system and do not use Agora's chat product.
5. Table `session_presence(id, booking_id, user_id, joined_at, left_at, source ['client'|'webhook'])`. Log join and leave from the server when the token is issued and from client events. If the account supports Agora webhooks, use them as the trusted source; verify this in the console. Compute `verified_minutes` as the overlap time when both were present.
6. A session counts as delivered only when both sides were present for at least 50 percent of the booked time. Otherwise show a no-show flag and let admin decide the payment outcome.
7. Fallback: if the SDK fails to connect after two attempts, show the booking's `meeting_url` and a "Report a problem" button.
8. Budget guard: an admin card showing estimated Agora minutes used this month, with a warning at 70 percent of the free allowance. Mark it as an estimate; verify actual billing in the Agora console. Chat and Signaling SDKs are not part of the free minutes, and the free allowance depends on the account's billing model.
9. **Reminders.** Notification and in-app banner 24 hours and 15 minutes before a session, to both sides.
10. **Session summary agent.** After the mentor saves session notes, an agent turns them into 3 to 5 action items for the entrepreneur. She can add them to her launch plan as tasks with one click. Rule-based fallback if the LLM is unavailable.

**Do not build yet.** Recording, screen sharing, group classes, live broadcasts. Any of these needs a cost budget, consent flow and moderation plan first.

**Acceptance.** Two real phones on mobile data hold a 10-minute audio session. A third user cannot get a token for that booking (test). Tokens fail outside the join window (test). Verified minutes appear on both sides. Chat works inside the room. Unplugging the SDK shows the meeting-link fallback.

## Phase 5 prompt: pilot instrumentation

**Goal.** Run 5 to 10 real women and 2 to 3 real mentors for 2 to 3 weeks and learn what to build next. This phase is mostly watching, with a little code.

**Build:**

1. Hide demo-seeded mentors and entrepreneurs from pilot users, or label them "Demo data". Use a separate pilot cohort with its own invite code.
2. Admin pilot dashboard: signed up, plan approved, first post marked posted, first session booked, first session completed, messages sent, support chats opened, error count. Reuse the cohort funnel screen.
3. A one-tap feedback prompt after each session and after day 7 ("Was this useful? What is missing?"), stored in `feedback(id, user_id, context, rating, text, created_at)`.
4. Error reporting (for example Sentry) on web and API, so pilot failures are seen the same day.
5. A short written pilot protocol: who the pilot users are, how they are chosen, what is promised, how to contact support, and how to stop the pilot.

**North star to measure.** Number of women with a first customer-confirmed order within 30 days of plan approval. Before phase 7 this cannot be measured, so track first post and first session as proxies.

**Gate.** At least 15 completed sessions and written feedback from at least 5 users. Use the findings to retune phases 6 to 9.

## Phase 6 prompt: track record and tiers

**Goal.** Give mentors an Upwork-style history of verified work, and give entrepreneurs a founder record. All numbers are computed by the server from platform events. Nothing is typed in, and there are no coins.

**Mentor profile stats**

| Stat | Source |
| --- | --- |
| Sessions completed, total verified minutes | `session_presence` overlap from phase 4 |
| Unique mentees helped | Distinct mentees with completed bookings |
| Repeat-mentee rate | Same mentee booking again |
| Rating | Reviews from completed sessions only |
| Response time, on-time rate, no-show and cancel rate | Booking and chat events |
| Member since | Account creation date |

**Tiers.** These thresholds are starting guesses. Retune them from pilot data before launch, and keep them in settings, not code.

| Tier | Sessions | Unique mentees | Rating | Other |
| --- | --- | --- | --- | --- |
| Rising | 3 | 2 | 4.0 or more | none |
| Trusted | 10 | 6 | 4.5 or more | No-shows under 5 percent |
| Top | 30 | 15 | 4.7 or more | Repeat rate 20 percent or more |

**Anti-gaming rules**

- A review is allowed only for a delivered session (both sides present for at least 50 percent of the time).
- Count unique mentees, not sessions.
- Admin flag for suspicious patterns: same email domain, same device or IP, a burst of five-star reviews, repeated bookings with no chat.
- Demo mentors show a "Demo data" label and cannot earn tiers.
- Do not credit mentors for the mentee's self-reported business results. Outcome-based credit waits for customer-confirmed orders from phase 7.

**Founder record (entrepreneur).** Plan approved, posts published, active-day streak, sessions attended, and, after phase 7, customer-confirmed orders. She can choose to show it to a mentor she has booked. No public leaderboard.

**Build.** A nightly job that recomputes stats into `mentor_stats` and `founder_stats`; a profile section on the mentor card and detail view; a tier badge; an admin override with audit; explain on screen how each number is computed.

**Acceptance.** Stats match a hand count on seeded test data. A review cannot be left without a delivered session (test). Changing thresholds in settings changes tiers after the next job run. Tier changes write an audit row and send a notification.

## Phase 7 prompt: shop page, WhatsApp orders, confirmed orders

**Goal.** She can earn through Hunar, and the platform gets verified outcomes. Do not compete with Daraz or Instagram shops. Work with how her customers already buy: over WhatsApp.

**Build:**

1. Public shop page `/s/[slug]` generated from her business and products: name, photos, prices, description, and an "Order on WhatsApp" button that opens `wa.me` with a prefilled message naming the product. Her phone number is shown only if she opts in; the button works without exposing it where possible. Feature flag `shop_pages`. Add `noindex` by default, with an opt-in to be searchable.
2. Product photo upload (size limit, image type check, private bucket with public read for shop images only).
3. Order log `/orders`: she adds an order in one tap (product, quantity, amount, customer name or nickname, status `inquiry`, `confirmed`, `delivered`, `paid`, `cancelled`). Table `orders(id, business_id, product_id, amount_pkr, status, source ['self'|'customer_confirmed'], confirm_token, confirmed_at, rating, created_at)`.
4. **Customer confirmation.** For a delivered order, she taps "Ask customer to confirm". Hunar generates a single-use link `/c/[token]` to send over WhatsApp. The customer taps "I received it", optionally rates 1 to 5, and no account is needed. Tokens expire after 14 days.
5. Orders feed metrics: revenue and order counts auto-fill her metrics views, labelled by source.
6. Only `customer_confirmed` orders count toward the founder record, tiers, public stats and any mentor outcome credit. Self-logged orders show in her own dashboard only.
7. Update the dashboard revenue card and the "highest conversion channel" line to use real data.

**Safety.** Rate limit the confirmation endpoint, never expose other customers' data on the public page, and show a clear report-a-shop link. Customer names are optional and never shown publicly.

**Out of scope.** Online payment gateway (needs a local provider, a merchant account and identity checks, so it needs a separate legal and technical review), delivery tracking, inventory.

**Acceptance.** A shop page opens without login on a phone. The WhatsApp button prefilled text includes the product name. A confirmation link works once, then fails. A self-logged order never increases the confirmed count (test).

## Phase 8 prompt: screenshot metrics, Meta API later

**Goal.** She can upload an Instagram or Facebook insights screenshot and get her numbers filled in, while Hunar stays honest about how much to trust them.

**Options, and the decision**

| Option | Reality | Decision |
| --- | --- | --- |
| Official Instagram or Facebook API | Most accurate. As far as I know it needs a Business or Creator account linked to a Facebook Page and app review for production use, and many home sellers use personal accounts. Policies change, so verify before committing | Later, only if the pilot justifies it |
| Screenshot plus vision extraction | Works for any account. Error-prone with Urdu numerals and different layouts; easy to fake | Build now |
| Scraping public posts | Violates platform terms | Never |

**Build:**

1. Upload control on the Log Metrics modal. Accept PNG or JPG, size limit, strip metadata, private storage.
2. Endpoint `POST /metrics/extract` sends the image to a vision model and returns proposed values: views, reach, likes, comments, shares, saves, follower change, period if visible, and a per-field confidence.
3. Show the numbers in the existing form, pre-filled, with low-confidence fields highlighted. She must confirm or correct before saving. Never save extracted numbers automatically.
4. Add `source ['manual'|'screenshot'|'meta_api'|'order']` to metrics snapshots, with a badge in the UI. Keep the screenshot reference for audit, deletable by her.
5. The Weekly Coach may use all sources but must say which it relied on. Screenshot and manual data help only her own coaching. They never count toward mentor credit, tiers or public stats.
6. Handle Urdu and Arabic-Indic digits in extraction and test them.
7. Feature flag `vision_metrics` (already exists). Add a daily extraction limit. Rule-based fallback is manual entry only, with a clear message.

**Meta API, if the pilot justifies it.** Keep the `meta_connect` flag off. Build a spike first: one test account in development mode, read insights for one post, and record exactly what is and is not returned. Do not promise this feature to users until app review is approved.

**Acceptance.** On 30 real screenshots collected during the pilot, report per-field accuracy. Fields below 90 percent accuracy keep a mandatory confirm step. A user cannot attach a screenshot to another user's metric (test).

## Phase 9 prompt: AI quality, language, relationships and mobile

**Goal.** Make the AI trustworthy for Pakistani home businesses, make the product comfortable in the user's language, and close the retention gaps found in the pilot.

**A. AI quality**

1. Build an eval set of about 20 Roman Urdu and English business ideas across baking, tailoring, crafts, beauty and tutoring. Run it in CI against the Validator, Planner and Strategist, checking schema validity, no invented prices, no medical or income claims, and sensible Pakistan-specific content.
2. Get native-speaker review of Roman Urdu output for onboarding, captions and the AI post editor. Keep a list of corrections as prompt examples.
3. Every validation shows a "What we could not verify" section and a source list. Never display a confidence number without explaining what it is based on.
4. Give the Launch Planner the web search tool, with a limit on searches per run.
5. Add a `Critic` agent that challenges the Validator's verdict once, before she sees it. Cap it at one extra request and show its objections when they change the conclusion. Do not build multi-agent debate.
6. Add a Hunar Guide chat screen so the existing orchestrator is reachable, with the daily limit shown.

**B. Language and input**

1. UI language toggle for the shell, buttons and empty states: English, Roman Urdu, Urdu (right-to-left layout for Urdu). Start with the shell and the entrepreneur flow.
2. Voice input in onboarding and the AI post editor box, using speech-to-text, with the transcript shown for correction before sending. Test with Roman Urdu speech.

**C. Mentorship relationship record**

1. Table `mentorships(id, mentor_id, mentee_id, goal, status, started_at)`, created on the first completed session. Link sessions, action items and chat to it.
2. A "health" signal per mentorship: days since last contact, missed sessions, action items done. Nudge the mentee and the mentor when it drops, using notifications.
3. A `RelationshipCoach` agent drafts the mentor's next-session brief from session notes, action items and the mentee's metrics. Extend the existing Mentor Brief agent rather than adding a parallel one.

**D. Mobile**

1. Test every screen at 375 px width on a real mid-range Android phone. Fix horizontal scroll, tap targets under 44 px, and sticky bars covering content.
2. Add PWA basics: manifest, icons, and an install prompt. Offline mode stays out of scope.
3. Check page weight and first-load time on a throttled connection. Aim for a usable first screen on 3G-like speed.

**Acceptance.** Eval set passes in CI. A native speaker signs off on a sample of 30 outputs. The UI switches language without losing state. Voice input produces an editable transcript. Every listed screen passes the 375 px checklist.

## New data model

All are new Alembic migrations. Names are proposals; match existing naming rules.

| Phase | Table | Holds |
| --- | --- | --- |
| 1 | `content_item_versions` | Every accepted edit of a post, with source and instruction |
| 2 | `conversations`, `conversation_participants`, `messages` | Chat for booking, support and announcements |
| 2 | `blocks`, `reports`, `admin_chat_access_log` | Safety controls and audited admin reads |
| 3 | `mentor_verification_checks` | Per-check verification status, notes and who checked |
| 3 | `payments_ledger` | Charges, refunds and payouts with references and fee field |
| 3 | `booking` extra columns | `meeting_url`, `phone_contact`, receipt reference |
| 4 | `session_presence` | Join and leave times, source, for verified minutes |
| 5 | `feedback` | Pilot feedback after sessions and at day 7 |
| 6 | `mentor_stats`, `founder_stats` | Server-computed track record, refreshed nightly |
| 7 | `orders` | Orders with source and customer confirmation token |
| 7 | `product_images`, shop settings | Shop page content and visibility |
| 8 | `metrics_snapshots.source` plus screenshot reference | Where each metric came from |
| 9 | `mentorships` | Mentor and mentee relationship with goal and status |

## Open questions and risks

The owner must answer or accept these before real users join.

| # | Question or risk | Why it matters | Owner |
| --- | --- | --- | --- |
| 1 | Is the target a contest demo or a real pilot? | A demo needs phases 0 to 2 and a polished story. A pilot needs 0 to 5 | Anees |
| 2 | Who pays for mentor sessions? | Sessions around PKR 3,000 are large against a PKR 20,000 monthly budget. A funded-cohort model (NGO, skills programme or microfinance partner) is a hypothesis to test, not a validated buyer | Anees |
| 3 | Is holding customer money a regulated activity in Pakistan? | Not verified. Use manual transfers in the pilot and get legal advice before scaling | Anees, lawyer |
| 4 | Agora billing model for this account, and whether webhooks are available | Free minutes differ by account; chat and signaling are not part of them | Developer |
| 5 | Moderation of chat and video | Needs a named admin, a response time, and a written escalation path | Anees |
| 6 | Women-only mentoring option | May be important for trust; decide whether to offer a mentor filter | Anees |
| 7 | Data protection | Chats, receipts and screenshots are personal data; define retention and deletion | Anees, lawyer |
| 8 | LLM free tier | OpenRouter free allows 50 requests a day; three testers can exhaust it. Buy credit before any demo | Developer |
| 9 | Scope creep | The plan is large for one developer. Do not start a phase before its gate is met | Both |

The admin message-access rule (reported chats only, always logged) still needs the owner's explicit approval.

## Sources

As of 2026-10-31. Figures from search results should be re-checked in the Agora console.

- [Agora Chat pricing](https://docs.agora.io/en/realtime-media/im/reference/pricing): Free 500 monthly active users; paid plans from $349 a month.
- [Agora Chat pricing plan details](https://docs.agora.io/en/agora-chat/reference/pricing-plan-details): Free plan limits and feature differences, including message reporting.
- [Agora RTC billing policies](https://docs.agora.io/en/realtime-media/rtc/reference/billing-policies): participant-minute billing and the newer pricing model.
- [Third-party Agora Chat comparison](https://trtc.io/blog/details/agora-chat-alternative-better-free-tiers): the 50-connection and 7-day retention claims. A competitor's page; verify with Agora.
- Hunar v2 current-state overview and the earlier "why people stay on Upwork" notes: source of the feature list, Agora rates and the Upwork and Fiverr references. The Fiverr and ZEGOCLOUD details came from third-party sites; verify before relying on them.
