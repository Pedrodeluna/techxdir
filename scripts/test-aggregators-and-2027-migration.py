"""Apply the discovery aggregators and 2027 catalog migrations in disposable PostgreSQL."""
from pathlib import Path
import os
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
initial = (repo / 'supabase/migrations/20260923120000_init.sql').read_text()
ingest = (repo / 'supabase/migrations/20261013120000_auto_ingest.sql').read_text()
adopt = (repo / 'supabase/migrations/20261016120000_ingest_adopt.sql').read_text()
itnig = (repo / 'supabase/migrations/20261022160000_itnig_source.sql').read_text()
topics = (repo / 'supabase/migrations/20261220120000_topic_classifier.sql').read_text()
provisional = (repo / 'supabase/migrations/20261220140000_provisional_event_dates.sql').read_text()
aggregators = (repo / 'supabase/migrations/20261221120000_discovery_aggregators.sql').read_text()
catalog2027 = (repo / 'supabase/migrations/20261221130000_2027_public_events.sql').read_text()

with tempfile.TemporaryDirectory(prefix='techxdir-2027-') as directory:
    root = Path(directory)
    env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
    def run(args, **kwargs):
        return subprocess.run(args, env=env, text=True, capture_output=True, **kwargs)
    run(['initdb', '-D', str(root / 'data'), '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8'], check=True)
    run(['pg_ctl', '-D', str(root / 'data'), '-l', str(root / 'log'), '-o',
         f"-k {root} -p 55445 -c listen_addresses=''", '-w', 'start'], check=True)
    try:
        args = ['psql', '-X', '-h', str(root), '-p', '55445', '-U', 'postgres', '-d', 'postgres',
                '-v', 'ON_ERROR_STOP=1', '-Atq']
        def sql(query, check=True):
            result = run(args, input="set timezone='UTC';\n" + query)
            if check:
                assert result.returncode == 0, result.stderr
                return result.stdout.strip()
            return result

        # Baseline schema matching production before 20261221.
        sql('create schema extensions; create extension pg_trgm with schema extensions;')
        sql('create role authenticated; create role service_role;')
        sql(initial.split('-- One row per signed-in person.')[0])
        sql('create table public.profiles(id uuid primary key);')
        sql(ingest[ingest.index('create table public.event_sources'):ingest.index('-- Proposals')])
        sql('create table public.import_suggestions' + ingest.split('create table public.import_suggestions', 1)[1].split(');', 1)[0] + ');')
        sql(ingest[ingest.index('create table public.sync_runs'):ingest.index('-- ───────── events ─────────')])
        sql(ingest[ingest.index('alter table public.events'):ingest.index('-- Drafts, canceled')])
        sql(adopt)
        sql(itnig)
        sql("""create schema cron;
            create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ select 1::bigint $$;
            create function public.call_ingest(fn text, body jsonb default '{}') returns bigint language sql as $$ select 1::bigint $$;""")
        sql(topics)
        sql(provisional)

        # Pre-existing orgs and a manual event that must be preserved untouched.
        sql("""insert into public.orgs(id, name) values
            ('gdg-madrid', 'GDG Madrid'),
            ('ai-summit-barcelona', 'AI Summit Barcelona'),
            ('startup-valencia', 'Startup Valencia');
            insert into public.events(id, org_id, name, short, city, starts_on, url, kind, status)
            values ('manual-bilbostack', 'gdg-madrid', 'BilboStack 2027', 'Custom Short', 'Bilbao', '2027-01-30', 'https://www.bilbostack.com/', 'Conferencia', 'published');""")

        # 1. Aggregator schema migration
        sql(aggregators)
        sql("""insert into public.import_suggestions(kind, external_id, url, name, city, starts_on, found_via) values
            ('techconf_event', 'techconf:demo-27', 'https://demo.es', 'Demo Conf 2027', 'Madrid', '2027-05-01', 'discover:techconf'),
            ('gdg_event', 'gdg:42', 'https://gdg.community.dev/e/42', 'GDG Demo', 'Madrid', '2027-05-02', 'discover:gdg');""")
        assert sql("insert into public.import_suggestions(kind, external_id, url, name, found_via) values ('other', 'x', 'https://x', 'X', 'x')", check=False).returncode != 0

        # ingest_event works for external_kind = techconf and gdg
        ingested = sql("""select public.ingest_event(jsonb_build_object(
            'external_kind', 'gdg', 'external_id', 'gdg:42', 'org_id', 'gdg-madrid',
            'name', 'GDG Demo', 'short', 'GDG Demo', 'id_base', 'gdg-demo-27',
            'starts_at', '2027-05-02T18:00:00+02:00', 'url', 'https://gdg.community.dev/e/42',
            'city', 'Madrid', 'country', 'ES', 'canceled', false
        )) ->> 'action'""")
        assert ingested == 'created'

        # 2. 2027 catalog migration (works without outer transaction)
        sql(catalog2027)
        # 27 catalog events minus BilboStack (matched existing manual-bilbostack by URL/date/city) + 1 GDG Demo + 1 manual-bilbostack = 28
        assert sql("select count(*) from public.events") == '28'
        assert sql("select short from public.events where id = 'manual-bilbostack'") == 'Custom Short'
        assert sql("select count(*) from public.events where id = 'bilbostack-27'") == '0'
        assert sql("select count(*) from public.events where starts_on >= '2027-01-01' and status = 'published'") == '27'
        # Reuses existing orgs without duplicating them.
        assert sql("select count(*) from public.orgs where lower(name) = 'gdg madrid'") == '1'
        assert sql("select count(*) from public.orgs where lower(name) = 'startup valencia'") == '1'
        # Short badge labels stay within 30 chars.
        assert sql("select count(*) from public.events where char_length(short) > 30") == '0'

        # Repeating the migration is an exact no-op.
        before = sql("select count(*) from public.events")
        sql(catalog2027)
        assert sql("select count(*) from public.events") == before

        # Ambiguous org name fails atomically.
        sql("insert into public.orgs(id, name) values ('dup-a', 'DevBcn'), ('dup-b', ' DEVBCN ');")
        assert 'Ambiguous organization' in sql(catalog2027, check=False).stderr

        print('aggregators and 2027 catalog migrations: ok')
    finally:
        run(['pg_ctl', '-D', str(root / 'data'), '-m', 'immediate', 'stop'])
