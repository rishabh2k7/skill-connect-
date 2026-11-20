-- OPENWORK core schema.
-- Mirrors the client types in src/data/types.ts and the queries in
-- src/data/repository.ts. Run with `supabase db push` (hosted) or
-- `supabase db reset` (local).

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('worker', 'employer');
create type public.work_arrangement as enum ('remote', 'hybrid', 'on-site');
create type public.employment_type as enum (
  'full-time',
  'part-time',
  'contract',
  'freelance',
  'temporary',
  'internship',
  'gig'
);
create type public.experience_level as enum ('none', 'entry', 'mid', 'senior');
create type public.pay_period as enum ('hour', 'day', 'week', 'month', 'year', 'project');
create type public.job_status as enum ('draft', 'published', 'closed');
create type public.application_status as enum (
  'submitted',
  'reviewing',
  'shortlisted',
  'rejected',
  'hired'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'worker',
  display_name text check (char_length(display_name) between 1 and 80),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user. Created automatically by the handle_new_user trigger.';

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  website text,
  logo_url text,
  about text check (char_length(about) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index organizations_owner_id_idx on public.organizations (owner_id);

create table public.categories (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  icon text,
  sort integer
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete set null,
  posted_by uuid references public.profiles (id) on delete set null,
  company_name text,
  title text not null check (char_length(title) between 3 and 160),
  description text not null check (char_length(description) between 20 and 20000),
  responsibilities text[] not null default '{}',
  requirements text[] not null default '{}',
  category text references public.categories (slug) on delete set null,
  location text,
  work_arrangement public.work_arrangement,
  employment_type public.employment_type,
  experience_level public.experience_level,
  pay_min numeric check (pay_min >= 0),
  pay_max numeric check (pay_max >= 0),
  pay_currency text not null default 'INR' check (pay_currency ~ '^[A-Z]{3}$'),
  pay_period public.pay_period,
  is_demo boolean not null default false,
  status public.job_status not null default 'draft',
  search tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jobs_pay_range check (
    pay_min is null or pay_max is null or pay_max >= pay_min
  )
);

create index jobs_status_created_at_idx on public.jobs (status, created_at desc);
create index jobs_category_idx on public.jobs (category);
create index jobs_location_idx on public.jobs (location);
create index jobs_posted_by_idx on public.jobs (posted_by);
create index jobs_organization_id_idx on public.jobs (organization_id);
create index jobs_search_idx on public.jobs using gin (search);

create table public.worker_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  headline text check (char_length(headline) <= 120),
  bio text check (char_length(bio) <= 4000),
  skills text[] not null default '{}',
  location text,
  preferred_work_types public.employment_type[] not null default '{}',
  availability text,
  experience jsonb not null default '[]'::jsonb
    check (jsonb_typeof(experience) = 'array'),
  portfolio jsonb not null default '[]'::jsonb
    check (jsonb_typeof(portfolio) = 'array'),
  resume_path text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint worker_profiles_resume_owner check (
    resume_path is null or resume_path like id::text || '/%'
  )
);

create index worker_profiles_is_public_idx on public.worker_profiles (is_public);
create index worker_profiles_skills_idx on public.worker_profiles using gin (skills);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  worker_id uuid not null references public.profiles (id) on delete cascade,
  cover_note text check (char_length(cover_note) <= 4000),
  resume_path text,
  status public.application_status not null default 'submitted',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, worker_id),
  constraint applications_resume_owner check (
    resume_path is null or resume_path like worker_id::text || '/%'
  )
);

create index applications_job_id_idx on public.applications (job_id);
create index applications_worker_id_idx on public.applications (worker_id);

create table public.saved_jobs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create index saved_jobs_job_id_idx on public.saved_jobs (job_id);

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

-- Keeps updated_at honest without trusting the client.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

create trigger worker_profiles_set_updated_at
  before update on public.worker_profiles
  for each row execute function public.set_updated_at();

create trigger applications_set_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- An application is between one worker and one job for its whole life.
-- Employers may only move status; the applicant's note and resume stay fixed.
create or replace function public.protect_application_identity()
returns trigger
language plpgsql
as $$
begin
  if new.job_id <> old.job_id or new.worker_id <> old.worker_id then
    raise exception 'application job_id and worker_id are immutable'
      using errcode = '22000';
  end if;

  if (select auth.uid()) is not null
     and (select auth.uid()) is distinct from old.worker_id
     and (
       new.cover_note is distinct from old.cover_note
       or new.resume_path is distinct from old.resume_path
     ) then
    raise exception 'only application status can be changed by the employer'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Full-text index content. A trigger (rather than a generated column)
-- because array_to_string is not IMMUTABLE.
create or replace function public.jobs_update_search()
returns trigger
language plpgsql
as $$
begin
  new.search :=
    setweight(to_tsvector('english', coalesce(new.title, '')), 'A') ||
    setweight(
      to_tsvector(
        'english',
        coalesce(new.company_name, '') || ' ' || coalesce(new.category, '')
      ),
      'B'
    ) ||
    setweight(
      to_tsvector(
        'english',
        coalesce(new.description, '') || ' ' ||
        array_to_string(coalesce(new.responsibilities, '{}'), ' ') || ' ' ||
        array_to_string(coalesce(new.requirements, '{}'), ' ')
      ),
      'C'
    );
  return new;
end;
$$;

create trigger jobs_update_search
  before insert or update on public.jobs
  for each row execute function public.jobs_update_search();

create trigger applications_identity_immutable
  before update on public.applications
  for each row execute function public.protect_application_identity();

