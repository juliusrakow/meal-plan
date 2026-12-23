# Setting up

One-time steps, about 20 minutes. `<user>` is your GitHub username, in lower case.

## 1. Database (Supabase dashboard)

1. **SQL Editor**: paste all of `supabase/migrations/0001_init.sql` and run it.
2. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up".
3. **Authentication → Users → Add user → Create new user**, once for each of you, with a long
   password and "Auto confirm" ticked. Keep the passwords in your password manager.
4. **SQL Editor**, with your two addresses:

   ```sql
   insert into public.members
   select id from auth.users where email in ('first@example.com', 'second@example.com');
   ```

## 2. Passkeys

**Authentication → Passkeys**: enable, then set

- Relying party display name: `Week planner`
- Relying party ID: `<user>.github.io`
- Relying party origin: `https://<user>.github.io`

Changing the relying party ID later invalidates existing passkeys.

## 3. Recipe import

**Edge Functions → Deploy a new function → Via editor**. Name it `import-recipe`, paste
`supabase/functions/import-recipe/index.ts` and deploy. In the function's settings, turn off
"Verify JWT with legacy secret" (the function checks membership itself).
Under **Edge Functions → Secrets** add `APP_ORIGIN` = `https://<user>.github.io`.

## 4. GitHub

1. Repository **Settings → Pages → Source**: GitHub Actions.
2. **Settings → Secrets and variables → Actions → Variables**: `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Same page, **Secrets**, for backups: `SUPABASE_SECRET_KEY` (Supabase → Project Settings →
   API Keys) and `BACKUP_PASSPHRASE` (long; keep it in your password manager).

A private repository needs GitHub Pro for Pages.

## 5. On each iPhone

1. Open `https://<user>.github.io/<repository>/` in Safari, then **Share → Add to Home Screen**.
2. Open the app from the Home Screen, choose "First time", and sign in with your password.
3. **Settings → Add a passkey on this device**.
4. **Settings**: set your name and energy budgets.

## Restoring a backup

Download the `backup` artifact from the Backup workflow, then `gpg -d backup.json.gpg > records.json`.

## Lost phone or passkey

Sign in with the password, remove the old passkey under Settings. If the password is lost too,
reset it in the Supabase dashboard.
