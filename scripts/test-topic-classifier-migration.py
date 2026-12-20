"""Apply the topic classifier migration in disposable PostgreSQL, never a configured database."""
from pathlib import Path
import os
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
ingest = (repo / 'supabase/migrations/20261013120000_auto_ingest.sql').read_text()
migration = (repo / 'supabase/migrations/20261220120000_topic_classifier.sql').read_text()

with tempfile.TemporaryDirectory(prefix='techxdir-topics-') as directory:
    root = Path(directory)
    env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
    def run(args, **kwargs):
        return subprocess.run(args, env=env, text=True, capture_output=True, **kwargs)
    run(['initdb', '-D', str(root / 'data'), '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8'], check=True)
    run(['pg_ctl', '-D', str(root / 'data'), '-l', str(root / 'log'), '-o',
         f"-k {root} -p 55444 -c listen_addresses=''", '-w', 'start'], check=True)
    try:
        args = ['psql', '-X', '-h', str(root), '-p', '55444', '-U', 'postgres', '-d', 'postgres',
                '-v', 'ON_ERROR_STOP=1', '-Atq']
        def sql(query, check=True):
            result = run(args, input=query)
            if check:
                assert result.returncode == 0, result.stderr
                return result.stdout.strip()
            return result

        # The tables this migration changes, as auto_ingest creates them, and a
        # stand-in for pg_cron that records what gets scheduled.
        sql(ingest[ingest.index('create table public.import_suggestions'):ingest.index('-- ───────── Guests seen on Luma')])
        sql(ingest[ingest.index('create table public.sync_runs'):ingest.index('-- ───────── events ─────────')])
        sql("""create schema cron;
            create table cron.jobs(name text primary key, schedule text, command text);
            create function cron.schedule(n text, s text, c text) returns bigint language sql as
              $$ insert into cron.jobs values (n, s, c); select 1::bigint $$;
            create function public.call_ingest(fn text, body jsonb default '{}') returns bigint language sql as
              $$ select 42::bigint $$;""")
        sql("""insert into public.import_suggestions(kind, external_id, url, name, found_via, status)
            values ('luma_event', 'evt-old', 'https://luma.com/old', 'Old suggestion', 'discover:madrid', 'dismissed');
            insert into public.sync_runs(job) values ('discover');""")

        sql(migration)

        # Existing rows survive untouched; the new columns start empty.
        assert sql("select status, details is null, tech_score is null, classified_at is null "
                   "from import_suggestions") == 'dismissed|t|t|t'
        # A verdict is a probability; anything else is refused.
        sql("update import_suggestions set tech_score = 0.93, classified_at = now(), "
            "classification = '{\"provider\":\"jev\",\"model\":\"jev-1.16.0\"}'")
        assert sql("update import_suggestions set tech_score = 1.5", check=False).returncode != 0
        # The new job is accepted, unknown ones still are not.
        sql("insert into sync_runs(job) values ('classify')")
        assert sql("insert into sync_runs(job) values ('other')", check=False).returncode != 0
        # Settings: off by default, and the migration never overwrites a value an admin set.
        assert sql("select value from app_settings where key = 'classifier_enabled'") == 'false'
        assert sql("select value #>> '{}' from app_settings where key = 'classifier_model'") == '@cf/cloudflare/clef-flash'
        sql("update app_settings set value = '0.9' where key = 'classifier_threshold'")
        sql(migration[migration.index('insert into public.app_settings'):migration.index('-- Whatever discovery')])
        assert sql("select value from app_settings where key = 'classifier_threshold'") == '0.9'
        # The daily job only calls the function while the classifier is on.
        command = sql("select command from cron.jobs where name = 'ingest-classify'")
        assert sql(command) == ''
        sql("update app_settings set value = 'true' where key = 'classifier_enabled'")
        assert sql(command) == '42'
        print('topic classifier migration: ok')
    finally:
        run(['pg_ctl', '-D', str(root / 'data'), '-m', 'immediate', 'stop'])
