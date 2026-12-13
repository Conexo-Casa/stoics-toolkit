-- One shared "view from above" note per day, built from public science/nature
-- news feeds. Shared by all users (contains no personal data); generated once
-- and cached here. Readable by anyone signed in; written by edge functions only.
create table if not exists public.daily_perspective (
  day date primary key,
  perspective jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.daily_perspective enable row level security;
create policy "read perspective" on public.daily_perspective for select to authenticated using (true);
