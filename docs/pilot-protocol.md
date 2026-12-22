# Hunar v3 — 20-Entrepreneur Pilot Protocol

## 1. Executive Summary & Objective

This protocol outlines the execution, instrumentation, monitoring, and support framework for the **Hunar 2026 Pilot Cohort**. The primary objective is to validate the end-to-end journey of 20 Pakistani home-business women entrepreneurs as they launch and scale their micro-enterprises with AI agents and peer/mentor coaching.

---

## 2. Participant Profile & Cohort Definition

- **Cohort Size:** Exactly 20 active women micro-entrepreneurs.
- **Geographic Scope:** Urban and semi-urban Pakistan (Lahore, Karachi, Rawalpindi/Islamabad, Multan, Faisalabad, Gujranwala).
- **Target Sectors:**
  1. *Handmade & Crafts* (Resin art, jewelry, macrame, home decor)
  2. *Home Bakery & Culinary* (Custom cakes, sourdough, artisanal preserves)
  3. *Apparel & Stitching* (Chikankari, daily pret, festive embroidery)
  4. *Organic Beauty & Skincare* (Clean cosmetics, soaps, oils)
- **Language Profile:** Roman Urdu and bilingual English/Urdu with voice-note and mobile-first UX.
- **Access Control:** Exclusive invite code: `PILOT2026`.
  - When entering `PILOT2026` during signup, the user is automatically enrolled in the active pilot cohort (`programs.is_pilot = true`).
  - Pilot participants are insulated from seeded test data: demo mentors and profiles are flagged (`is_demo = true`) and hidden by default.

---

## 3. The 5-Stage Conversion Funnel

The pilot tracks participants through five successive milestones:

```
[1. Signed Up] ──> [2. Plan Approved] ──> [3. First Post Published] ──> [4. Session Booked] ──> [5. Session Completed]
```

### Stage 1: Signed Up & Intake Completed
- **Trigger:** Account creation using `PILOT2026` and completion of the AI Business Intake wizard.
- **Criteria:** User profile created with active business entity (`name`, `niche`, `city`, `budget_pkr`, `hours_per_week`).

### Stage 2: 30-Day Launch Plan Approved
- **Trigger:** AI Launch Planner generates a 30-day roadmap with 4 weekly milestones and actionable tasks.
- **Criteria:** Entrepreneur reviews and approves the plan (`launch_plans.status = 'approved'`).

### Stage 3: First Content Post Published
- **Trigger:** Content Planner generates weekly themes, hooks, captions in Roman Urdu, and visual suggestions.
- **Criteria:** At least one content item marked as published (`content_items.status = 'published'`).

### Stage 4: First 1-on-1 Mentoring Session Booked
- **Trigger:** Entrepreneur discovers a verified industry mentor and books a strategy session.
- **Criteria:** Booking confirmed with scheduled date/time (`bookings.status IN ('accepted', 'scheduled')`).

### Stage 5: First Mentoring Session Completed
- **Trigger:** In-app Agora RTC video session conducted.
- **Criteria:** Presence logging confirms both mentor and entrepreneur attended (`session_presence`), verified overlap minutes $\ge 5$, session marked `completed`, and AI Action Item Agent extracts commitments directly into the launch plan.

---

## 4. Participant Feedback Schedule

Instrumentation captures feedback at high-intent moments without burdensome friction:

| Cadence | Trigger | Channel | Instrumentation |
|---|---|---|---|
| **Immediate Post-Session** | RTC Call Ends | 1-Tap Modal (`OneTapFeedbackModal`) | 1–5 Stars + Quick Chips ("Clear action items", "Helpful advice", "Audio issue") + Optional text. Target: $\ge 4.5$ avg. |
| **Day 7 Check-in** | 7 Days Post-Signup | In-App Dashboard Modal | "How is your launch week going?" (Navigability, plan feasibility, AI usefulness). |
| **Day 30 Pilot Debrief** | 30 Days Post-Signup | Dedicated Survey & Voice Interview | Funnel completion, revenue earned, courier/payment adoption, platform NPS. |

---

## 5. Telemetry & Monitoring Architecture

### Real-Time Admin Funnel
Super Admins access the live funnel at `/admin/cohort/pilot` (backed by `GET /api/v1/admin/pilot/dashboard`):
- Stage-by-stage drop-off percentages.
- Total messages sent (peer-to-peer and mentor communications).
- Staff support inquiries opened.
- Real-time participant roster showing individual milestone status.

### Client-Side Error Telemetry
- All unhandled React errors, network failures, and browser rejections are captured by `lib/errorReporting.ts` and sent to `POST /api/v1/system/client-errors`.
- Client-side deduplication prevents spamming on render loops.
- Super Admins review live crash reports directly in `/admin/cohort/pilot`.

### Agora RTC Cost & Quota Guard
- Monthly usage is monitored via `GET /api/v1/admin/agora/usage`.
- If monthly minutes cross 7,000 (70% of Agora's 10,000 free monthly tier), an administrative warning banner is surfaced to prevent surprise billing.

---

## 6. Intervention & Escalation Triggers

| Indicator | Threshold | Automated Action | Staff Intervention |
|---|---|---|---|
| **Stalled Participant** | 3 consecutive days of no task progress after plan approval | AI Coach automated nudge in Roman Urdu | Pilot coordinator sends WhatsApp/SMS check-in |
| **Session No-Show** | 10 minutes into scheduled slot without presence ping | Automated SMS alert to absent party | Support calls participant/mentor |
| **Low Feedback** | $\le 2$ stars on any session or Day 7 check-in | Immediate flag in Admin Dashboard | Quality Lead reviews session trace and contacts mentee within 24 hours |
| **Client Error Spike** | $\ge 5$ errors from same URL within 1 hour | Telemetry alert | Engineering hotfix deployment |
