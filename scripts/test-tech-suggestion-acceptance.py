"""Verify the explicit curation transaction in disposable PostgreSQL only."""
from pathlib import Path
import json
import os
import re
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
operation = (repo / 'supabase/imports/20261024_accept_tech_suggestions.sql').read_text()
plan = json.loads(re.search(r'\$plan\$(.*?)\$plan\$', operation, re.S).group(1))
initial = (repo / 'supabase/migrations/20260923120000_init.sql').read_text()
ingest = (repo / 'supabase/migrations/20261013120000_auto_ingest.sql').read_text()
adopt = (repo / 'supabase/migrations/20261016120000_ingest_adopt.sql').read_text()

with tempfile.TemporaryDirectory(prefix='techxdir-curation-test-') as directory:
    root = Path(directory)
    env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
    def run(args, **kwargs):
        return subprocess.run(args, env=env, text=True, capture_output=True, **kwargs)
    run(['initdb', '-D', str(root / 'data'), '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8'], check=True)
    run(['pg_ctl', '-D', str(root / 'data'), '-l', str(root / 'log'), '-o',
         f"-k {root} -p 55443 -c listen_addresses=''", '-w', 'start'], check=True)
    try:
        args = ['psql', '-X', '-h', str(root), '-p', '55443', '-U', 'postgres', '-d', 'postgres',
                '-v', 'ON_ERROR_STOP=1', '-Atq']
        def sql(query, check=True):
            result = run(args, input="set timezone='UTC';\n" + query)
            if check:
                assert result.returncode == 0, result.stderr
                return result.stdout.strip()
            return result
        def insert(table, row):
            columns = ','.join(row)
            sql(f"insert into public.{table}({columns}) select {columns} from "
                f"jsonb_populate_record(null::public.{table},$row${json.dumps(row)}$row$::jsonb);")
        def snapshot():
            return sql("select jsonb_build_object(" + ','.join(
                f"'{t}',(select coalesce(jsonb_agg(to_jsonb(r) order by id),'[]') from public.{t} r)"
                for t in ['orgs', 'events', 'event_sources', 'import_suggestions']) + ');')
        sql('create schema extensions; create extension pg_trgm with schema extensions;')
        sql(initial.split('-- One row per signed-in person.')[0])
        sql('create table public.profiles(id uuid primary key);')
        sql(ingest[ingest.index('create table public.event_sources'):ingest.index('-- Proposals')])
        sql('create table public.import_suggestions' + ingest.split('create table public.import_suggestions', 1)[1].split(');', 1)[0] + ');')
        sql(ingest[ingest.index('alter table public.events'):ingest.index('-- Drafts, canceled')])
        sql(adopt)
        # Production now includes the reviewed Itnig provider migration. Test the
        # curation against that current function, not only its older Luma baseline.
        sql((repo / 'supabase/migrations/20261022160000_itnig_source.sql').read_text())

        def reset():
            sql('drop trigger if exists reject_curation on public.events; truncate public.events,public.orgs,public.event_sources,public.import_suggestions cascade;')
            for org in plan['organizations']:
                if org['existing']:
                    insert('orgs', {k: org[k] for k in ['id', 'name']})
            insert('orgs', {'id': 'unrelated', 'name': 'Unrelated organization'})
            for event in plan['events']:
                if event.get('existing_id'):
                    insert('events', event['expected_before'])
            insert('event_sources', dict(id='00000000-0000-4000-8000-000000000001', org_id='unrelated', kind='meetup_ical',
                                        external_id='old-group', url='https://meetup.com/old-group/', name='Old group', enabled=False))
            insert('events', dict(id='unrelated', org_id='unrelated', name='Unrelated event', short='Unrelated', city='Bilbao',
                                 starts_on='2099-01-01', kind='Custom', status='published'))
            for suggestion in plan['suggestions']:
                insert('import_suggestions', suggestion)
            insert('import_suggestions', dict(id='00000000-0000-4000-8000-000000000002', kind='luma_calendar',
                   external_id='cal-padel', url='https://luma.com/socialpadelbarcelona', name='Social Padel Club', found_via='discover:barcelona'))

        def rejected(expected):
            before = snapshot()
            result = sql(operation, False)
            assert result.returncode != 0 and expected in result.stderr, result.stderr
            assert snapshot() == before, 'Rejected operation must preserve the full data snapshot'

        reset()
        sql(operation)
        assert sql("select count(*) from import_suggestions where status='accepted'") == '12'
        assert sql("select count(*) from event_sources where kind='luma_calendar' and enabled and country_filter='ES'") == '6'
        assert sql("select count(*) from events where external_kind='luma' and status='published'") == '11'
        assert sql('select count(*) from events') == '12'  # Nine new, two reused, one unrelated.
        assert sql("select status from import_suggestions where external_id='cal-padel'") == 'pending'
        for event in plan['events']:
            payload = event['payload']
            row = json.loads(sql("select to_jsonb(e) from events e where external_id='" + payload['external_id'] + "'"))
            assert row['org_id'] == payload['org_id'] and row['city'] == payload['city']
            assert row['starts_on'] == payload['starts_at'][:10]
            if event.get('existing_id'):
                assert row['id'] == event['existing_id']
                assert row['short'] == event['expected_before']['short']
        assert sql("select source_id is null from events where url='https://luma.com/claude-04sq'") == 't'
        assert sql("select starts_on from events where url='https://luma.com/81oo1izz'") == '2026-10-19'
        accepted = snapshot()
        sql(operation)
        assert snapshot() == accepted, 'A repeated accepted batch must preserve current data'
        print('PASS: 12 accepted, six sources, nine new and two reused published events; repeat is a no-op')

        reset()
        before = snapshot()
        sql('begin;\n' + operation + '\nrollback;')
        assert snapshot() == before, 'Outer transaction rollback must undo the whole operation'
        reset()
        insert('orgs', {'id': 'ambiguous-a', 'name': 'Claude Community Events'})
        insert('orgs', {'id': 'ambiguous-b', 'name': ' CLAUDE COMMUNITY EVENTS '})
        rejected('Ambiguous organization')
        reset()
        sql("create or replace function reject_curation_event() returns trigger language plpgsql as $$ begin raise exception 'Forced late event failure'; end; $$;"
            "create trigger reject_curation before insert on events for each row execute function reject_curation_event();")
        rejected('Forced late event failure')
        reset()
        insert('events', dict(id='unrelated-same-day', org_id='github-community-spain-tech-riders', name='Unrelated workshop',
                             short='Unrelated', city='Málaga', starts_on='2026-10-27', kind='Custom'))
        rejected('Unexpected adoption')
        reset()
        sql("update events set short='Human edited' where id='tech-spirit-barcelona-26'")
        rejected('Existing event changed')
        reset()
        sql("update import_suggestions set status='dismissed' where id='" + plan['suggestions'][0]['id'] + "'")
        rejected('Suggestion inventory changed')
        print('PASS: autocommit/outer rollback, late-failure atomicity, ambiguous orgs, unsafe adoption and stale inventory guards')
    finally:
        run(['pg_ctl', '-D', str(root / 'data'), '-m', 'fast', '-w', 'stop'], check=True)
