-- The 14 unsure calendars of the 2026-12-20 curation, decided by the user one by one:
-- Ahead Events and SpaceXSI Madrid followed as sources, the rest dismissed.
begin;
insert into public.orgs(id,name) values('ahead-events','Ahead Events');
insert into public.event_sources(org_id,kind,url,external_id,name,country_filter,enabled) values('ahead-events','luma_calendar','https://luma.com/ahead.events','cal-sZd14b9skv8EGxm','Ahead Events','ES',true);
update public.import_suggestions set status='accepted' where id='d9a43041-e10a-4d45-9d9e-9b279227b460' and status='pending';
insert into public.orgs(id,name) values('spacexsi-madrid','SpaceXSI Madrid');
insert into public.event_sources(org_id,kind,url,external_id,name,country_filter,enabled) values('spacexsi-madrid','luma_calendar','https://luma.com/spacexai-madrid','cal-puGBkLJUtS1rPRN','SpaceXSI for Madrid, Spain','ES',true);
update public.import_suggestions set status='accepted' where id='bae928a3-4417-4c03-974c-07c543258886' and status='pending';
update public.import_suggestions set status='dismissed' where status='pending' and id in ('4df6089c-c7fe-405c-a5d4-41ae7c9eee62','5971a716-ca07-4bfb-a8c2-24d4b56759e5','9a269eb2-50db-49cf-86d2-7ff776caac1f','47cb7348-23b9-41ff-a0ec-04f4c76bdc74','0cf8d1f1-3ac7-496c-a4be-a39ef4a1bfb8','da4f8a86-17ad-4d1b-b177-d5c5dc19e35d','c64d41af-f66d-42d7-9bd5-19f06a34aa31','3f893cb3-5ccb-43ad-992b-d90f2b0a89d5','42d2e63f-5bf0-40a4-a11b-83573bc9fcd1','f3bd3746-0860-4519-8ea4-6044e2c575b3','c3984a2d-96de-44f5-a2fe-4590995ad05d','9e559a20-2ad6-430f-8364-6b61444029d8');
commit;
