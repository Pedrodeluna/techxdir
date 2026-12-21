-- Allow non-Luma discovery aggregators (TechConf and GDG Spain) in
-- import_suggestions and public.events so weekly discovery surfaces Spanish
-- tech events beyond Luma and admins can accept them with the same flow.
alter table public.import_suggestions drop constraint import_suggestions_kind_check;
alter table public.import_suggestions add constraint import_suggestions_kind_check
  check (kind in ('luma_calendar', 'luma_event', 'techconf_event', 'gdg_event'));

alter table public.events drop constraint events_external_kind_check;
alter table public.events add constraint events_external_kind_check
  check (external_kind in ('luma', 'meetup', 'itnig', 'techconf', 'gdg'));
