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
| 5 | Weather (Module 3, local service) | Done |
| 6 | Plant analysis: Leaf test (Module 1) and Soil test (Module 2) | Done, redesigned Nov 2026 |
| 7 | History | Done |
| 8 | Notifications | Done |
| 9 | Profile and settings | Done |
| 10 | AI integration (live Modules 1 and 2, local Module 3) | Done |
| 11 | Testing: backend test suite and CI | Done; no frontend tests yet |
| 12 | Performance | Done for current scale; see `updations.md` rows 12, 14, 19 |
| 13 | Security hardening (`check --deploy` passes) | Done |
| 14 | Deployment preparation (Docker, CI) | Done; Compose not run end to end |
| 15 | Final review | Pending |
| 16 | Admin dashboard | Done, redesigned Nov 2026 |

## Changes since October 2026

- **2026-10-03 Architecture:** Module 4 became the Integrated Analysis Report (results side by side). There is no Fusion model; the old Fusion columns stay nullable for old rows.
- **2026-10-24 Database:** moved to a shared Supabase PostgreSQL.
- **Nov 2026 Redesign:** a new look for the landing page, sign-in pages, dashboard, Leaf test (Disease Check merged into it), Soil test, Weather, Farms, History, Notifications, Profile and Admin, in English and Urdu.
- **Dec 2026 Health buddy:** a daily agent that checks every farm, saves alerts and sends phone push alerts, with a farmer page, an admin live monitor and Check now. See [HEALTH_BUDDY.md](HEALTH_BUDDY.md).

## Left to do

1. Landing page refresh.
2. Final review (phase 15).
3. Deployment: hosting, static/media files, SMTP email, a server cron job for the Health buddy.
4. Frontend automated tests.
5. Backend items in [updations.md](../updations.md) for the backend owner.
