-- ---------------------------------------------------------------------------
-- Public directory and applicant visibility
--
-- The people directory is public: anyone can read profiles that their owner
-- has published. Separately, an employer who owns a job must be able to read
-- the worker profiles of the people who applied to that job, even when those
-- profiles are not public.
-- ---------------------------------------------------------------------------

-- Published worker profiles are readable without an account.
create policy "Public worker profiles are publicly readable"
  on public.worker_profiles for select
  to anon
  using (is_public);

-- Display names for published worker profiles are readable without an account.
create policy "Public worker display names are readable"
  on public.profiles for select
  to anon
  using (
    exists (
      select 1
      from public.worker_profiles w
      where w.id = profiles.id
        and w.is_public
    )
  );

-- Job owners can read the profiles of the people who applied to their jobs.
create policy "Job owners can read applicant profiles"
  on public.worker_profiles for select
  to authenticated
  using (
    exists (
      select 1
      from public.applications a
      join public.jobs j on j.id = a.job_id
      left join public.organizations o on o.id = j.organization_id
      where a.worker_id = worker_profiles.id
        and (
          j.posted_by = (select auth.uid())
          or o.owner_id = (select auth.uid())
        )
    )
  );
