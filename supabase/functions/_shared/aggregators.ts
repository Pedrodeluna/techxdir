// Non-Luma event aggregators for weekly discovery: TechConf (conferences in
// Spain, OpenTechEvents JSON) and Google Developer Groups (Bevy live API,
// filtered to Spain). Both return suggestion rows for import_suggestions so
// admins review and accept them with the same flow as Luma discovery.
import { cityFromText, normalizeCity } from './cities.ts'
import type { SuggestionDetails } from './topics.ts'

export const TECHCONF_FEED_URL = 'https://www.techconf.es/events.json'
export const GDG_EVENTS_URL = 'https://gdg.community.dev/api/event/?status=Live&page_size=500'

const FETCH_HEADERS = {
  'User-Agent': 'techxdir-sync/1.0 (+https://github.com/Pedrodeluna/techxdir)',
  'Accept': 'application/json',
}

export type SuggestionKind = 'luma_calendar' | 'luma_event' | 'techconf_event' | 'gdg_event'

export type SuggestionRow = {
  kind: SuggestionKind
  external_id: string
  url: string
  name: string
  city: string | null
  starts_on: string | null
  found_via: string
  details: SuggestionDetails
}

export type KnownEvents = {
  externalIds: Set<string>
  urls: Set<string>
  fingerprints: Set<string>
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const fold = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Canonical URL key for duplicate detection across aggregators and manual imports. */
export function normalizeEventUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^lu\.ma$/, 'luma.com')
    const path = url.pathname.replace(/\/+$/, '') || ''
    return `${host}${path}`
  } catch {
    return null
  }
}

