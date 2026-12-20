import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { classifierFor } from './classifiers/index.ts'
import { CloudflareClassifier } from './classifiers/cloudflare.ts'
import { JevClassifier } from './classifiers/jev.ts'
import { suggestionsFrom } from './ingest.ts'
import type { LumaEntry } from './luma.ts'
import { ClassifierError, classifyPending, DEFAULT_SETTINGS, MIN_CALL_MS, OutOfTime, reclassifyAll, type Subject,
  subjectState, type TopicClassifier, topicOf } from './topics.ts'

const subject: Subject = {
  kind: 'luma_calendar', name: 'Madrid AI Builders', city: 'Madrid', starts_on: null,
  details: { calendar: { name: 'Madrid AI Builders', description: 'Builders shipping AI products' },
    hosts: ['Ana'], events: ['Build Session at MIL'] },
}

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })

Deno.test('the verdict follows the threshold', () => {
  assertEquals(topicOf(0.9, 0.85), 'tech')
  assertEquals(topicOf(0.85, 0.85), 'tech')
  assertEquals(topicOf(0.5, 0.85), 'unsure')
  assertEquals(topicOf(0.1, 0.85), 'not_tech')
})

Deno.test('a personal calendar does not reach the classifier as an organizer', () => {
  const state = subjectState({ ...subject, kind: 'luma_event', details: { calendar: { name: 'Ana', personal: true } } })
  assertEquals(state.calendar, null)
  assertEquals(state.type, 'single event')
})

Deno.test('Jev: sends the documented request and reads the tech probability', async () => {
  let sent: { url: string; init: RequestInit } | null = null
  const jev = new JevClassifier('key', 'jev-1.16.0', 'https://jev.test/', (url, init) => {
    sent = { url: String(url), init: init! }
    return Promise.resolve(reply(200, {
      model: 'jev-1.16.0',
      answers: { topic: { type: 'choice', choice: 'tech', confidence: 0.94, probabilities: { tech: 0.94, not_tech: 0.06 } } },
      usage: { input_tokens: 310, output_tokens: 1 },
    }))
  })
  const result = await jev.classify(subject)
  assertEquals(result.tech, 0.94)
  assertEquals(result.provider, 'jev')
  assertEquals(result.usage, { input_tokens: 310, output_tokens: 1 })
  assertEquals(sent!.url, 'https://jev.test/v1/systemone')
  assertEquals((sent!.init.headers as Record<string, string>).Authorization, 'Bearer key')
  const body = JSON.parse(String(sent!.init.body))
  assertEquals(body.model, 'jev-1.16.0')
  assertEquals(body.questions.topic.type, 'choice')
  assertEquals(Object.keys(body.questions.topic.criteria), ['tech', 'not_tech'])
  assertEquals(body.state.name, 'Madrid AI Builders')
})

Deno.test('Jev: retries an overloaded answer, then reports a bad key as fatal', async () => {
  const answers = [reply(529, 'overloaded', { 'retry-after': '0' }), reply(401, { detail: 'bad key' })]
  const jev = new JevClassifier('key', 'jev-1.16.0', 'https://jev.test', () => Promise.resolve(answers.shift()!))
  const error = await assertRejects(() => jev.classify(subject), ClassifierError)
  assertEquals(error.status, 401)
  assert(error.fatal)
  assertEquals(answers.length, 0)
})

Deno.test('Jev: an unknown model is fatal, so a run stops instead of failing once per suggestion', async () => {
  const jev = new JevClassifier('key', 'jev-typo', 'https://jev.test', () =>
    Promise.resolve(reply(422, { detail: [{ loc: ['body', 'model'], msg: 'Unknown model', type: 'value_error' }] })))
  const error = await assertRejects(() => jev.classify(subject), ClassifierError)
  assert(error.fatal)
  assert(!new ClassifierError(529, 'overloaded').fatal)
})

Deno.test('Jev: an answer without a tech probability is an error', async () => {
  const jev = new JevClassifier('key', 'm', 'https://jev.test', () =>
    Promise.resolve(reply(200, { model: 'm', answers: { topic: { type: 'noul', noul: 0.9 } }, usage: {} })))
  await assertRejects(() => jev.classify(subject), ClassifierError)
})

Deno.test('a provider without its secret says what is missing', () => {
  const jev = { ...DEFAULT_SETTINGS, provider: 'jev', model: 'jev-1.16.0' }
  assertEquals(classifierFor(jev, () => undefined), 'Falta el secreto JEV_API_KEY')
  assertEquals(classifierFor({ ...DEFAULT_SETTINGS, provider: 'otro' }, () => 'x'), 'Proveedor desconocido: otro')
  assert(classifierFor(jev, () => 'x') instanceof JevClassifier)
  assertEquals(classifierFor(DEFAULT_SETTINGS, name => name === 'CLOUDFLARE_API_TOKEN' ? 't' : undefined),
    'Falta el secreto CLOUDFLARE_ACCOUNT_ID')
  assert(classifierFor(DEFAULT_SETTINGS, () => 'x') instanceof CloudflareClassifier)
})

