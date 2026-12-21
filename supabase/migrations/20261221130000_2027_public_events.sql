-- Verified 2026-12-21: 27 confirmed 2027 tech events in Spain from TechConf
-- (techconf.es OpenTechEvents JSON), GDG Spain (gdg.community.dev live API)
-- and official organizer websites. Sources: docs/event-sources.md.
-- One DO statement keeps locks, temporary tables and inserts in one atomic
-- operation even when the runner does not supply an outer transaction.
-- Insert only: never overwrite manual edits, activate ingestion or alter roles.
do $catalog$
begin
set local lock_timeout = '5s';
set local statement_timeout = '30s';
lock table public.orgs, public.events in share row exclusive mode;

create temporary table event_catalog_orgs (id text, name text) on commit drop;
insert into event_catalog_orgs (id, name) values
  ('gdg-madrid', 'GDG Madrid'),
  ('bilbostack', 'BilboStack'),
  ('barcelona-hackathon', 'Barcelona Hackathon'),
  ('hackon', 'HackOn'),
  ('gdg-la-rioja', 'GDG La Rioja'),
  ('talent-arena', 'Talent Arena'),
  ('4yfn', '4YFN · MWC Barcelona'),
  ('rootedcon', 'RootedCON'),
  ('using-std-cpp', 'using std::cpp'),
  ('cncf', 'CNCF'),
  ('pintega-conf', 'Píntega Conf'),
  ('gen-ai-summit-eu', 'GenAI Summit EU'),
  ('qatest', 'QA&TEST'),
  ('spring-io', 'Spring I/O'),
  ('salmorejo-tech', 'Salmorejo Tech'),
  ('codemotion', 'Codemotion'),
  ('expoqa', 'expo:QA'),
  ('wordcamp-europe', 'WordCamp Europe'),
  ('lechazoconf', 'LechazoConf'),
  ('south-summit', 'South Summit'),
  ('des-show', 'DES · Digital Enterprise Show'),
  ('devbcn', 'DevBcn'),
  ('frontier-alicante', 'Frontier Alicante'),
  ('ai-summit-barcelona', 'AI Summit Barcelona'),
  ('startup-valencia', 'Startup Valencia'),
  ('nerdearla', 'Nerdearla');

-- Fail atomically rather than attach events to an ambiguous organization.
if exists (
  select 1 from event_catalog_orgs s
  where (select count(*) from public.orgs o
         where o.id = s.id or lower(trim(o.name)) = lower(trim(s.name))) > 1
) then
  raise exception 'Ambiguous organization: resolve catalog matches before migrating';
end if;

create temporary table event_catalog_org_map on commit drop as
select s.id, coalesce(
  (select o.id from public.orgs o
   where o.id = s.id or lower(trim(o.name)) = lower(trim(s.name)) limit 1),
  s.id
) as target_id
from event_catalog_orgs s;

insert into public.orgs (id, name)
select m.target_id, s.name
from event_catalog_orgs s join event_catalog_org_map m using (id)
on conflict (id) do nothing;

create temporary table event_catalog_rows
  (like public.events including defaults) on commit drop;
