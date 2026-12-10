# Our budget

A small Next.js app to log money in and money out each day, with day, week, month and year reports.

Data lives in one JSON file: `data/db.json` locally, or `$DATA_DIR/db.json` when `DATA_DIR` is set.

## Run locally

```
npm install
npm run dev
```

Open http://localhost:3000.

## Password

Set `APP_PASSWORD` and the browser asks for it before showing anything (any username works). Leave it unset locally.

## Deploy on Render

1. Push this folder to a GitHub repository.
2. In Render: **New → Blueprint**, then pick the repository. It reads `render.yaml`.
3. Enter an `APP_PASSWORD` when Render asks for it.

`render.yaml` sets up a Starter web service with a 1 GB disk mounted at `/var/data`. That disk keeps `db.json` safe across deploys and restarts. The free plan has no disk, so on it your entries would be lost on every restart.

Back up your data with **Settings and export → Copy all as CSV**, or download `/api/data`.
