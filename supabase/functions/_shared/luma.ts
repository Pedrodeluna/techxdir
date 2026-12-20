// Client for Luma's public web endpoints (api.lu.ma), used without a key.
// One request at a time with a pause between them, and retries on 429/5xx.
// In the Edge Functions the pause is shared by every run through
// public.luma_slot() (see useSharedLumaPace in ingest.ts).

export const lumaConfig: {
  gapMs: number
  retryMs: number
  timeoutMs: number
  base: string
  /** Waits for the turn to call Luma; null = a pause kept in this instance. */
  throttle: (() => Promise<void>) | null
} = { gapMs: 1000, retryMs: 2000, timeoutMs: 15_000, base: 'https://api.lu.ma', throttle: null }

const USER_AGENT = 'techxdir-sync/1.0 (+https://github.com/Pedrodeluna/techxdir)'

export class LumaError extends Error {
  constructor(readonly status: number, path: string) {
    super(`Luma ${status} on ${path}`)
  }
}

let last = 0
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export async function lumaGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${lumaConfig.base}/${path}?${new URLSearchParams(params)}`
  for (let attempt = 0; ; attempt++) {
    if (lumaConfig.throttle) await lumaConfig.throttle()
    else {
      const pause = last + lumaConfig.gapMs - Date.now()
      if (pause > 0) await wait(pause)
      last = Date.now()
    }
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' },
      signal: AbortSignal.timeout(lumaConfig.timeoutMs),
    })
    if (res.ok) return await res.json() as T
    await res.body?.cancel()
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await wait(lumaConfig.retryMs * 2 ** attempt)
      continue
    }
    throw new LumaError(res.status, path)
  }
}

export type LumaPerson = {
  api_id: string
  name?: string | null
  avatar_url?: string | null
  twitter_handle?: string | null
}

export type LumaEvent = {
  api_id: string
  name: string
  start_at: string
  end_at?: string | null
  timezone?: string | null
  url: string
  visibility?: string | null
  geo_address_info?: { city?: string | null; country_code?: string | null; city_state?: string | null } | null
}

export type LumaCalendar = {
  api_id: string
  name: string
  slug?: string | null
  is_personal?: boolean
  description_short?: string | null
}

/** One item of a calendar or discovery listing, and the data of /url for an event. */
export type LumaEntry = {
  api_id?: string
  event: LumaEvent
  calendar?: LumaCalendar | null
  guest_count?: number | null
  hosts?: LumaPerson[] | null
  featured_guests?: LumaPerson[] | null
  status?: string | null
}

export type Resolved =
  | { kind: 'event'; data: LumaEntry }
  | { kind: 'calendar'; data: { calendar: LumaCalendar } }

/** The slug of a luma.com / lu.ma URL, or the value itself when it already is one. */
export function lumaSlug(input: string): string | null {
  const value = input.trim()
  if (/^[\w-]+$/.test(value)) return value
  try {
    const url = new URL(value.startsWith('http') ? value : `https://${value}`)
    if (!/(^|\.)(luma\.com|lu\.ma)$/.test(url.hostname)) return null
    const slug = url.pathname.split('/').filter(Boolean)[0]
    return slug && /^[\w-]+$/.test(slug) ? slug : null
  } catch {
    return null
  }
}

export async function resolve(slug: string): Promise<Resolved | null> {
  try {
    const res = await lumaGet<{ kind: string; data: unknown }>('url', { url: slug })
    if (res.kind === 'event' || res.kind === 'calendar') return res as Resolved
    return null
  } catch (error) {
    if (error instanceof LumaError && error.status === 404) return null
    throw error
  }
}

type Page = { entries: LumaEntry[]; has_more?: boolean; next_cursor?: string | null }

/** complete is false when the listing was cut by maxPages or the deadline. */
export type Listing = { entries: LumaEntry[]; complete: boolean }
type ListOptions = { maxPages?: number; deadline?: number }

async function paginate(path: string, params: Record<string, string>, opts: Required<ListOptions>): Promise<Listing> {
  const entries: LumaEntry[] = []
  let cursor: string | null = null
  for (let page = 0; page < opts.maxPages; page++) {
    if (Date.now() > opts.deadline) return { entries, complete: false }
    const res: Page = await lumaGet<Page>(path, {
      ...params,
      pagination_limit: '50',
      ...(cursor ? { pagination_cursor: cursor } : {}),
    })
    entries.push(...(res.entries ?? []))
    cursor = res.next_cursor ?? null
    if (!res.has_more || !cursor) return { entries, complete: true }
  }
  return { entries, complete: false }
}

/** Upcoming events of a calendar. Entries already carry hosts, featured guests and guest_count. */
export const calendarEvents = (calendarId: string, { maxPages = 20, deadline = Infinity }: ListOptions = {}) =>
  paginate('calendar/get-items', { calendar_api_id: calendarId, period: 'future' }, { maxPages, deadline })

