-- Morning reminders: every 15 minutes, ask daily-plan (scheduler mode) to send
-- the reminder to users whose local reminder time has arrived. The shared
-- secret is read from Vault at run time, so it never appears in cron.job.
-- Verify real HTTP results in net._http_response (cron "succeeded" only means
-- the request was queued).
create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function public.run_daily_reminders() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  sec text;
  base text := 'https://kanzvvnhilhzjkukrjij.supabase.co';
begin
  select decrypted_secret into sec from vault.decrypted_secrets where name = 'stoic_CRON_SECRET';
  if sec is null then raise warning 'stoic_CRON_SECRET missing'; return null; end if;
  return net.http_post(
    url := base || '/functions/v1/daily-plan',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', sec),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end $$;
revoke all on function public.run_daily_reminders() from public, anon, authenticated;

do $$ begin perform cron.unschedule('stoic-daily-reminders'); exception when others then null; end $$;
select cron.schedule('stoic-daily-reminders', '*/15 * * * *', 'select public.run_daily_reminders()');
