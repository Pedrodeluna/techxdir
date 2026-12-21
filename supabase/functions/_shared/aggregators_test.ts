import { assertEquals, assertRejects } from 'jsr:@std/assert@1'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  eventFingerprint,
  filterKnownSuggestions,
  normalizeEventUrl,
  parseGdgEvents,
  parseTechConfFeed,
  readGdgSpainEvents,
  readTechConfEvents,
  resolveGdgCity,
  type SuggestionRow,
} from './aggregators.ts'
import { discover } from './ingest.ts'
import { subjectState } from './topics.ts'

Deno.test('TechConf: parses upcoming Spanish events and drops past, foreign and malformed entries', () => {
  const rows = parseTechConfFeed({
    events: [
      {
        id: 'https://techconf.es/conferences/bilbostack-bilbao-2027',
        url: 'https://bilbostack.com',
        name: 'BilboStack 2027',
        startDate: '2027-01-30',
        endDate: '2027-01-30',
        tags: ['software-development'],
        location: { venue: 'Bilbao, Spain', address: { locality: 'Bilbao', country: 'ES' } },
      },
      {
        id: 'https://techconf.es/conferences/codemotion-madrid-2027',
        url: 'https://conferences.codemotion.com/madrid/',
        name: 'Codemotion Madrid 2027',
        startDate: '2027-05-12',
        endDate: '2027-05-13',
        description: 'Software development conference',
        location: { address: { locality: 'Madrid', country: 'ES' } },
      },
      {
        id: 'https://techconf.es/conferences/past-2025',
        url: 'https://example.com/past',
        name: 'Past Conf 2025',
        startDate: '2025-05-01',
        endDate: '2025-05-02',
        location: { address: { locality: 'Madrid', country: 'ES' } },
      },
      {
        id: 'https://techconf.es/conferences/foreign-2027',
        url: 'https://example.com/fr',
        name: 'Paris Conf 2027',
        startDate: '2027-05-01',
        location: { address: { locality: 'Paris', country: 'FR' } },
      },
      {
        id: 'https://techconf.es/conferences/bad-url',
        url: 'javascript:alert(1)',
        name: 'Bad URL',
        startDate: '2027-05-01',
      },
    ],
  }, '2026-12-21')

  assertEquals(rows.map(r => r.external_id), ['techconf:bilbostack-bilbao-2027', 'techconf:codemotion-madrid-2027'])
  assertEquals(rows[0].kind, 'techconf_event')
  assertEquals(rows[0].found_via, 'discover:techconf')
  assertEquals(rows[0].city, 'Bilbao')
  assertEquals(rows[0].details.ends_on, null)
  assertEquals(rows[0].details.tags, ['software-development'])
  assertEquals(rows[1].details.ends_on, '2027-05-13')
  assertEquals(rows[1].details.description, 'Software development conference')

  const state = subjectState({ kind: rows[1].kind, name: rows[1].name, city: rows[1].city, starts_on: rows[1].starts_on, details: rows[1].details })
  assertEquals(state.description, 'Software development conference')
})

Deno.test('GDG: filters to live Spanish chapters, strips HTML, and resolves university chapter cities', () => {
  assertEquals(resolveGdgCity({
    city: 'UCAM Catholic University of Murcia',
    chapter_location: 'UCAM Catholic University of Murcia, Murcia (ES)',
    state: 'Murcia',
  }), 'Murcia')

  const rows = parseGdgEvents([
    {
      id: 138259,
      title: 'Bases de datos sin miedo y robots que razonan con Gemini',
      start_date: '2027-01-20T18:45:00+01:00',
      end_date: '2027-01-20T21:00:00+01:00',
      url: 'https://gdg.community.dev/events/details/google-gdg-madrid-presents-bbdd/',
      chapter: {
        city: 'Madrid',
        chapter_location: 'Madrid, Madrid (ES)',
        country: 'ES',
        title: 'GDG Madrid',
        description: '<p>Comunidad de <b>desarrolladores</b> en Madrid.</p>',
      },
    },
    {
      id: 999999,
      title: 'Berlin meetup',
      start_date: '2027-02-01T18:00:00+01:00',
      url: 'https://gdg.community.dev/events/details/berlin/',
      chapter: { city: 'Berlin', country: 'DE', title: 'GDG Berlin' },
    },
    {
      id: 111111,
      title: 'Already over',
      start_date: '2026-12-01T18:00:00+01:00',
      end_date: '2026-12-01T20:00:00+01:00',
      url: 'https://gdg.community.dev/events/details/past/',
      chapter: { city: 'Madrid', country: 'ES', title: 'GDG Madrid' },
    },
  ], Date.parse('2026-12-21T20:00:00Z'))

  assertEquals(rows.length, 1)
  assertEquals(rows[0].kind, 'gdg_event')
  assertEquals(rows[0].external_id, 'gdg:138259')
  assertEquals(rows[0].found_via, 'discover:gdg')
  assertEquals(rows[0].starts_on, '2027-01-20')
  assertEquals(rows[0].city, 'Madrid')
  assertEquals(rows[0].details.calendar, { name: 'GDG Madrid', description: 'Comunidad de desarrolladores en Madrid.' })
  assertEquals(rows[0].details.starts_at, '2027-01-20T18:45:00+01:00')
})

