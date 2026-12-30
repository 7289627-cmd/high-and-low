-- High & Low: keep only 180 days of statistics and reports, as the privacy page promises.
-- Paste the whole file into the Supabase SQL editor and press Run. Safe to run more than once: a job with the same name is replaced.
-- It needs the table "events" (events.sql, then events_v2.sql).
--
-- The oldest rows are from November 14, 2026, so nothing is deleted before May 13, 2027.

-- 1) The scheduler. Supabase: https://supabase.com/docs/guides/cron/install
create extension if not exists pg_cron with schema pg_catalog;

-- 2) Every night at 4:17 (GMT): delete rows older than 180 days, and the scheduler's own old notes.
select cron.schedule('hl-180-days', '17 4 * * *', $$delete from public.events where at < now() - interval '180 days'$$);
select cron.schedule('hl-cron-notes', '27 4 * * *', $$delete from cron.job_run_details where end_time < now() - interval '30 days'$$);

-- 3) Do people come back? Since version 1.0.12 nobody has a lasting ID. "d" is how many days ago that phone first played.
create or replace view public.comeback with (security_invoker = true) as
select (at at time zone 'utc')::date as day,
  count(*) filter (where props->>'d' = '0') as first_day,
  count(*) filter (where props->>'d' = '1') as day_1,
  count(*) filter (where props->>'d' = '3') as day_3,
  count(*) filter (where props->>'d' = '7') as day_7,
  count(*) as visits
from public.events
where ev = 'open' and props->>'v' = '2'
group by 1 order by 1 desc;
revoke all on public.comeback from anon, authenticated;

-- 4) Reports about players, newest first. "player" is the ID to put into banned.json, see dev/store/safety.md.
create or replace view public.reports with (security_invoker = true) as
select at, props->>'nm' as shown_name, props->>'p' as player, props->>'k' as open_1_friends_2, props->>'n' as players_n
from public.events where ev = 'report' order by at desc;
revoke all on public.reports from anon, authenticated;

-- 5) Check: this must list two jobs.
select jobname, schedule, active from cron.job order by jobname;

-- A deletion request by mail (put in the ID from the mail, then remove the leading "-- "):
-- delete from public.events where ev = 'report' and props->>'p' = 'PLAYER ID';
-- delete from public.events where sid = 'STATISTICS ID';
