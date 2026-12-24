-- HifdhHabit accounts. Run once in Supabase: SQL Editor > New query > Run.
-- One row for each person, holding their setup and what they have revised.
create table public.progress (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  setup jsonb not null,
  log jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  check (octet_length(setup::text) < 20000 and octet_length(log::text) < 2000000)
);

-- People can only see and change their own row. Visitors who aren't signed in can't see anything.
alter table public.progress enable row level security;
revoke all on public.progress from anon, authenticated;
grant select on public.progress to authenticated;
grant insert (setup, log), update (setup, log, version, updated_at) on public.progress to authenticated;
create policy "People can read their own progress"
  on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "People can save their own progress"
  on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "People can update their own progress"
  on public.progress for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Lets people delete their own account, and their saved progress with it
create function public.delete_my_account() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = (select auth.uid()) $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
