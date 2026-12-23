# Week planner: architecture

Status: built (2026-12-23). Mockups were cut short by agreement; we iterate on the real app.

## Shape

| Part | Choice |
|---|---|
| App | React + TypeScript, built with Vite, installable (PWA), hosted on GitHub Pages |
| Data | Supabase Postgres, protected by row-level security |
| Sign-in | Supabase passkeys (beta), with email and password as first-time and recovery path |
| Recipe import | Supabase Edge Function |
| CI and backups | GitHub Actions |
| Tests | Vitest (rules, sync, database in PGlite), Playwright in Microsoft Edge (whole app, demo mode) |

## Data and sync

Every item (recipe, meal, activity, tick, ...) is one record with a version number.

- Each device keeps a full copy, so the app opens and works without signal.
- Edits are queued on the device and sent when possible.
- The other phone picks them up within a few seconds while the app is open.
- A write names the version it was based on. If it is stale, small items take the latest
  edit; recipes and people show both versions and ask.

Planning rules (energy, leftovers, freshness, shopping) are pure functions in `src/shared`.

## Security

- Public sign-up is off. The owner creates two accounts and lists them in `members`.
- The database, not the app, enforces that only members can read or write. Nothing can be hard-deleted through the API.
- The publishable key in the app is public by design; the secret key is only a GitHub secret for backups.
- Recipe import is limited to members, public web addresses, and a time and size limit.
- The published app sets a content security policy.

## Known limits

- Passkeys are a beta Supabase feature.
- Free Supabase projects pause after a week of low activity and have no automatic backups.
- Ingredient sections and shelf lives are estimated from the name; a recipe can override "cook within".
