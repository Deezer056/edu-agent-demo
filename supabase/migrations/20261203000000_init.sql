-- edu-agent-demo schema
-- Three ideas live here:
--   1. Every row belongs to a school (tenant) and an owner.
--   2. Row-level security (RLS) decides who can read/change what. The AI agent
--      runs as the logged-in user, so it gets exactly the same permissions.
--   3. Tasks + audit log record what the agent proposed, what was confirmed,
--      and what happened.

create extension if not exists "pgcrypto";

-- Schools (tenants) ---------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

insert into public.schools (id, name)
values ('00000000-0000-0000-0000-000000000001', 'Demo High School');

-- Profiles: one per auth user ----------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  school_id uuid not null references public.schools (id),
  full_name text not null,
  role text not null default 'teacher' check (role in ('teacher', 'admin'))
);

-- New sign-ups join the demo school automatically.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, school_id, full_name)
  values (
    new.id,
    '00000000-0000-0000-0000-000000000001',
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper used by policies: the current user's school.
create or replace function public.my_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid();
$$;

-- Lesson plans ---------------------------------------------------------------
create table public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default public.my_school_id() references public.schools (id),
  owner_id uuid not null default auth.uid() references auth.users (id),
  title text not null,
  subject text not null,
  year_group text not null,
  objectives text[] not null default '{}',
  activities text[] not null default '{}',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Tasks: one per assistant request (the agent's "task state") ---------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id),
  request text not null,
  status text not null default 'running'
    check (status in ('running', 'awaiting_confirmation', 'executing', 'done', 'failed', 'cancelled')),
  pending_action jsonb,        -- { tool, input, preview } waiting for Confirm
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Audit log: append-only record of every write -------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  school_id uuid not null default public.my_school_id() references public.schools (id),
  task_id uuid references public.tasks (id),
  action text not null,        -- tool name, e.g. create_lesson_plan
  outcome text not null check (outcome in ('success', 'denied', 'error')),
  target_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);

-- Row-level security ---------------------------------------------------------
alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.lesson_plans enable row level security;
alter table public.tasks enable row level security;
alter table public.audit_log enable row level security;

create policy "see own school" on public.schools
  for select using (id = public.my_school_id());

create policy "see colleagues" on public.profiles
  for select using (school_id = public.my_school_id());

-- Teachers can READ every plan in their school...
create policy "read school plans" on public.lesson_plans
  for select using (school_id = public.my_school_id());

-- ...but only CREATE, EDIT or DELETE their own (admins can edit any in their school).
create policy "create own plans" on public.lesson_plans
  for insert with check (owner_id = auth.uid() and school_id = public.my_school_id());

create policy "edit own plans" on public.lesson_plans
  for update using (
    school_id = public.my_school_id()
    and (owner_id = auth.uid()
         or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  )
  with check (school_id = public.my_school_id());

create policy "delete own plans" on public.lesson_plans
  for delete using (owner_id = auth.uid());

create policy "own tasks" on public.tasks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Audit log: you can add entries as yourself and read your school's log.
-- No update/delete policies, so entries cannot be changed or removed.
create policy "write own audit entries" on public.audit_log
  for insert with check (user_id = auth.uid() and school_id = public.my_school_id());

create policy "read school audit log" on public.audit_log
  for select using (school_id = public.my_school_id());
