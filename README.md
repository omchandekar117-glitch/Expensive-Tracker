# Expensive Tracker

Expensive Tracker is a private expense tracker with account-based sync, monthly budgets, natural-language expense entry, interactive charts, filters, and CSV export.

## Stack

React, TypeScript, Vite, Tailwind CSS, Lucide, Recharts, Supabase Auth, and Supabase Postgres.

## Local setup

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates the tables and row-level security policies that restrict each account to its own data.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase project settings. `VITE_SUPABASE_ANON_KEY` remains supported for existing setups.
4. Install dependencies and start the app:

   ```bash
   npm install
   npm run dev
   ```

The app also supports creating accounts. If Supabase email confirmation is enabled, users must confirm their email before signing in. The first successful sign-in imports that browser's saved expenses and budgets once; server records remain scoped to the signed-in user.

If Supabase is not configured, the login form stays disabled and offers a local demo preview. Demo data and edits are temporary to the open tab and are not saved, synced, or tied to an account.

## Deploy to Vercel

1. Push this project to a Git provider and import it into Vercel.
2. Use `npm run build` as the build command and `dist` as the output directory.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as Vercel environment variables for the deployments you use. Existing deployments may use `VITE_SUPABASE_ANON_KEY` instead.
4. In Supabase Auth settings, set the production Site URL and add the Vercel production URL to the allowed redirect URLs.
5. Redeploy after setting environment variables.

Only the Supabase project URL and publishable/anon key belong in the frontend. Never add a Supabase `service_role` key to Vercel frontend variables or source control. Database access is protected by the row-level security policies in the schema.

## Production build

```bash
npm run build
npm run preview
```
