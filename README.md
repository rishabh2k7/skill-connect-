# Skill Connect

A two-sided marketplace for everyday work. Employers post clear briefs with a
rate and a place. Workers publish a profile that travels with every
application. Ratings are earned after a completed job.

The frontend is a React + TypeScript single-page app built with Vite. Supabase
provides authentication, Postgres with row-level security, file storage for
resumes, and Edge Functions for the actions that need server-side checks.

## Stack

- React 19, React Router 7, TypeScript, Vite
- Supabase: Auth, Postgres, Storage, Edge Functions (Deno)
- Plain CSS with a dark editorial design system (`src/index.css`,
  `src/App.css`); Tailwind is loaded only for theme and font tokens
- Oxlint for linting

## Run locally

```bash
npm install
cp .env.example .env    # fill in the two Supabase values
npm run dev
```

Open <http://127.0.0.1:5173>.

Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` the app runs in demo
mode: it shows the built-in demo jobs and workers from `src/data/demo.ts`.
Accounts, saving and applications need Supabase, and demo jobs never accept
applications.

Checks:

```bash
npm run lint
npm run build
npm run preview   # serve the production build on http://127.0.0.1:4173
```

## Supabase setup

The schema, RLS policies, seed data and Edge Functions live in
[`supabase/`](supabase/README.md). The short version:

1. Create a project at <https://supabase.com/dashboard>.
2. Link the project and push the migrations:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

3. Run `supabase/seed.sql` once in the dashboard SQL editor. `db push` does
   not run seed files. The seed loads the 16 categories and 12 demo jobs.
4. Deploy the Edge Functions:

   ```bash
   npx supabase functions deploy apply-to-job manage-job resume-upload-url resume-download-url
   ```

   Deploy the site assistant with its model key and public JWT setting:

   ```bash
   npx supabase secrets set AI_API_KEY=<key> AI_MODEL=<model> AI_BASE_URL=<base-url>
   npx supabase functions deploy site-assistant --no-verify-jwt
   # or set verify_jwt = false under [functions.site-assistant] in config.toml
   ```

   `AI_BASE_URL` must be an OpenAI-compatible API root (for example
   `https://api.openai.com/v1` or
   `https://generativelanguage.googleapis.com/v1beta/openai`).

5. Set the allowed frontend origin for CORS:

   ```bash
   npx supabase secrets set APP_ORIGINS=https://your-site.example
   ```

6. In **Authentication → URL Configuration**, set the site URL and redirect
   URLs to the deployed origin.
7. Put the project URL and anon key in `.env`:

   ```bash
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   ```

Never put the service-role key in the frontend environment. Only the anon key
belongs in the browser bundle.

## Deploy the frontend

The app is static after `npm run build`; the output is in `dist/`. This
project does not include a hosting configuration file. Any static host works —
for example Vercel, Netlify, Cloudflare Pages or GitHub Pages.

Two things are required:

1. **Build settings:** build command `npm run build`, output directory
   `dist`, Node.js 20 or newer.
2. **Environment variables:** set `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` in the hosting dashboard before the build. Vite
   inlines `VITE_*` values at build time, so change them with a new build, not
   at runtime.
3. **SPA rewrite:** every route must serve `index.html`, because routing is
   client-side. Without the rewrite, opening `/jobs` directly returns 404.

Rewrite rule examples:

```text
# Netlify (_redirects)
/*  /index.html  200

# Vercel (vercel.json)
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }

# Cloudflare Pages (_redirects)
/*  /index.html  200
```

Add the deployed origin to `APP_ORIGINS` (step 5 above) and to the Supabase
Auth URL configuration, then redeploy the functions if the origin changes.

## Site assistant

The floating mic button runs a site assistant on every page. Tap it to turn on
mic mode. It says “Mic mode activated”, then listens for a spoken command. It
can open pages, search and filter jobs and people, change the theme, save jobs,
start a job post and sign out. Tap the mic again to turn it off.

The first tap asks for microphone access. If the mic is blocked, it shows a
short message and stops before any Whisper download.

Microphone input has two engines. On Chrome, Edge and Safari the browser
recognizer starts first and shows words while you speak. If that service is
not reachable, the assistant switches to an offline Whisper model (about
100 MB, first time only, then cached in the browser). Audio stays on the
device.

The assistant waits for its spoken “Mic mode activated” greeting to finish
before it starts listening, so it does not record its own voice.

Common commands run through a fast local parser (open pages, search jobs and
people, reviews, theme, save jobs, scroll, go back, start a job post, sign
out). Other requests go to the site AI agent. The agent tries the
`site-assistant` Edge Function when it is deployed with `AI_API_KEY`,
`AI_MODEL` and optional `AI_BASE_URL`; without those it uses a public keyless
model. If no model answers, the assistant says the AI agent is offline or
busy and lists simple commands that always work. Every AI action is checked
before it runs.

## What works

- Dark and light themes with the same monochrome palette; the choice is saved
  in the browser
- Public job board with keyword, place, category, arrangement, employment
  type, experience and sort filters, plus pagination
- Public people directory with keyword, skill, place and availability filters
- Public reviews page where visitors can read reviews and add their own
  (saved in the browser)
- Job detail pages with save-to-account and worker applications, including an
  optional PDF/DOC/DOCX resume
- Email/password sign-up and sign-in, with a worker or employer role
- Worker account: public profile, resume, saved jobs, application status
- Employer mode: post and edit jobs, open or close listings, review applicants,
  download resumes and move applications through submitted → reviewing →
  shortlisted → hired or rejected
- Row-level security for drafts, saved jobs, applications and resumes

## Project layout

```text
src/
  components/     Layout, job card, shared state blocks, employer gate
  config/         Brand copy and navigation
  data/           Types, demo data, Supabase data layer
  lib/            Auth context, Supabase client, search filters, helpers
  pages/          Home, board, job detail, people, auth, account, employer
supabase/
  migrations/     Schema, RLS and storage policies
  seed.sql        Categories and demo jobs
  functions/      apply-to-job, manage-job, resume upload/download
```

## Limits

- No payments, messaging, notifications or reviews yet. Ratings are shown as
  marketing copy, not stored data.
- Employer mode is self-declared in `profiles.role`. Put it behind an admin
  check before treating the role as a trust signal.
- Analytics, moderation and abuse rate limits are not implemented.

See [`supabase/README.md`](supabase/README.md) for backend contracts and
security notes.
