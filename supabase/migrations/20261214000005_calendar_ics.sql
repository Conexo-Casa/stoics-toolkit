-- Read-only iCal feeds (e.g. Google Calendar's secret address) next to CalDAV.
-- For kind = 'ics' the feed URL is a secret: it lives encrypted in password_enc,
-- calendar_url holds only a display label, and username is unused.
alter table public.caldav_accounts
  add column if not exists kind text not null default 'caldav';
alter table public.caldav_accounts
  drop constraint if exists caldav_accounts_kind_check;
alter table public.caldav_accounts
  add constraint caldav_accounts_kind_check check (kind in ('caldav', 'ics'));
alter table public.caldav_accounts
  alter column username drop not null;