insert into event_catalog_rows (
  id, org_id, name, short, city, starts_on, ends_on, url,
  kind, color, status, starts_at, ends_at, external_kind, external_id
) values
  ('gdg-madrid-bbdd-robots-gemini-27', 'gdg-madrid',
   'Bases de datos sin miedo y robots que razonan con Gemini', 'GDG Madrid · BBDD y Gemini',
   'Madrid', '2027-01-20', null,
   'https://gdg.community.dev/events/details/google-gdg-madrid-presents-bases-de-datos-sin-miedo-y-robots-que-razonan-con-gemini/',
   'Comunidad', '#ff4d00', 'published', '2027-01-20T18:45:00+01:00', '2027-01-20T21:00:00+01:00',
   'gdg', 'gdg:138259'),
  ('bilbostack-27', 'bilbostack',
   'BilboStack 2027', 'BilboStack',
   'Bilbao', '2027-01-30', null, 'https://bilbostack.com',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:bilbostack-bilbao-2027'),
  ('barcelona-hackathon-27', 'barcelona-hackathon',
   'Barcelona Hackathon 2027', 'Barcelona Hackathon',
   'Barcelona', '2027-02-12', '2027-02-14', 'https://www.barcelonahackathon.com/',
   'Hackathon', '#ff4d00', 'published', null, null,
   null, null),
  ('hackon-27', 'hackon',
   'HackOn 2027', 'HackOn',
   'Madrid', '2027-02-19', '2027-02-20', 'https://hackon.es/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('coderioja-27', 'gdg-la-rioja',
   'CodeRioja 2027', 'CodeRioja',
   'Logroño', '2027-02-27', null, 'https://www.coderioja.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:code-rioja-la-rioja-2027'),
  ('talent-arena-27', 'talent-arena',
   'Talent Arena 2027', 'Talent Arena',
   'Barcelona', '2027-03-01', '2027-03-03', 'https://talentarena.tech/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:talent-arena-barcelona-2027'),
  ('4yfn-27', '4yfn',
   '4YFN 2027 · MWC Barcelona', '4YFN · MWC',
   'Barcelona', '2027-03-01', '2027-03-04', 'https://www.4yfn.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('rootedcon-27', 'rootedcon',
   'RootedCON 2027', 'RootedCON',
   'Madrid', '2027-03-04', '2027-03-06', 'https://www.rootedcon.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:rootedcon-madrid-2027'),
  ('using-std-cpp-27', 'using-std-cpp',
   'using std::cpp 2027', 'using std::cpp',
   'Madrid', '2027-03-08', '2027-03-10', 'https://eventos.uc3m.es/156032/detail/using-std-cpp-2027.html',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('kubecon-europe-27', 'cncf',
   'KubeCon + CloudNativeCon Europe 2027', 'KubeCon Europe',
   'Barcelona', '2027-03-15', '2027-03-18', 'https://events.linuxfoundation.org/kubecon-cloudnativecon-europe/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('pintega-conf-27', 'pintega-conf',
   'Píntega Conf 2027', 'Píntega Conf',
   'A Coruña', '2027-04-09', '2027-04-10', 'https://www.lareiraconf.es/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:pintega-conf-a-coruna-2027'),
  ('gen-ai-summit-eu-27', 'gen-ai-summit-eu',
   'Gen AI Summit 2027', 'Gen AI Summit',
   'Valencia', '2027-04-13', '2027-04-14', 'https://genaisummit.eu/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:gen-ai-summit-valencia-2027'),
  ('qatest-safety-cybersecurity-27', 'qatest',
   'QA&Test Safety & Cybersecurity 2027', 'QA&Test Safety',
   'Madrid', '2027-04-21', '2027-04-22', 'https://safety.qatest.org/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:qatest-safety-cybersecurity-madrid-2027'),
  ('spring-io-27', 'spring-io',
   'Spring I/O 2027', 'Spring I/O',
   'Valencia', '2027-04-28', '2027-04-30', 'https://2027.springio.net/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('salmorejotech-27', 'salmorejo-tech',
   'Salmorejo Tech 2027', 'Salmorejo Tech',
   'Córdoba', '2027-05-07', null, 'https://salmorejo.tech/2027/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:salmorejo-tech-cordoba-2027'),
  ('codemotion-madrid-27', 'codemotion',
   'Codemotion Madrid 2027', 'Codemotion Madrid',
   'Madrid', '2027-05-12', '2027-05-13', 'https://conferences.codemotion.com/madrid/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:codemotion-madrid-2027'),
  ('expoqa-27', 'expoqa',
   'expo:QA 2027', 'expo:QA',
   'Madrid', '2027-05-25', '2027-05-27', 'https://expoqa.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:expoqa-madrid-2027'),
  ('wordcamp-europe-27', 'wordcamp-europe',
   'WordCamp Europe 2027', 'WordCamp Europe',
   'Málaga', '2027-05-27', '2027-05-29', 'https://europe.wordcamp.org/2027/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('lechazoconf-27', 'lechazoconf',
   'LechazoConf 2027', 'LechazoConf',
   'Valladolid', '2027-05-29', null, 'https://lechazoconf.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:lechazoconf-valladolid-2027'),
  ('south-summit-madrid-27', 'south-summit',
   'South Summit 2027', 'South Summit',
   'Madrid', '2027-06-02', '2027-06-04', 'https://www.southsummit.io/e/madrid',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:south-summit-madrid-2027'),
  ('des-malaga-27', 'des-show',
   'DES Málaga 2027', 'DES Málaga',
   'Málaga', '2027-06-08', '2027-06-09', 'https://www.des-show.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('devbcn-27', 'devbcn',
   'DevBcn 2027', 'DevBcn',
   'Barcelona', '2027-07-06', '2027-07-07', 'https://www.devbcn.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('frontier-alicante-27', 'frontier-alicante',
   'Frontier Alicante 2027', 'Frontier Alicante',
   'Alicante', '2027-09-30', '2027-10-02', 'https://frontieralicante.com/',
   'Frontend', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:frontier-alicante-alicante-2027'),
  ('ai-summit-barcelona-27', 'ai-summit-barcelona',
   'AI Summit Barcelona 2027', 'AI Summit BCN',
   'Barcelona', '2027-10-14', '2027-10-15', 'https://aisummitbarcelona.com/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('vds-27', 'startup-valencia',
   'VDS 2027', 'VDS',
   'Valencia', '2027-10-20', '2027-10-21', 'https://startupvalencia.org/es/vds/',
   'Conferencia', '#ff4d00', 'published', null, null,
   null, null),
  ('qatest-embedded-27', 'qatest',
   'QA&Test Embedded 2027', 'QA&Test Embedded',
   'Bilbao', '2027-10-20', '2027-10-22', 'https://embedded.qatest.org/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:qatest-embedded-bilbao-2027'),
  ('nerdearla-espana-27', 'nerdearla',
   'Nerdearla España 2027', 'Nerdearla España',
   'Madrid', '2027-11-03', '2027-11-05', 'https://nerdearla.es/',
   'Conferencia', '#ff4d00', 'published', null, null,
   'techconf', 'techconf:nerdearla-madrid-2027');

-- IDs preserve manual edits; external identities and normalized URLs or
-- date+city+name also recognize events entered under another catalog ID.
insert into public.events (
  id, org_id, name, short, city, starts_on, ends_on, url,
  kind, color, status, starts_at, ends_at, external_kind, external_id
)
select s.id, m.target_id, s.name, s.short, s.city, s.starts_on, s.ends_on, s.url,
       s.kind, s.color, s.status, s.starts_at, s.ends_at, s.external_kind, s.external_id
from event_catalog_rows s join event_catalog_org_map m on m.id = s.org_id
where not exists (
  select 1 from public.events e
  where e.id = s.id
    or (s.external_id is not null
        and e.external_kind = s.external_kind and e.external_id = s.external_id)
    or (e.starts_on = s.starts_on and lower(trim(e.city)) = lower(trim(s.city))
        and (lower(trim(e.name)) = lower(trim(s.name))
             or (e.url is not null and s.url is not null
                 and rtrim(regexp_replace(lower(e.url), '^https?://(www\.)?', 'https://'), '/')
                   = rtrim(regexp_replace(lower(s.url), '^https?://(www\.)?', 'https://'), '/'))))
)
on conflict (id) do nothing;
end;
$catalog$;
