# GreenGuard frontend

The Next.js app for GreenGuard. Setup, modules and architecture are in the [root README](../README.md); specifications are in [`docs/`](../docs).

The frontend talks only to the Django API (`NEXT_PUBLIC_API_BASE_URL`). It never calls an AI service.

## Run

```bash
npm ci
cp .env.local.example .env.local
npm run dev            # http://localhost:3000 (use localhost, not 127.0.0.1)
```

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and server (stop `dev` first: both use `.next`) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run check:i18n` | Checks that English and Urdu have the same keys |

## Folders

```
app/          Routes. (auth) sign-in pages, (home) the signed-in app, page.tsx the landing page
components/   Shared layout (sidebar, header, page intro) and UI primitives (components/ui)
features/     One folder per area, each with api.ts, hooks and components:
              admin, auth, dashboard, farms, geo, health-buddy, history, landing,
              leaf-test, module1, module2, notifications, predictions, profile,
              soil-test, weather
lib/          API client, error parsing, i18n setup, PDF printing
messages/     en/ and ur/ text, one JSON file per area
providers/    Auth, active farm, query, theme and language providers
public/       Images (credits in public/images/CREDITS.json) and the push service worker
```

## Conventions

- **Pages:** the signed-in pages use the dark "Night Glass" look. Its tokens (`--ink`, `--panel`, `--accent`, `--healthy`, `--watch`, `--risk`) come from `features/leaf-test/leaf-intel.module.css` and `app/globals.css`. Page styles are CSS modules beside each feature.
- **Text:** every visible string lives in `messages/en` and `messages/ur`. The language comes from the `NEXT_LOCALE` cookie, and Urdu is right to left. See [docs/I18N_GUIDE.md](../docs/I18N_GUIDE.md).
- **Data:** TanStack Query hooks in each feature's `api.ts`/`hooks.ts`, with Axios through `lib/api-client.ts`. Login uses HttpOnly cookies, so no tokens are kept in JavaScript.
- **Forms:** React Hook Form with Zod schemas.
- **Charts:** Recharts. The dashboard's 3D farm view uses Three.js.
