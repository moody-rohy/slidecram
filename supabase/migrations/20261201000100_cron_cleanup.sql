-- Daily auto-delete of decks older than 30 days, using pg_cron (available on
-- the Supabase free tier). The app also calls delete_expired() after each new
-- deck as a fallback, so expiry works even if pg_cron is disabled.

create extension if not exists pg_cron;

select cron.unschedule('slidecram-delete-expired')
where exists (select 1 from cron.job where jobname = 'slidecram-delete-expired');

select cron.schedule('slidecram-delete-expired', '17 3 * * *', $$select public.delete_expired()$$);
