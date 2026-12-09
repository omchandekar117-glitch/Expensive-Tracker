# Expensive Tracker

Expensive Tracker is a private expense tracker with account-based sync, monthly budgets, natural-language expense entry, interactive charts, filters, and CSV export.

## Live demo

Open the [sample dashboard](https://expensivetracker.vercel.app/?demo=1) to explore the charts and budgets with example expenses. Demo edits are temporary and are not written to Firebase or browser storage. Use **Leave sample demo** to return to your own workspace.

## Stack

React, TypeScript, Vite, Tailwind CSS, Lucide, Recharts, Firebase Authentication, and Cloud Firestore.

## Firebase setup

1. Create a Firebase project and register a Web app in the Firebase console.
2. In **Authentication → Sign-in method**, enable **Anonymous**.
3. Create a Cloud Firestore database.
4. Publish the rules from [`firestore.rules`](./firestore.rules) in **Firestore Database → Rules**. The rules restrict each user's transactions and budget document to that authenticated user.
5. Copy `.env.example` to `.env.local` and fill in the Web app config from **Project settings → General → Your apps**. `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` are required; the storage bucket and messaging sender ID are optional for this app.
6. Add your production hostname (for example, `expensivetracker.vercel.app`) to **Authentication → Settings → Authorized domains**.
7. Install dependencies and start the app:

   ```bash
   npm install
   npm run dev
   ```

The tracker opens directly without a login form and creates an anonymous Firebase session automatically. Expenses and budgets are stored below that session's `users/{uid}` path and guarded by `firestore.rules`. Anonymous sessions are tied to the current browser/device and cannot be used to recover data on another device. Firebase Web app configuration is public client configuration; Firestore Security Rules, not a hidden client key, enforce data access.

On the first anonymous session, saved browser transactions and budgets are imported once. This import reads browser-local data only; existing records stored in a Supabase project are not migrated automatically.

If Firebase is not configured or anonymous authentication is unavailable, the dashboard still opens and saves changes in the current browser only. Those local records can be imported when Firebase is configured later.

## Deploy to Vercel

1. Push this project to a Git provider and import it into Vercel.
2. Use `npm run build` as the build command and `dist` as the output directory.
3. Add the required `VITE_FIREBASE_*` configuration variables from `.env.example` to Vercel Project Settings → Environment Variables for the deployments you use.
4. Redeploy after setting environment variables.

## Production build

```bash
npm run build
npm run preview
```
