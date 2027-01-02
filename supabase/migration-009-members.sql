-- Migration: multiple members, each with their own data (run once).
--
-- Before running: invite the new member in Supabase (Authentication -> Users ->
-- Invite user) so they have a user id, then put that id and their details in the
-- "Members" section below.
--
-- * profiles: one row per member (name, program type). Only members get in.
-- * Every table gets user_id (default auth.uid()); existing rows become the owner's.
-- * Members can read each other's rows (to see progress) and write only their own.
-- * routine_exercises / routine_logs: programs of fixed sets x rep range at RPE.

-- ---------- members ----------
create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  program text not null default 'sbs' check (program in ('sbs', 'routine')),
  created_at timestamptz default now()
);

-- Owner: the GitHub account the app was locked to.
insert into profiles (user_id, name, program)
select i.user_id, 'Jordan', 'sbs' from auth.identities i
where i.provider = 'github' and i.provider_id = '31107239'
on conflict (user_id) do nothing;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.user_id = auth.uid());
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;

-- ---------- routine programs ----------
create table if not exists routine_exercises (
  id serial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day int not null,
  position int not null,
  name text not null,
  kind text not null check (kind in ('weighted', 'negative', 'carry', 'controlled')),
  sets int not null,
  rep_min int not null,
  rep_max int not null,
  rep_unit text not null default 'reps',   -- reps, reps/leg, reps/side, sec
  target text,                              -- e.g. 'RPE 7–8', 'Timed progression'
  increment numeric default 5,
  unique (user_id, day, position)
);

create table if not exists routine_logs (
  id serial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  day int,
  exercise_id int not null references routine_exercises(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,  -- {weight, reps[], rpe} | {secs[], reps_per_set} | {weight, secs[]}
  updated_at timestamptz default now()
);
create index if not exists routine_logs_user_date on routine_logs (user_id, date);

-- ---------- owner column on every table; existing rows go to the owner ----------
do $$
declare
  t text;
  owner_id uuid := (select i.user_id from auth.identities i where i.provider = 'github' and i.provider_id = '31107239');
begin
  foreach t in array array['settings','lifts','program_days','logs','accessories','cycles','offday_logs'] loop
    execute format('alter table %I add column if not exists user_id uuid references auth.users(id) on delete cascade', t);
    execute format('update %I set user_id = %L where user_id is null', t, owner_id);
    execute format('alter table %I alter column user_id set default auth.uid()', t);
    execute format('alter table %I alter column user_id set not null', t);
  end loop;
end $$;

-- ---------- access: read all members' rows, write only your own ----------
do $$
declare t text;
begin
  foreach t in array array['settings','lifts','program_days','logs','accessories','cycles','offday_logs','routine_exercises','routine_logs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists owner_all on %I', t);
    execute format('drop policy if exists member_read on %I', t);
    execute format('drop policy if exists own_write on %I', t);
    execute format('create policy member_read on %I for select to authenticated using (public.is_member())', t);
    execute format('create policy own_write on %I for all to authenticated using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid() and public.is_member())', t);
  end loop;
end $$;

alter table profiles enable row level security;
drop policy if exists member_read on profiles;
drop policy if exists own_update on profiles;
create policy member_read on profiles for select to authenticated using (public.is_member());
create policy own_update on profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Members: partner (fill in the invited user's id) ----------
-- insert into profiles (user_id, name, program) values ('<partner-user-id>', '<name>', 'routine');
-- Then seed her program with supabase/seed-partner-routine.sql (same user id).