-- Role checks used by policies. SECURITY INVOKER on purpose: these read only
-- the caller's own profile and do not need to bypass RLS.
create or replace function public.is_employer()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid()) and role = 'employer'
  );
$$;

create or replace function public.owns_organization(target_organization_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.organizations
    where id = target_organization_id
      and owner_id = (select auth.uid())
  );
$$;

-- Creates a profile for every new auth user. The role is taken from sign-up
-- metadata and is otherwise self-declared; workers also get a (private-by-
-- default) worker profile.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role public.user_role;
begin
  requested_role := case
    when new.raw_user_meta_data ->> 'role' = 'employer' then 'employer'::public.user_role
    else 'worker'::public.user_role
  end;

  insert into public.profiles (id, role, display_name)
  values (
    new.id,
    requested_role,
    nullif(
      left(
        coalesce(
          new.raw_user_meta_data ->> 'display_name',
          new.raw_user_meta_data ->> 'full_name',
          split_part(coalesce(new.email, ''), '@', 1)
        ),
        80
      ),
      ''
    )
  )
  on conflict (id) do nothing;

  if requested_role = 'worker' then
    insert into public.worker_profiles (id)
    values (new.id)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public;
revoke execute on function public.handle_new_user() from anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.categories enable row level security;
alter table public.jobs enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.applications enable row level security;
alter table public.saved_jobs enable row level security;

-- Profiles: any signed-in user can see the small public surface (display name,
-- avatar, role). Only the owner can write.
create policy "Profiles are readable by signed-in users"
  on public.profiles for select
  to authenticated
  using (true);

create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Organizations: public read, employer-owner write.
create policy "Organizations are publicly readable"
  on public.organizations for select
  to anon, authenticated
  using (true);

create policy "Employers can create organizations"
  on public.organizations for insert
  to authenticated
  with check (owner_id = (select auth.uid()) and public.is_employer());

create policy "Owners can update organizations"
  on public.organizations for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners can delete organizations"
  on public.organizations for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- Categories: public read. Writes are service-role only (no policy).
create policy "Categories are publicly readable"
  on public.categories for select
  to anon, authenticated
  using (true);

-- Jobs: published jobs are public; drafts belong to their poster.
create policy "Published jobs are public"
  on public.jobs for select
  to anon, authenticated
  using (
    status = 'published'
    or posted_by = (select auth.uid())
    or public.owns_organization(organization_id)
  );

create policy "Employers can post jobs"
  on public.jobs for insert
  to authenticated
  with check (
    posted_by = (select auth.uid())
    and public.is_employer()
    and (organization_id is null or public.owns_organization(organization_id))
  );

create policy "Posters can update their jobs"
  on public.jobs for update
  to authenticated
  using (
    posted_by = (select auth.uid())
    or public.owns_organization(organization_id)
  )
  with check (
    posted_by = (select auth.uid())
    or public.owns_organization(organization_id)
  );

create policy "Posters can delete their jobs"
  on public.jobs for delete
  to authenticated
  using (
    posted_by = (select auth.uid())
    or public.owns_organization(organization_id)
  );

-- Worker profiles: public profiles are readable by signed-in users; the owner
-- can always read and write their own row.
create policy "Public worker profiles are readable"
  on public.worker_profiles for select
  to authenticated
  using (is_public or id = (select auth.uid()));

create policy "Workers can insert their own profile"
  on public.worker_profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "Workers can update their own profile"
  on public.worker_profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Applications: the worker sees their own; employers see applications to
-- their jobs. Demo jobs never accept applications.
create policy "Workers and job owners can read applications"
  on public.applications for select
  to authenticated
  using (
    worker_id = (select auth.uid())
    or exists (
      select 1
      from public.jobs j
      left join public.organizations o on o.id = j.organization_id
      where j.id = job_id
        and (
          j.posted_by = (select auth.uid())
          or o.owner_id = (select auth.uid())
        )
    )
  );

create policy "Workers can apply to published non-demo jobs"
  on public.applications for insert
  to authenticated
  with check (
    worker_id = (select auth.uid())
    and status = 'submitted'
    and not public.is_employer()
    and exists (
      select 1
      from public.jobs j
      left join public.organizations o on o.id = j.organization_id
      where j.id = job_id
        and j.status = 'published'
        and not j.is_demo
        and j.posted_by is distinct from (select auth.uid())
        and o.owner_id is distinct from (select auth.uid())
    )
  );

create policy "Job owners can update application status"
  on public.applications for update
  to authenticated
  using (
    exists (
      select 1
      from public.jobs j
      left join public.organizations o on o.id = j.organization_id
      where j.id = job_id
        and (
          j.posted_by = (select auth.uid())
          or o.owner_id = (select auth.uid())
        )
    )
  )
  with check (
    exists (
      select 1
      from public.jobs j
      left join public.organizations o on o.id = j.organization_id
      where j.id = job_id
        and (
          j.posted_by = (select auth.uid())
          or o.owner_id = (select auth.uid())
        )
    )
  );

create policy "Workers can withdraw applications"
  on public.applications for delete
  to authenticated
  using (worker_id = (select auth.uid()));

-- Saved jobs: strictly per-user.
create policy "Users can read their saved jobs"
  on public.saved_jobs for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can save jobs"
  on public.saved_jobs for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can unsave jobs"
  on public.saved_jobs for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage: private resume bucket
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  5242880,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

-- Files live at resumes/<user_id>/<file>. Owners can read and write only
-- their own folder. Employers receive short-lived signed URLs from the
-- resume-download-url Edge Function after ownership is checked there.
create policy "Owners can upload resumes"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Owners can read their resumes"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Owners can update their resumes"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Owners can delete their resumes"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
