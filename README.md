# ATLAST Execution Desk

Meeting-to-Execution System, built as an internship assignment prototype.
This is not an official ATLAST system. Use synthetic data only.

**Status:** project setup. The only page is a Supabase connection check.
Meeting capture, extraction, review, tracking and the dashboard are not built yet.

## Run locally

Requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Fill in `.env.local` with the project URL and publishable key from the Supabase
dashboard, then open http://localhost:3000.

Never commit `.env.local`. Never use a Supabase secret or service-role key in a
variable that starts with `NEXT_PUBLIC_`.

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Deploy on Netlify

Import this repository in Netlify and add the two variables from `.env.example`.
Build settings come from `netlify.toml`.