const cloudflare = (answer: Response, sent?: (url: string, body: Record<string, unknown>) => void) =>
  new CloudflareClassifier('acc', 'token', '@cf/cloudflare/clef-flash', 'https://cf.test/client/v4', (url, init) => {
    sent?.(String(url), JSON.parse(String(init!.body)))
    assertEquals((init!.headers as Record<string, string>).Authorization, 'Bearer token')
    return Promise.resolve(answer)
  })

Deno.test('Cloudflare: asks Clef the topic question and reads the tech probability', async () => {
  let url = ''
  let body: Record<string, unknown> = {}
  const result = await cloudflare(reply(200, {
    success: true, errors: [],
    result: {
      model: 'clef-flash',
      answers: { topic: { type: 'choice', choice: 'not_tech', confidence: 0.8, probabilities: { tech: 0.1, not_tech: 0.9 } } },
      usage: { input_tokens: 400, output_tokens: 0 },
    },
  }), (u, b) => { url = u; body = b }).classify(subject)
  assertEquals(url, 'https://cf.test/client/v4/accounts/acc/ai/run/@cf/cloudflare/clef-flash')
  assertEquals(body.model, 'clef-flash')
  assertEquals((body.state as { name: string }).name, 'Madrid AI Builders')
  assertEquals((body.questions as Record<string, { type: string }>).topic.type, 'choice')
  assertEquals(result.tech, 0.1)
  assertEquals(result.provider, 'cloudflare')
  assertEquals(result.model, 'clef-flash')
  assertEquals(result.usage, { input_tokens: 400, output_tokens: 0 })
})

Deno.test('Cloudflare: an answer without a tech probability or a failed call is an error', async () => {
  await assertRejects(() => cloudflare(reply(200, { success: true, result: { answers: { topic: { choice: 'tech' } } } }))
    .classify(subject), ClassifierError)
  await assertRejects(() => cloudflare(reply(200, { success: false, errors: [{ message: 'model not available' }] }))
    .classify(subject), ClassifierError)
  const error = await assertRejects(() => cloudflare(reply(401, { success: false, errors: [{ code: 10000, message: 'Authentication error' }] }))
    .classify(subject), ClassifierError)
  assert(error.fatal)
})

Deno.test('Cloudflare: a 200 with success false is fatal, so a run does not repeat it for every suggestion', async () => {
  const error = await assertRejects(() => cloudflare(reply(200, { success: false, errors: [{ message: 'No such model' }] }))
    .classify(subject), ClassifierError)
  assert(error.fatal)
  assert(error.message.includes('No such model'))
})

Deno.test('Cloudflare: a model id that could change the URL is refused before calling', async () => {
  for (const model of ['', ' ', '@cf/cloudflare/clef-flash/', '@cf/../../accounts/x', '@cf/cloudflare/clef?x=1',
    '@cf/cloudflare/clef flash', 'clef-flash', '@cf/cloudflare/clef#x', '@cf//clef', '@cf/cloudflare/clef..x']) {
    let called = false
    const cf = new CloudflareClassifier('acc', 'token', model, 'https://cf.test/client/v4', () => {
      called = true
      return Promise.resolve(reply(200, {}))
    })
    const error = await assertRejects(() => cf.classify(subject), ClassifierError, undefined, model)
    assertEquals(error.status, 400)
    assert(error.fatal)
    assert(!called, model)
  }
})

Deno.test('a provider call never runs past the deadline', async () => {
  let calls = 0
  const overloaded = () => {
    calls++
    return Promise.resolve(reply(529, 'overloaded', { 'retry-after': '5' }))
  }
  const jev = new JevClassifier('key', 'm', 'https://jev.test', overloaded)
  // No time left: no call at all.
  await assertRejects(() => jev.classify(subject, { deadline: Date.now() + 500 }), OutOfTime)
  assertEquals(calls, 0)
  // Time for one try but not for the 5 s wait and another: the error, without retrying.
  const error = await assertRejects(() => jev.classify(subject, { deadline: Date.now() + 4_000 }), ClassifierError)
  assertEquals(error.status, 529)
  assertEquals(calls, 1)
})

// ───────── Runs, over an in-memory import_suggestions ─────────

type Row = Record<string, unknown>

/** Enough of supabase-js for topics.ts: select/update with eq, is, not, order and limit. */
function fakeDb(rows: Row[]) {
  const from = () => {
    let patch: Row | null = null
    let limit = Infinity
    const filters: ((row: Row) => boolean)[] = []
    const query = {
      select: () => query,
      update: (values: Row) => { patch = values; return query },
      eq: (key: string, value: unknown) => { filters.push(row => row[key] === value); return query },
      is: (key: string, value: unknown) => { filters.push(row => (row[key] ?? null) === value); return query },
      not: (key: string, _op: string, value: unknown) => { filters.push(row => (row[key] ?? null) !== value); return query },
      order: () => query,
      limit: (n: number) => { limit = n; return query },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => {
        const hit = rows.filter(row => filters.every(f => f(row)))
        if (patch) hit.forEach(row => Object.assign(row, patch))
        return Promise.resolve({ data: patch ? null : hit.slice(0, limit), error: null }).then(resolve, reject)
      },
    }
    return query
  }
  return { from } as unknown as SupabaseClient
}

