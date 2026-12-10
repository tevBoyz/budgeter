# Our budget

A small Next.js app to log money in and money out each day, with a calendar, a running balance carried month to month, and weekly, monthly and yearly reports.

## Storage

- **Neon Postgres** when `DATABASE_URL` is set. The schema is defined with Sequelize in `lib/db.ts`: a `transactions` table and a one-row `settings` table.
- **A local JSON file** (`data/db.json`) when it isn't, which is handy for offline tinkering.

The app uses the pooled `DATABASE_URL`. Schema changes use the direct `DATABASE_URL_UNPOOLED`.

## Run locally

```
npm install
neon env pull        # writes DATABASE_URL and DATABASE_URL_UNPOOLED into .env.local
npm run db:sync      # creates missing tables (safe to re-run; add -- --alter after changing models)
npm run dev
```

Open http://localhost:3000.

`npm run db:import` copies entries and settings from `data/db.json` into the database.

## Password

Set `APP_PASSWORD` and the browser asks for it before showing anything (any username works). Leave it unset locally.

## Deploy free on Vercel

1. In Vercel, choose **Add New → Project** and import `tevBoyz/budgeter`.
2. Under Environment Variables, add `DATABASE_URL` (the pooled string from `.env.local`) and `APP_PASSWORD`.
3. Deploy. The tables already exist in Neon, so there is nothing else to run.

Back up your data with **Menu → Copy all as CSV**.
