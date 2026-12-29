-- Before running, create Vault secrets tuna_edge_url and tuna_cron_secret
-- with the deployed function URL and the distinct cron authentication secret.
-- Never commit an actual credential.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('tuna-reminders', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='tuna_edge_url' limit 1),
    headers := jsonb_build_object('Content-Type','application/json','x-tuna-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name='tuna_cron_secret' limit 1)),
    body := '{"admin":"remind"}'::jsonb,
    timeout_milliseconds := 30000
  ) where exists (
    select 1 from public.patience_learners
    where state->>'reminderAt' is not null
      and state->>'reminderAt' <= to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );
$job$);