export function eventFingerprint(startsOn: string | null | undefined, city: string | null | undefined, name: string): string | null {
  if (!startsOn || !city || !name.trim()) return null
  return `${startsOn}|${fold(normalizeCity(city) ?? city)}|${fold(name)}`
}

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false
  try {
    const parsed = new URL(value.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

const stripHtml = (raw: string | null | undefined): string =>
  (raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()

const clip = (text: string | null | undefined, max: number) => {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

const madridDate = (at: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(at)

const slugify = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// ───────── TechConf (techconf.es, OpenTechEvents 0.6.0) ─────────

type TechConfEvent = {
  id?: unknown
  url?: unknown
  name?: unknown
  startDate?: unknown
  endDate?: unknown
  description?: unknown
  tags?: unknown
  location?: {
    venue?: unknown
    address?: { locality?: unknown; country?: unknown } | null
  } | null
}

function techConfExternalId(ev: TechConfEvent, name: string, startDate: string): string {
  if (typeof ev.id === 'string' && ev.id.trim()) {
    const tail = ev.id.trim().replace(/\/+$/, '').split('/').pop() ?? ''
    const clean = slugify(tail)
    if (clean) return `techconf:${clean}`
  }
  return `techconf:${slugify(`${name}-${startDate}`).slice(0, 80)}`
}

export function parseTechConfFeed(raw: unknown, today: string): SuggestionRow[] {
  const events = (raw as { events?: unknown } | null)?.events
  if (!Array.isArray(events)) throw new Error('TechConf returned an invalid feed')
  const rows: SuggestionRow[] = []
  const seen = new Set<string>()
  for (const item of events as TechConfEvent[]) {
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const startDate = typeof item.startDate === 'string' ? item.startDate.trim() : ''
    const endDate = typeof item.endDate === 'string' && DATE_RE.test(item.endDate.trim())
      ? item.endDate.trim()
      : startDate
    if (!name || !DATE_RE.test(startDate) || !isHttpUrl(item.url)) continue
    if (endDate < today) continue
    const country = typeof item.location?.address?.country === 'string'
      ? item.location.address.country.trim().toUpperCase()
      : 'ES'
    if (country && country !== 'ES') continue
    const externalId = techConfExternalId(item, name, startDate)
    if (seen.has(externalId)) continue
    seen.add(externalId)

    const locality = typeof item.location?.address?.locality === 'string' ? item.location.address.locality : null
    const venue = typeof item.location?.venue === 'string' ? item.location.venue : null
    const city = normalizeCity(locality) ?? cityFromText(venue)
    const tags = Array.isArray(item.tags)
      ? item.tags.filter((t): t is string => typeof t === 'string' && t.trim() !== '').map(t => t.trim()).slice(0, 8)
      : []
    const description = typeof item.description === 'string' ? clip(item.description, 600) || null : null
    rows.push({
      kind: 'techconf_event',
      external_id: externalId,
      url: item.url.trim(),
      name,
      city,
      starts_on: startDate,
      found_via: 'discover:techconf',
      details: {
        calendar: null,
        hosts: [],
        country: 'ES',
        ends_on: endDate > startDate ? endDate : null,
        description,
        ...(tags.length ? { tags } : {}),
      },
    })
  }
  return rows
}

export async function readTechConfEvents(
  opts: { deadline?: number; now?: Date; url?: string; fetcher?: typeof fetch } = {},
): Promise<SuggestionRow[]> {
  const deadline = opts.deadline ?? Infinity
  const left = deadline - Date.now()
  if (left < 1_000) return []
  const url = opts.url ?? Deno.env.get('TECHCONF_FEED_URL') ?? TECHCONF_FEED_URL
  const fetcher = opts.fetcher ?? fetch
  const res = await fetcher(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(Math.min(15_000, left)),
  })
  if (!res.ok) throw new Error(`TechConf HTTP ${res.status}`)
  return parseTechConfFeed(await res.json(), madridDate(opts.now ?? new Date()))
}

// ───────── Google Developer Groups (gdg.community.dev, Bevy API) ─────────

type GdgChapter = {
  city?: string | null
  chapter_location?: string | null
  country?: string | null
  state?: string | null
  title?: string | null
  description?: string | null
}

type GdgEvent = {
  id?: number | string
  title?: string | null
  start_date?: string | null
  end_date?: string | null
  url?: string | null
  description_short?: string | null
  chapter?: GdgChapter | null
}

type GdgPage = {
  links?: { next?: string | null } | null
  results?: unknown
}

export function resolveGdgCity(chapter: GdgChapter | null | undefined): string | null {
  if (!chapter) return null
  const location = chapter.chapter_location?.replace(/\s*\([A-Z]{2}\)\s*$/, '') ?? null
  return cityFromText(chapter.city)
    ?? cityFromText(location)
    ?? cityFromText(chapter.state)
    ?? normalizeCity(chapter.city)
}

export function parseGdgEvents(raw: unknown, nowMs: number): SuggestionRow[] {
  if (!Array.isArray(raw)) throw new Error('GDG returned an invalid response')
  const rows: SuggestionRow[] = []
  const seen = new Set<string>()
  for (const item of raw as GdgEvent[]) {
    const chapter = item.chapter
    if (!chapter || chapter.country?.toUpperCase() !== 'ES') continue
    const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : ''
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const startRaw = typeof item.start_date === 'string' ? item.start_date.trim() : ''
    const endRaw = typeof item.end_date === 'string' && item.end_date.trim() ? item.end_date.trim() : null
    if (!id || !title || !startRaw || !isHttpUrl(item.url)) continue

    const startMs = Date.parse(startRaw)
    const endMs = endRaw ? Date.parse(endRaw) : NaN
    if (Number.isNaN(startMs)) continue
    if ((Number.isNaN(endMs) ? startMs : endMs) < nowMs) continue

    const externalId = `gdg:${id}`
    if (seen.has(externalId)) continue
    seen.add(externalId)

    const startDay = madridDate(new Date(startMs))
    const endDay = !Number.isNaN(endMs) ? madridDate(new Date(endMs)) : startDay
    const chapterTitle = chapter.title?.trim() || 'GDG España'
    const description = clip(stripHtml(item.description_short || chapter.description), 600) || null

    rows.push({
      kind: 'gdg_event',
      external_id: externalId,
      url: item.url.trim(),
      name: title,
      city: resolveGdgCity(chapter),
      starts_on: startDay,
      found_via: 'discover:gdg',
      details: {
        calendar: { name: chapterTitle, description },
        hosts: [chapterTitle],
        country: 'ES',
        starts_at: startRaw,
        ends_at: !Number.isNaN(endMs) ? endRaw : null,
        ends_on: endDay > startDay ? endDay : null,
      },
    })
  }
  return rows
}

export async function readGdgSpainEvents(
  opts: { deadline?: number; now?: Date; url?: string; fetcher?: typeof fetch; maxPages?: number } = {},
): Promise<SuggestionRow[]> {
  const deadline = opts.deadline ?? Infinity
  const nowMs = (opts.now ?? new Date()).getTime()
  const fetcher = opts.fetcher ?? fetch
  const maxPages = opts.maxPages ?? 3
  const initialUrl = opts.url ?? Deno.env.get('GDG_EVENTS_URL') ?? GDG_EVENTS_URL
  const expectedOrigin = new URL(initialUrl).origin

  let nextUrl: string | null = initialUrl
  const all: unknown[] = []
  for (let page = 0; page < maxPages && nextUrl; page++) {
    const left = deadline - Date.now()
    if (left < 1_000) break
    const res = await fetcher(nextUrl, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(Math.min(15_000, left)),
    })
    if (!res.ok) throw new Error(`GDG HTTP ${res.status}`)
    const data = await res.json() as GdgPage
    if (!Array.isArray(data?.results)) throw new Error('GDG returned an invalid page')
    all.push(...data.results)
    const candidate = typeof data.links?.next === 'string' ? data.links.next : null
    nextUrl = null
    if (candidate) {
      try {
        const parsed = new URL(candidate, expectedOrigin)
        if (parsed.origin === expectedOrigin) nextUrl = parsed.href
      } catch {
        // Ignore malformed pagination links cleanly.
      }
    }
  }
  return parseGdgEvents(all, nowMs)
}

/** Drops suggestions that already exist in public.events by external id, URL, or date+city+name. */
export function filterKnownSuggestions(rows: SuggestionRow[], known: KnownEvents): SuggestionRow[] {
  return rows.filter(row => {
    if (known.externalIds.has(row.external_id)) return false
    const url = normalizeEventUrl(row.url)
    if (url && known.urls.has(url)) return false
    const fp = eventFingerprint(row.starts_on, row.city, row.name)
    if (fp && known.fingerprints.has(fp)) return false
    return true
  })
}

export type DiscoveryAggregator = {
  name: string
  read: (opts: { deadline: number }) => Promise<SuggestionRow[]>
}

export const DEFAULT_AGGREGATORS: DiscoveryAggregator[] = [
  { name: 'techconf', read: readTechConfEvents },
  { name: 'gdg', read: readGdgSpainEvents },
]