/**
 * A place to discover events: a Luma city page (only Madrid and Barcelona
 * have one in Spain) or a point Luma lists the nearby events of. The point
 * query is undocumented; checked in December 2026, it covers about 60 km and
 * may reach across a border (San Sebastián returns Biarritz).
 */
export type DiscoverPlace =
  | { city: string; placeId: string }
  | { city: string; lat: number; lng: number }

/** Upcoming events of a Luma city page or around a point. */
export const discoverEvents = (place: DiscoverPlace, { maxPages = 3, deadline = Infinity }: ListOptions = {}) =>
  paginate('discover/get-paginated-events', 'placeId' in place
    ? { discover_place_api_id: place.placeId }
    : { latitude: String(place.lat), longitude: String(place.lng) }, { maxPages, deadline })

export const DISCOVER_PLACES: DiscoverPlace[] = [
  { city: 'madrid', placeId: 'discplace-03jiEcS4mvwJuDa' },
  { city: 'barcelona', placeId: 'discplace-WcS4REeayDPXV4n' },
  { city: 'valencia', lat: 39.4699, lng: -0.3763 },
  { city: 'sevilla', lat: 37.3891, lng: -5.9845 },
  { city: 'malaga', lat: 36.7213, lng: -4.4214 },
  { city: 'bilbao', lat: 43.263, lng: -2.935 },
  { city: 'zaragoza', lat: 41.6488, lng: -0.8891 },
  { city: 'alicante', lat: 38.3452, lng: -0.481 },
  { city: 'murcia', lat: 37.9922, lng: -1.1307 },
  { city: 'palma', lat: 39.5696, lng: 2.6502 },
  { city: 'las-palmas', lat: 28.1235, lng: -15.4363 },
  { city: 'tenerife', lat: 28.4636, lng: -16.2518 },
  { city: 'a-coruna', lat: 43.3623, lng: -8.4115 },
  { city: 'vigo', lat: 42.2406, lng: -8.7207 },
  { city: 'valladolid', lat: 41.6523, lng: -4.7245 },
  { city: 'granada', lat: 37.1773, lng: -3.5986 },
  { city: 'cordoba', lat: 37.8882, lng: -4.7794 },
  { city: 'san-sebastian', lat: 43.3183, lng: -1.9812 },
  { city: 'pamplona', lat: 42.8125, lng: -1.6458 },
  { city: 'oviedo', lat: 43.3619, lng: -5.8494 },
  { city: 'santander', lat: 43.4623, lng: -3.8099 },
  { city: 'salamanca', lat: 40.9701, lng: -5.6635 },
  { city: 'castellon', lat: 39.9864, lng: -0.0513 },
  { city: 'tarragona', lat: 41.1189, lng: 1.2445 },
  { city: 'girona', lat: 41.9794, lng: 2.8214 },
  { city: 'cadiz', lat: 36.5271, lng: -6.2886 },
  { city: 'badajoz', lat: 38.8794, lng: -6.9707 },
  { city: 'leon', lat: 42.5987, lng: -5.5671 },
  { city: 'logrono', lat: 42.4627, lng: -2.445 },
  { city: 'almeria', lat: 36.834, lng: -2.4637 },
  { city: 'ibiza', lat: 38.9067, lng: 1.4206 },
  { city: 'lleida', lat: 41.6176, lng: 0.62 },
]

/** A Luma twitter_handle (sometimes a URL or with @) as a valid lowercase X handle. */
export function normalizeHandle(raw: string | null | undefined): string | null {
  if (!raw) return null
  const handle = raw.trim()
    .replace(/^https?:\/\/(www\.)?(twitter|x)\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .toLowerCase()
  return /^[a-z0-9_]{1,15}$/.test(handle) ? handle : null
}

export type Guest = { luma_user_id: string; handle: string; name: string; avatar_url: string | null; is_host: boolean }

/** Hosts and featured guests of an entry that have an X handle, once each. */
export function guestsOf(entry: LumaEntry): Guest[] {
  const seen = new Map<string, Guest>()
  const add = (person: LumaPerson, isHost: boolean) => {
    const handle = normalizeHandle(person.twitter_handle)
    if (!handle || !person.api_id) return
    const known = seen.get(person.api_id)
    if (known) {
      known.is_host ||= isHost
      return
    }
    seen.set(person.api_id, {
      luma_user_id: person.api_id,
      handle,
      name: (person.name ?? '').trim().slice(0, 80),
      avatar_url: person.avatar_url ?? null,
      is_host: isHost,
    })
  }
  for (const host of entry.hosts ?? []) add(host, true)
  for (const guest of entry.featured_guests ?? []) add(guest, false)
  return [...seen.values()]
}
