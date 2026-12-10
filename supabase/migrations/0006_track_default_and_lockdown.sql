-- ============================================================
-- * New jobs get their track from their area, so the fetch tasks don't have to set it:
--   the fractional-CTO task's areas go to 'cto', everything else stays 'data'.
--   A task that sets track explicitly to 'cto' is left alone.
-- * notify_new_jobs() is a trigger function only: nobody may call it through the API.
-- ============================================================

create or replace function jobs_set_track() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.area in ('Fractional/part-time CTO', 'Interim CTO', 'Technical co-founder / equity',
                  'Head/VP of Engineering', 'Technical advisor / consulting',
                  'Architecture review / tech audit', 'AI / data CTO', 'MVP build lead') then
    new.track := 'cto';
  end if;
  return new;
end $$;

drop trigger if exists jobs_set_track on jobs;
create trigger jobs_set_track before insert on jobs
  for each row execute function jobs_set_track();

revoke all on function notify_new_jobs() from public, anon, authenticated;
revoke all on function jobs_set_track()  from public, anon, authenticated;
