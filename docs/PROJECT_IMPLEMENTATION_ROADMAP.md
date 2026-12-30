# GreenGuard Implementation Roadmap

Where the project stands and what is left. The full phase-by-phase record up to October 2026 is in git history (this file before December 2026).

## Rules

- Follow the specifications in `docs/` (priority order in the README). Do not change the architecture, endpoints, JSON fields or AI contracts without the project owner's approval.
- Finish and check one piece of work before starting the next, and summarise it for approval.

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Project setup (Django, Next.js, PostgreSQL) | Done |
| 2 | Authentication (JWT cookies, email verification, password reset, roles) | Done |
| 3 | Farm management (map pin, address lookup) | Done |
| 4 | Dashboard | Done, redesigned Nov 2026 |
| 5 | Weather (Module 3) | Done |
| 6 | Plant analysis: Leaf test (Module 1) and Soil test (Module 2) | Done, redesigned Nov 2026 |
| 7 | History | Done |
| 8 | Notifications | Done |
| 9 | Profile and settings | Done |
| 10 | AI integration (Modules 1, 2 and 3 as live services) | Done |
| 11 | Testing: backend test suite and CI | Done; no frontend tests yet |
| 12 | Performance | Done for current scale; see `updations.md` rows 12, 14, 19 |
| 13 | Security hardening (`check --deploy` passes) | Done |
| 14 | Deployment (Vercel, Render, Supabase, CI with a Render deploy hook) | Done; Docker Compose not run end to end |
| 15 | Final review | Done, Dec 2026 |
| 16 | Admin dashboard | Done, redesigned Nov 2026 |

## Changes since October 2026

- **2026-10-03 Architecture:** Module 4 became the Integrated Analysis Report (results side by side). There is no Fusion model; the old Fusion columns stay nullable for old rows.
- **2026-10-24 Database:** moved to a shared Supabase PostgreSQL.
- **Nov 2026 Redesign:** a new look for the landing page, sign-in pages, dashboard, Leaf test (Disease Check merged into it), Soil test, Weather, Farms, History, Notifications, Profile and Admin, in English and Urdu.
- **Dec 2026 Health buddy:** a daily agent that checks every farm, saves alerts and sends phone push alerts, with a farmer page, an admin live monitor and Check now. See [HEALTH_BUDDY.md](HEALTH_BUDDY.md).
- **Dec 2026 Deployment:** frontend on Vercel (with the 7:00 AM cron), backend and AI services on Render, files in Supabase Storage.
- **2026-12-30:** the Health buddy checks each farm in its own conversation, with an all-farms strip for farmers with several farms; run records are kept in Supabase Storage and the backend stays awake during the run; a backup Groq key; Module 1 test results and a weekly drift watch in the admin panel; Listen reads with Azure Speech (also on the Weather page).

## Left to do

1. Real email sending: set the `EMAIL_*` settings for Brevo in Render ([updations.md](../updations.md) row 5).
2. Frontend automated tests.
3. A shared cache for rate limits.
4. Later improvements noted in [updations.md](../updations.md): live per-module progress (row 11), weather for all farms in one request (row 14), and an ArcGIS account for the satellite map in production (row 16).
