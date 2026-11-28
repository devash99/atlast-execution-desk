-- Run the reminder job every day at 8:00 AM India time, which is 02:30 UTC (India has no
-- daylight saving). pg_cron runs inside the database, so no key or outside service is needed.
-- Skipped where pg_cron isn't available, such as a plain local PostgreSQL used for tests.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    -- scheduling the same name again replaces the job instead of adding a second one
    perform cron.schedule('daily-reminders', '30 2 * * *', 'select app.run_reminders(''schedule'')');
  end if;
end $$;
