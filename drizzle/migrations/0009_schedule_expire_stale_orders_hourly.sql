CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('leziva-expire-stale-orders', '0 * * * *', $$SELECT public.expire_stale_orders()$$);