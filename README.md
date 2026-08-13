# Habitool

A fast, local-first habit and workout tracker. Build streaks, log daily progress,
follow a flexible three-path strength program, and review both habit and training
history. It works fully offline in the browser, installs as a native Android/iOS app,
and optionally syncs across devices with Google sign-in.

- **Local-first** — your habits live in the browser/device and work with zero setup or network.
- **Optional cloud sync** — sign in with Google to back up and sync across devices (powered by [Convex](https://convex.dev)).
- **Cross-platform** — one React codebase ships to web (GitHub Pages) and native mobile via [Capacitor](https://capacitorjs.com).
- **Light & dark** — follows your system theme automatically.
- **Separate Workout surface** — switch between Habits and Workout without disturbing the existing habit workflow.
- **Three paths every plan day** — choose a full session, a 20-minute session, or exercise snacks only.

---

## Screenshots

| Year contribution graph | Calendar & stats |
| --- | --- |
| <img src="docs/screenshots/home-dark.png" alt="Habit list with year-long contribution graphs" width="420" /> | <img src="docs/screenshots/detail-stats.png" alt="Per-habit calendar and statistics" width="320" /> |

| Add a habit | Recent-days view |
| --- | --- |
| <img src="docs/screenshots/add-habit.png" alt="Add habit dialog with color and icon picker" width="280" /> | <img src="docs/screenshots/recent-days.png" alt="Last-N-days compact view" width="280" /> |

Light theme is supported too (the app follows your system setting):

<img src="docs/screenshots/home-light.png" alt="Habit list in light mode" width="420" />

> Regenerate these images any time with `node scripts/capture-screenshots.mjs` while the dev server is running (see [Regenerating screenshots](#regenerating-screenshots)).

---

## Features

- **Daily check-off** — tap to mark a habit done for today. Hit the same button again to undo.
- **Measurable habits** — set a daily target (e.g. "Drink water · 8 glasses") and log a count toward it instead of a simple yes/no.
- **Streaks & streak goals** — a flame badge tracks your current streak; set an optional goal (e.g. `15 / 30`) to chase.
- **Contribution graph** — a full year of activity per habit, color-coded to the habit's color (like GitHub's commit graph).
- **Recent-days view** — switch to a compact "Last 2–7 days" layout from the floating view selector at the bottom.
- **Calendar & statistics** — tap any habit to open a month calendar plus stats: current/longest streak, week/month/year completion rate, total days, perfect weeks, and your best day of the week.
- **Backfill & edit history** — toggle or set a value on any past date directly from the calendar or graph.
- **Custom color & icon** — pick from a palette and search hundreds of [Lucide](https://lucide.dev) icons per habit.
- **Offline-friendly sync** — when signed in, cached data remains visible during session refresh and changes are synchronized through Convex when available.
- **Today's workout** — choose Full, 20 min, or Snacks-only while retaining any sets already logged when switching paths.
- **Detailed training log** — record each set with reps or duration, optional load, stored kg/lb unit, exercise and day notes, and explicit completed/skipped state.
- **Completion-driven sequence** — finishing or skipping advances the seven-day plan once; a second plan day cannot start on the same local date.
- **Workout history and plan** — review weekly active days/completed sets, calendar details, and the read-only seven-day prescription.

## How to use

1. **Add a habit** — click the **+** in the top-right. Give it a name, pick a color and icon, then **Create Habit**.
   - Click **Advanced** to set a **Daily Target** (makes it a measurable/count habit) and/or a **Streak Goal**.
2. **Log progress** — on each habit card:
   - **Yes/no habits:** click the ✓ button to mark today complete (click again to undo).
   - **Measurable habits:** type a number into the `n / target` field, or click ✓ to fill the target instantly.
3. **Switch views** — use the floating pill at the bottom to toggle between the **Year** contribution graph and a **Last X days** view.
4. **Edit history** — tap a cell in the graph (or open the calendar) to mark/unmark any past day.
5. **See your stats** — click a habit card to open its calendar and statistics for the selected month.
6. **Edit or delete** — use the **⋮** menu on a habit card.
7. **Track a workout** — use the global **Workout** switch, choose your starting plan day on first use, then select **Full**, **20 min**, or **Snacks-only**.
8. **Log training** — enter reps or seconds for each set, add optional load and notes, and explicitly complete or skip prescribed items before finishing the day.
9. **Review training** — Workout's **History** view shows weekly totals and date details; **Plan** browses all seven days without modifying history.
10. **Sync (optional)** — click **Sign in** and authenticate with Google to back up and sync data across devices. Without sign-in, everything stays on the device.

> **Local-only mode:** if no `VITE_CONVEX_URL` is configured, the app still runs fully — it hides sign-in and stores habits plus workout state locally. Cloud-mode writes use best-effort synchronization; there is no durable offline mutation queue in this MVP.

---

## How it works

- **Frontend:** React 19 + Vite + Tailwind CSS v4, with [Lucide](https://lucide.dev) icons and [Motion](https://motion.dev) for animation.
- **Storage:** habits/logs use the existing local keys; normalized workout state uses the versioned `habitool:workout:local:v1` envelope, with an in-memory fallback when storage is unavailable.
- **Program definition:** the official program is a runtime-validated, versioned JSON file at `src/workout/programs/weekly-hypertrophy.v1.json`. Released versions should remain immutable; add a new JSON version and update `catalog.ts` when replacing the program so historical day snapshots stay exact.
- **Sync:** [Convex](https://convex.dev) holds habit data plus normalized workout settings, sequences, days, items, sets, and personal exercises. Stable client IDs and item-level writes allow independent set edits, while atomic finalization advances a sequence only once.
- **Auth:** Google sign-in via [`@convex-dev/auth`](https://labs.convex.dev/auth). Web uses a standard OAuth redirect; native apps use the system browser + a deep link (`habitool://auth`).
- **Access control:** a DB-backed email allowlist is enforced in Convex before a session is created (see [Email Allowlist](#email-allowlist-db-backed)).
- **Mobile:** [Capacitor](https://capacitorjs.com) wraps the web build into native Android/iOS shells.

---

## Prerequisites

- Node.js 20+
- Convex account/project (only needed for cloud sync — the app runs locally without one)

## Run Locally

1. Install dependencies:
   `npm install`
2. Set frontend env in `.env.local`:
   `VITE_CONVEX_URL="https://<your-dev-deployment>.convex.cloud"`
   (omit this to run in local-only mode without sign-in)
3. Start Convex dev (in a separate terminal):
   `npx convex dev`
4. Run the app:
   `npm run dev`

The app runs at `http://localhost:3000/Habitool/`.

### Tests

- Unit tests (Vitest): `npm test`
- End-to-end tests (Playwright, local-only mode): `npm run test:e2e`
- Type-check: `npm run lint`
- Convex schema/code generation: `npx convex codegen`

Playwright requires its browser binary after a fresh dependency install: `npx playwright install chromium`.

## Editing the workout program

1. Copy `src/workout/programs/weekly-hypertrophy.v1.json` to a new versioned file rather than rewriting a released version.
2. Keep stable exercise IDs for renamed exercises so prior performance remains connected.
3. Preserve exactly seven ordered days and the `full`, `short`, and `snacks` paths. Each path prescription carries its own `section` (`main` or `snack`) and optional `required` override.
4. Update `src/workout/programs/catalog.ts` to point to the new file.
5. Run `npm test` and `npm run lint`; the runtime validator rejects broken exercise references and invalid targets.

Existing workout days retain complete plan-day snapshots, so a future program version cannot rewrite history.

## Convex Auth Environment (Backend)

Set these in Convex deployment settings (dev and prod as needed):
- `SITE_URL` (your web app origin, e.g. `https://<user>.github.io/<repo>`)
- `AUTH_GOOGLE_ID`
- `AUTH_GOOGLE_SECRET`

If Google sign-in redirects to `localhost` in production, check your Convex **production** environment values:
- `SITE_URL` must be your live web origin (not `http://localhost:3000`)
- `APP_URL` can also be set as a fallback origin

## Mobile App (Capacitor)

This project is configured with Capacitor.

1. Build and sync native projects:
   `npm run cap:sync`
2. Android:
   `npm run android:run:debug`
3. iOS (macOS + Xcode):
   `npm run cap:open:ios`

### Use Convex Prod in Mobile Builds

Use the `:prod` scripts so mobile bundles point to Convex production:

- Sync both platforms with prod URL:
  `npm run cap:sync:prod`
- Android with prod URL:
  `npm run cap:android:prod`
- iOS with prod URL:
  `npm run cap:ios:prod`

Current prod URL baked by these scripts:
`https://accurate-aardvark-130.convex.cloud`

Important: use `cap:*` scripts (or `build:mobile*`) for mobile builds. They force `VITE_BASE_PATH=./` so Android/iOS WebView can load bundled assets correctly.

### Android CLI (No Android Studio)

Requires JDK 21 (preferred) or JDK 17. JDK 25 is not supported by this Gradle stack.

1. Check device:
   `npm run android:devices`
2. Build debug APK:
   `npm run android:build:debug`
3. Install APK:
   `npm run android:install:debug`
4. Launch app:
   `npm run android:launch`

Debug APK path:
`android/app/build/outputs/apk/debug/app-debug.apk`

### Android Studio (Optional)

`npm run cap:open:android`

## Deploy Web App (GitHub Pages)

This repo deploys via `.github/workflows/deploy-pages.yml` on push to `main`.

Required GitHub configuration:
1. In `Settings -> Environments -> github-pages -> Secrets`, set:
   `VITE_CONVEX_URL=https://<your-prod-deployment>.convex.cloud`
2. Ensure Pages is configured to use GitHub Actions.
3. Push to `main` (or run the workflow manually).

Note: no GitHub Actions workflow changes are required for Capacitor mobile builds. Mobile builds use your local `npm run cap:*` commands.

## Email Allowlist (DB-backed)

Allowlist is enforced in Convex before session creation.

Deploy backend changes to prod:
`npx convex deploy -y`

List:
- Dev: `npm run allowlist:list:dev`
- Prod: `npm run allowlist:list:prod`

Grant access:
- Dev: `npm run allowlist:grant:dev -- '{"email":"user@example.com","role":"user"}'`
- Prod: `npm run allowlist:grant:prod -- '{"email":"user@example.com","role":"user"}'`

Promote/demote role:
- Dev: `npm run allowlist:role:dev -- '{"email":"user@example.com","role":"admin"}'`
- Prod: `npm run allowlist:role:prod -- '{"email":"user@example.com","role":"admin"}'`

Revoke access:
- Dev: `npm run allowlist:revoke:dev -- '{"email":"user@example.com"}'`
- Prod: `npm run allowlist:revoke:prod -- '{"email":"user@example.com"}'`

Bootstrap first admin in prod:
`npm run allowlist:grant:prod -- '{"email":"you@example.com","role":"admin"}'`

## Regenerating screenshots

The images in `docs/screenshots/` are generated by `scripts/capture-screenshots.mjs`,
which seeds a year of demo data and captures each view with Playwright:

1. Start the dev server in local-only mode: `VITE_CONVEX_URL= npm run dev`
2. In another terminal: `node scripts/capture-screenshots.mjs`

## Notes

- Web app uses Google sign-in with Convex.
- Android app supports Google sign-in via system browser + deep link (`habitool://auth`) for Convex sync.