const suggestion = (id: string, tech_score: number | null): Row => ({
  id, kind: 'luma_calendar', name: id, city: 'Madrid', starts_on: null, status: 'pending', details: subject.details,
  tech_score, classification: tech_score === null ? null : { model: 'old' },
  classified_at: tech_score === null ? null : '2026-12-01T00:00:00Z',
})

const classifierOf = (answer: (s: Subject) => Promise<number>): TopicClassifier & { calls: number } => {
  const c = {
    provider: 'test', model: 'new', calls: 0,
    async classify(s: Subject) {
      c.calls++
      return { tech: await answer(s), provider: 'test', model: 'new' }
    },
  }
  return c
}

const later = () => Date.now() + 60_000

Deno.test('reclassifying all keeps every verdict when the provider fails at once', async () => {
  const rows = [suggestion('a', 0.9), suggestion('b', 0.1), suggestion('c', null)]
  const broken = classifierOf(() => Promise.reject(new ClassifierError(401, 'bad key')))
  await assertRejects(() => reclassifyAll(fakeDb(rows), broken, { threshold: 0.85, deadline: later() }), ClassifierError)
  assertEquals(rows.map(row => row.tech_score), [0.9, 0.1, null])
  assertEquals(rows.map(row => (row.classification as { model?: string } | null)?.model ?? null), ['old', 'old', null])
  assertEquals(broken.calls, 1)
})

Deno.test('reclassifying all gives every pending suggestion a new verdict', async () => {
  const rows = [suggestion('a', 0.9), suggestion('b', 0.1), suggestion('c', null), { ...suggestion('d', 0.9), status: 'dismissed' }]
  const stats = await reclassifyAll(fakeDb(rows), classifierOf(() => Promise.resolve(0.5)),
    { threshold: 0.85, deadline: later() })
  assertEquals(stats.classified, 3)
  assertEquals(stats.unsure, 3)
  assertEquals(rows.map(row => row.tech_score), [0.5, 0.5, 0.5, 0.9])
})

Deno.test('classification starts no call without time to finish it, and leaves cut ones for the next run', async () => {
  const rows = [suggestion('a', null), suggestion('b', null)]
  const idle = classifierOf(() => Promise.resolve(0.9))
  const none = await classifyPending(fakeDb(rows), idle, { threshold: 0.85, deadline: Date.now() + MIN_CALL_MS - 100 })
  assertEquals([none.classified, idle.calls], [0, 0])

  const cut = classifierOf(() => Promise.reject(new OutOfTime('Test')))
  const stats = await classifyPending(fakeDb(rows), cut, { threshold: 0.85, deadline: later() })
  assertEquals(stats.classified, 0)
  assertEquals(stats.errors, [])
  assertEquals(rows.map(row => row.classified_at), [null, null])
})

const entry = (id: string, name: string, country: string, calendar: LumaEntry['calendar'], host = 'Ana'): LumaEntry => ({
  event: { api_id: id, name, start_at: '2027-01-15T18:00:00Z', url: id, geo_address_info: { city: 'Bilbao', country_code: country } },
  calendar, hosts: [{ api_id: `usr-${host}`, name: host }],
})

Deno.test('discovery groups a calendar, skips known and foreign ones, and keeps loose events', () => {
  const community = { api_id: 'cal-1', name: 'Bilbao Devs', slug: 'bilbaodevs', description_short: 'Developers in Bilbao' }
  const { rows, abroad } = suggestionsFrom([
    { city: 'bilbao', entries: [
      entry('evt-1', 'Rust night', 'ES', community),
      entry('evt-2', 'Kubernetes 101', 'es', community, 'Jon'),
      entry('evt-3', 'Surf en Biarritz', 'FR', null),
      entry('evt-4', 'Taller de cerámica', 'ES', { api_id: 'cal-p', name: 'Ane', is_personal: true }),
      entry('evt-5', 'Ya importado', 'ES', null),
      entry('evt-6', 'Ya seguido', 'ES', { api_id: 'cal-known', name: 'Known', slug: 'known' }),
    ] },
    { city: 'san-sebastian', entries: [entry('evt-7', 'Rust night II', 'ES', community)] },
  ], { calendars: new Set(['cal-known']), events: new Set(['evt-5']) })

  assertEquals(abroad, 1)
  assertEquals(rows.map(row => row.external_id), ['cal-1', 'evt-4'])
  const calendar = rows[0]
  assertEquals(calendar.kind, 'luma_calendar')
  assertEquals(calendar.found_via, 'discover:bilbao')
  assertEquals(calendar.details.calendar?.description, 'Developers in Bilbao')
  assertEquals(calendar.details.events, ['Rust night', 'Kubernetes 101', 'Rust night II'])
  assertEquals(calendar.details.hosts, ['Ana', 'Jon'])
  assertEquals(rows[1].kind, 'luma_event')
  assertEquals(rows[1].details.calendar?.personal, true)
})
