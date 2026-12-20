-- Explicit source activation and first targeted sync, authorized 2026-10-24.
-- This is an operational import, not a migration or a global sync.
DO $itnig$
DECLARE
  source_row public.event_sources;
  matches integer;
  request_id bigint;
BEGIN
  perform set_config('lock_timeout','5s',true);
  perform pg_advisory_xact_lock(hashtext('techxdir:activate-itnig-source'));
  LOCK TABLE public.event_sources IN SHARE ROW EXCLUSIVE MODE;
  if not exists(select 1 from public.orgs where id='itnig' and name='Itnig') then
    raise exception 'Expected existing Itnig organization is missing; refusing attribution';
  end if;
  select count(*) into matches from public.event_sources
    where kind='itnig_ical' or url='https://itnig.net/events/';
  if matches>1 then raise exception 'Ambiguous Itnig source configuration'; end if;
  if matches=1 then
    select * into strict source_row from public.event_sources
      where kind='itnig_ical' or url='https://itnig.net/events/';
    if source_row.org_id<>'itnig' or source_row.kind<>'itnig_ical'
       or source_row.external_id<>'itnig' or source_row.url<>'https://itnig.net/events/' then
      raise exception 'Existing Itnig source does not match the approved identity';
    end if;
    update public.event_sources set enabled=true where id=source_row.id;
  else
    insert into public.event_sources(org_id,kind,url,external_id,name,enabled)
      values('itnig','itnig_ical','https://itnig.net/events/','itnig','Itnig',true)
      returning * into source_row;
  end if;
  request_id:=public.call_ingest('sync-sources',jsonb_build_object('job','sources','source_id',source_row.id));
  if request_id is null then
    raise exception 'Required cron connection configuration is missing; source activation rolled back';
  end if;
  raise notice 'Queued targeted Itnig source synchronization; request %',request_id;
END
$itnig$;