Deno.test('GDG reader follows relative and same-origin pagination and ignores cross-origin or malformed next links', async () => {
  const seenUrls: string[] = []
  const fetcher: typeof fetch = (input) => {
    const url = String(input)
    seenUrls.push(url)
    if (seenUrls.length === 1) {
      return Promise.resolve(Response.json({
        links: { next: '/api/event/?page=2' },
        results: [{
          id: 1, title: 'Event 1', start_date: '2027-02-01T18:00:00+01:00',
          url: 'https://gdg.community.dev/e/1', chapter: { city: 'Madrid', country: 'ES', title: 'GDG Madrid' },
        }],
      }))
    }
    if (seenUrls.length === 2) {
      return Promise.resolve(Response.json({
        links: { next: 'https://evil.example/api/event/?page=3' },
        results: [{
          id: 2, title: 'Event 2', start_date: '2027-02-02T18:00:00+01:00',
          url: 'https://gdg.community.dev/e/2', chapter: { city: 'Lleida', country: 'ES', title: 'GDG Lleida' },
        }],
      }))
    }
    throw new Error('should not fetch cross-origin page')
  }

  const rows = await readGdgSpainEvents({
    url: 'https://gdg.test/api/event/?page=1',
    now: new Date('2026-12-21T00:00:00Z'),
    fetcher,
  })
  assertEquals(seenUrls, ['https://gdg.test/api/event/?page=1', 'https://gdg.test/api/event/?page=2'])
  assertEquals(rows.map(r => r.external_id), ['gdg:1', 'gdg:2'])
})

Deno.test('TechConf reader fails on non-200 or invalid JSON shape', async () => {
  await assertRejects(
    () => readTechConfEvents({ url: 'https://techconf.test/events.json', fetcher: () => Promise.resolve(new Response('oops', { status: 503 })) }),
    Error,
    'TechConf HTTP 503',
  )
  await assertRejects(
    () => readTechConfEvents({ url: 'https://techconf.test/events.json', fetcher: () => Promise.resolve(Response.json({ ok: true })) }),
    Error,
    'TechConf returned an invalid feed',
  )
})

Deno.test('filterKnownSuggestions skips existing events by external id, canonical URL, or date+city+name', () => {
  const sample = (overrides: Partial<SuggestionRow>): SuggestionRow => ({
    kind: 'techconf_event', external_id: 'techconf:a', url: 'https://www.bilbostack.com/',
    name: 'BilboStack 2027', city: 'Bilbao', starts_on: '2027-01-30', found_via: 'discover:techconf', details: {},
    ...overrides,
  })
  const rows = [
    sample({ external_id: 'techconf:known-id', url: 'https://other-a.es/', name: 'By ID' }),
    sample({ external_id: 'techconf:known-url', url: 'https://www.bilbostack.com/', name: 'By URL' }),
    sample({ external_id: 'techconf:known-fp', url: 'https://other-c.es/', name: 'DevBcn 2027', city: 'Barcelona', starts_on: '2027-07-06' }),
    sample({ external_id: 'techconf:brand-new', url: 'https://newconf.es/', name: 'NewConf 2027', city: 'Sevilla', starts_on: '2027-08-01' }),
  ]
  const known = {
    externalIds: new Set(['techconf:known-id']),
    urls: new Set([normalizeEventUrl('https://bilbostack.com')!]),
    fingerprints: new Set([eventFingerprint('2027-07-06', 'Barcelona', 'devbcn 2027')!]),
  }
  const kept = filterKnownSuggestions(rows, known)
  assertEquals(kept.map(r => r.external_id), ['techconf:brand-new'])
})

Deno.test('discover integrates aggregator suggestions, skips known catalog rows, and deduplicates across sources', async () => {
  const inserted: SuggestionRow[] = []
  const db = {
    from(table: string) {
      if (table === 'event_sources') {
        return { select: () => ({ eq: () => Promise.resolve({ data: [] }) }) }
      }
      if (table === 'events') {
        return {
          select: () => ({
            order: () => ({
              limit: () => Promise.resolve({
                data: [{ external_kind: 'techconf', external_id: 'techconf:already', url: 'https://already.es/', name: 'Already', city: 'Madrid', starts_on: '2027-03-01' }],
              }),
            }),
          }),
        }
      }
      if (table === 'import_suggestions') {
        return {
          select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }),
          upsert: (rows: SuggestionRow[]) => {
            inserted.push(...rows)
            return { select: () => Promise.resolve({ data: rows.map((_, i) => ({ id: String(i) })), error: null }) }
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  } as unknown as SupabaseClient

  const row = (id: string, url: string, name: string, kind: SuggestionRow['kind']): SuggestionRow => ({
    kind, external_id: id, url, name, city: 'Madrid', starts_on: '2027-05-01', found_via: `discover:${kind}`, details: {},
  })

  const stats = await discover(db, Date.now() + 30_000, [], [
    {
      name: 'techconf',
      read: () => Promise.resolve([
        row('techconf:already', 'https://already.es/', 'Already', 'techconf_event'),
        row('techconf:shared', 'https://shared.es/', 'Shared Conf 2027', 'techconf_event'),
      ]),
    },
    {
      name: 'gdg',
      read: () => Promise.resolve([
        row('gdg:99', 'https://www.shared.es', 'Shared Conf 2027', 'gdg_event'),
        row('gdg:100', 'https://gdg.community.dev/e/100', 'GDG New', 'gdg_event'),
      ]),
    },
  ])

  assertEquals(stats.errors, [])
  assertEquals(stats.listed, 4)
  assertEquals(stats.suggested, 2)
  assertEquals(inserted.map(r => r.external_id), ['techconf:shared', 'gdg:100'])
})
