-- Bolna call results: read back every 10 minutes (10 am – 8 pm India time) from Bolna's call history,
-- so a call's outcome, summary and recording reach Dialpro even if Bolna's webhook doesn't arrive.
-- Applied 12 Dec 2026. The token is read from integration_secrets at run time (nurture.sql), never stored here.
select cron.unschedule('ai-sync') where exists (select 1 from cron.job where jobname = 'ai-sync');
select cron.schedule('ai-sync', '5-55/10 4-14 * * *', $$
  select net.http_post(
    url := 'https://yyrovakknsuanlolrlth.supabase.co/functions/v1/ai-webhook',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select value->>'token' from public.integration_secrets where key = 'nurture_cron')),
    body := '{"action":"sync"}'::jsonb,
    timeout_milliseconds := 120000)
$$);
