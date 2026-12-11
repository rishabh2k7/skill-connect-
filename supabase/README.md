# SKILL CONNECT backend

Supabase backend for the OPENWORK marketplace: Postgres schema with row-level
security, seed data, a private resume bucket, and four Edge Functions for the
actions that need server-side checks.

## What is here

| Path | Purpose |
| --- | --- |
| `migrations/20261120090000_init.sql` | Enums, tables, indexes, triggers, RLS policies, storage bucket |
| `migrations/20261211090000_public_directory.sql` | Anonymous public-profile reads and applicant-profile reads for job owners |
| `seed.sql` | 16 categories and 12 demo jobs (flagged `is_demo`) |
| `functions/apply-to-job` | Validated application submission; refuses demo jobs and duplicates |
| `functions/manage-job` | Employer job create (`POST`) and update (`PATCH`) |
| `functions/resume-upload-url` | Issues a signed upload URL inside `resumes/<user_id>/` |
| `functions/resume-download-url` | 60-second signed download for the applicant or the job owner |
| `functions/_shared` | Auth, CORS, JSON/error and validation helpers |

### Schema

```
profiles           1:1 with auth.users, role worker|employer
organizations      owned by an employer profile
categories         slug-keyed lookup (mirrors src/data/demo.ts)
jobs               catalog listing, full-text `search` column, status draft|published|closed
worker_profiles    public skills/bio/portfolio, private by default (is_public = false)
applications       unique per (job_id, worker_id); identity columns immutable
saved_jobs         per-user bookmarks
```

The shape matches `src/data/types.ts` and the queries in
`src/data/repository.ts`, including the `search` tsvector used by
`searchJobs()`.

## Local development

Requires Docker and the Supabase CLI.

```bash
npx supabase start          # apply migrations + seed on first run
npx supabase db reset       # re-apply migrations and seed
npm run dev                 # Vite on http://127.0.0.1:5173
```

`config.toml` points Auth at `http://127.0.0.1:5173`. Local function secrets
are injected automatically; `APP_ORIGINS` defaults to the local Vite origins.

Serve the functions while developing them:

```bash
npx supabase functions serve
```

## Remote setup

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Link and push the schema:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

   `db push` applies migrations but does not run `seed.sql`. To load the
   categories and demo jobs on a hosted project, run `seed.sql` once in the
   dashboard SQL editor.

3. Copy `.env.example` to `.env` and fill in the project URL and anon key.
4. Deploy the functions:

   ```bash
   npx supabase functions deploy apply-to-job manage-job resume-upload-url resume-download-url
   ```

5. Allow the production origin through CORS:

   ```bash
   npx supabase secrets set APP_ORIGINS=https://your-site.example
   ```

   Multiple origins are comma-separated. Without this secret only
   `localhost:5173` and `127.0.0.1:5173` are allowed.

6. In **Authentication → URL Configuration**, set the site URL and redirect
   URLs to the deployed frontend origin.

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are
provided to Edge Functions by the platform. Never add the service-role key to
the Vite environment — the browser bundle must only ever see the anon key.

## Function contracts

All endpoints require `Authorization: Bearer <access_token>` and return
`Cache-Control: no-store`. Errors are `{ "error": { "code", "message" } }`.
The Supabase JS client sends the session automatically:

```ts
const { data, error } = await supabase.functions.invoke('apply-to-job', {
  body: { job_id: jobId, cover_note: 'Hello', resume_path: uploadedPath },
})
```

### `POST /apply-to-job`

Body: `job_id` (uuid, required), `cover_note?` (≤ 4000 chars),
`resume_path?` (must start with your user id).

Rejects with `409 demo_job` for seeded listings, `409 already_applied` for a
duplicate, `403 employer_account` for non-worker accounts, and `409 job_closed`
when the job is not published.

### `POST /manage-job` / `PATCH /manage-job`

`POST` creates a job (`title`, `description` required; optional `category`,
`location`, `work_arrangement`, `employment_type`, `experience_level`,
`pay_min`, `pay_max`, `pay_currency`, `pay_period`, `responsibilities`,
`requirements`, `organization_id`, `status`).

`PATCH` takes `job_id` plus any of those fields; `status` can move between
`draft`, `published` and `closed`. Only the poster or the owning organization
can update.

### `POST /resume-upload-url`

Body: `file_name` (PDF/DOC/DOCX), optional `content_type`. Returns
`{ path, token, signed_url }`. Upload with:

```ts
const { data } = await supabase.functions.invoke('resume-upload-url', {
  body: { file_name: file.name, content_type: file.type },
})
await supabase.storage.from('resumes').uploadToSignedUrl(data.path, data.token, file)
```

### `POST /resume-download-url`

Body: `application_id`. Returns a 60-second signed URL for the applicant or
for the employer who owns the job. The bucket is private; there is no public
resume URL.

## Security notes

- RLS is enabled on every table. Published worker profiles are public and
  readable without an account; non-public profiles are restricted to their
  owner and to employers reviewing that person's application. Draft jobs are
  restricted to their poster. Applications are visible only to the applicant
  and the job owner.
- Workers cannot apply to their own jobs, demo jobs, or closed jobs at the
  database layer, not just in the function.
- `applications.job_id` and `applications.worker_id` are immutable via trigger.
- The `handle_new_user` trigger creates a profile from sign-up metadata and a
  private worker profile. `role` is self-declared at sign-up; move it behind
  an admin check before treating it as a trust signal.
- No email or push notifications are sent. Shortlisting and status changes are
  stored in `applications.status` for the frontend to display.
- Analytics/business metrics, admin moderation and abuse rate limits are not
  implemented.
