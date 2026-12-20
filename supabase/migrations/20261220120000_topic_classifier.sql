-- Discovery across Spain and a provider-agnostic topic classifier for its
-- suggestions. The classifier only writes a verdict: nothing is accepted or
-- dismissed automatically yet. It is off until an admin turns it on and the
-- provider's secrets are set on the Edge Functions (CLOUDFLARE_ACCOUNT_ID and
-- CLOUDFLARE_API_TOKEN for Cloudflare Workers AI, JEV_API_KEY for Jev).

-- What discovery saw about each suggestion (calendar description, hosts,
-- upcoming event names), and the classifier's verdict on it.
alter table public.import_suggestions
  add column details       jsonb,
  add column tech_score    double precision check (tech_score between 0 and 1),  -- probability that it is tech
  add column classification jsonb,                                  -- { provider, model, raw, usage }
  add column classified_at timestamptz;

alter table public.sync_runs drop constraint sync_runs_job_check;
alter table public.sync_runs add constraint sync_runs_job_check
  check (job in ('sources', 'discover', 'guests', 'retention', 'classify'));

-- tech from classifier_threshold, not tech up to 1 - threshold, unsure in between.
insert into public.app_settings (key, value) values
  ('classifier_enabled', 'false'::jsonb),
  ('classifier_provider', to_jsonb('cloudflare'::text)),
  ('classifier_model', to_jsonb('@cf/cloudflare/clef-flash'::text)),
  ('classifier_threshold', '0.85'::jsonb)
on conflict (key) do nothing;

-- Whatever discovery left unclassified, every day, only while the classifier is on.
select cron.schedule('ingest-classify', '45 4 * * *', $$
  select public.call_ingest('sync-sources', '{"job":"classify"}')
  where (select value from public.app_settings where key = 'classifier_enabled') = 'true'::jsonb
$$);
