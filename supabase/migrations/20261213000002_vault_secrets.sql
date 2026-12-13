-- Runtime configuration secrets (OpenRouter key, VAPID keys, CalDAV encryption
-- key, cron secret) can live either as Edge Function secrets (env vars) or in
-- Supabase Vault under the prefix "stoic_". Functions check env first, then
-- Vault through this service-role-only accessor. Self-hosters can use either.
create extension if not exists supabase_vault;

create or replace function public.app_secret(p_name text) returns text
language sql security definer stable set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'stoic_' || p_name limit 1
$$;
revoke all on function public.app_secret(text) from public, anon, authenticated;
grant execute on function public.app_secret(text) to service_role;
