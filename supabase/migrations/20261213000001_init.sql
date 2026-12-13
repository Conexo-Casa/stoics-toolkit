-- Stoic's Toolkit — initial schema.
-- Every user-owned table has RLS with owner-only policies. Secrets (CalDAV
-- passwords) live in a table with RLS and NO policies: only edge functions
-- using the service role can touch it, and passwords are AES-GCM encrypted
-- there with a key that exists only as a function secret.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  reminder_time time not null default '07:00',
  reminders_enabled boolean not null default false,
  last_reminder_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile read"   on public.profiles for select using (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id);
create policy "own profile update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
-- last_reminder_date is written by the scheduler only.
revoke update on public.profiles from authenticated;
grant update (display_name, timezone, reminder_time, reminders_enabled, updated_at) on public.profiles to authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- The Stoic's Checklist: the assistant's long-term memory of the user.
create table if not exists public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('value','role','goal','objective','habit','in_control','influence','not_in_control','fact')),
  title text not null check (char_length(title) between 1 and 200),
  detail text check (char_length(detail) <= 2000),
  priority smallint not null default 3 check (priority between 1 and 5),
  status text not null default 'active' check (status in ('active','done','archived')),
  source text not null default 'manual' check (source in ('manual','coach')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists checklist_items_user_idx on public.checklist_items(user_id, status);
alter table public.checklist_items enable row level security;
create policy "own items" on public.checklist_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.coach_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists coach_messages_user_idx on public.coach_messages(user_id, id desc);
alter table public.coach_messages enable row level security;
create policy "own messages read"   on public.coach_messages for select using (auth.uid() = user_id);
create policy "own messages delete" on public.coach_messages for delete using (auth.uid() = user_id);
-- inserts happen in the coach edge function (service role) only.

-- Stoic's Assistant daily plans.
create table if not exists public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null,
  plan jsonb not null,
  done jsonb not null default '[]'::jsonb,
  evening_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_date)
);
alter table public.daily_plans enable row level security;
create policy "own plans read"   on public.daily_plans for select using (auth.uid() = user_id);
create policy "own plans delete" on public.daily_plans for delete using (auth.uid() = user_id);
create policy "own plans update" on public.daily_plans for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke update on public.daily_plans from authenticated;
grant update (done, evening_note, updated_at) on public.daily_plans to authenticated;

-- CalDAV account (service-role only; no policies on purpose).
create table if not exists public.caldav_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  calendar_url text not null,
  username text not null,
  password_enc text not null,
  updated_at timestamptz not null default now()
);
alter table public.caldav_accounts enable row level security;

-- Web Push subscriptions.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "own subs" on public.push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Per-user daily LLM budget (abuse guard for a free public app).
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  calls int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "own usage read" on public.ai_usage for select using (auth.uid() = user_id);

create or replace function public.bump_ai_usage(p_user uuid, p_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into ai_usage(user_id, day, calls) values (p_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set calls = ai_usage.calls + 1
  returning calls into n;
  return n <= p_limit;
end $$;
revoke all on function public.bump_ai_usage(uuid, int) from public, anon, authenticated;
