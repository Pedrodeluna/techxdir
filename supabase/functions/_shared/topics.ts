// Decides whether a discovery suggestion is a tech event or community. The
// decision is provider-agnostic: every classifier gets the same subject and
// the same definition of "tech", and returns the probability that it is tech.
// The verdict (tech / not tech / unsure) is derived from that probability and
// the threshold in app_settings, so changing the threshold needs no new calls.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/** What discovery saw about a suggestion. Stored in import_suggestions.details. */
export type SuggestionDetails = {
  calendar?: { name: string; description?: string | null; personal?: boolean } | null
  hosts?: string[]
  /** Names of upcoming events of a calendar, as seen in the same run. */
  events?: string[]
  country?: string | null
  /** Optional fields populated by non-Luma aggregators (TechConf, GDG). */
  description?: string | null
  tags?: string[]
  starts_at?: string | null
  ends_at?: string | null
  ends_on?: string | null
}

export type Subject = {
  kind: 'luma_calendar' | 'luma_event' | 'techconf_event' | 'gdg_event'
  name: string
  city: string | null
  starts_on: string | null
  details: SuggestionDetails | null
}

export type TopicResult = {
  /** Probability that the subject is tech, 0 to 1. */
  tech: number
  provider: string
  /** The model that answered (a versioned id when the provider gives one). */
  model: string
  /** The provider's answer as received, for later measurement. */
  raw?: unknown
  usage?: { input_tokens: number; output_tokens: number }
}

export interface TopicClassifier {
  readonly provider: string
  readonly model: string
  /** Gives up with OutOfTime rather than run past opts.deadline (epoch ms). */
  classify(subject: Subject, opts?: { deadline?: number }): Promise<TopicResult>
}

/**
 * Errors that would repeat on every suggestion stop the whole run: a bad key
 * (401/403) or a request the provider rejects as such, e.g. an unknown model
 * (400/404/422). Rate limits and outages (429/5xx) are retried by the provider.
 */
export class ClassifierError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
  get fatal() {
    return [400, 401, 403, 404, 422].includes(this.status)
  }
}

/**
 * The run's deadline came before the provider answered. The suggestion is
 * left for the next run: this is not an error of the provider or the subject.
 */
export class OutOfTime extends Error {
  constructor(label: string) {
    super(`${label}: out of time`)
  }
}

/** A call with less time than this before the deadline is not started. */
export const MIN_CALL_MS = 5_000

export type Topic = 'tech' | 'not_tech' | 'unsure'

/** threshold 0.85: tech from 0.85, not tech up to 0.15, unsure in between. */
export function topicOf(tech: number, threshold: number): Topic {
  if (tech >= threshold) return 'tech'
  if (tech <= 1 - threshold) return 'not_tech'
  return 'unsure'
}

/** The question every provider answers, in the words they all receive. */
export const TOPIC_QUESTION = 'Is this a technology event or a technology community that developers and tech professionals would attend?'

export const TOPIC_CRITERIA = {
  tech: 'Software development, programming, AI and machine learning, data, cloud and DevOps, cybersecurity, ' +
    'hardware and robotics, web3 engineering, hackathons, tech conferences and meetups, open source, product ' +
    'and design for digital products, and startup events about building technology products.',
  not_tech: 'Anything else: wellness, sports, running, food and drink, arts, music, parties, family, pets, ' +
    'shopping, real estate, general business or sales networking, marketing without a technology focus, ' +
    'personal development and religion.',
} as const

const clip = (text: string | null | undefined, max: number) => {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

/** The content every classifier reads: short, and the same for all providers. */
export function subjectState(subject: Subject) {
  const d = subject.details ?? {}
  return {
    type: subject.kind === 'luma_calendar' ? 'event calendar of an organizer' : 'single event',
    name: clip(subject.name, 200),
    city: subject.city,
    date: subject.starts_on,
    calendar: d.calendar && !d.calendar.personal
      ? { name: clip(d.calendar.name, 120), description: clip(d.calendar.description, 600) || null }
      : null,
    hosts: (d.hosts ?? []).slice(0, 5).map(name => clip(name, 80)),
    upcoming_events: (d.events ?? []).slice(0, 8).map(name => clip(name, 120)),
    ...(d.description ? { description: clip(d.description, 600) } : {}),
    ...(d.tags?.length ? { tags: d.tags.slice(0, 8).map(tag => clip(tag, 40)) } : {}),
  }
}

// ───────── Settings and the run ─────────

export type ClassifierSettings = { enabled: boolean; provider: string; model: string; threshold: number }

export const DEFAULT_SETTINGS: ClassifierSettings = {
  enabled: false, provider: 'cloudflare', model: '@cf/cloudflare/clef-flash', threshold: 0.85,
}

export async function readClassifierSettings(db: SupabaseClient): Promise<ClassifierSettings> {
  const { data, error } = await db.from('app_settings').select('key, value').like('key', 'classifier_%')
  if (error) throw new Error(error.message)
  const value = Object.fromEntries((data ?? []).map(row => [row.key, row.value]))
  const threshold = Number(value.classifier_threshold)
  return {
    enabled: value.classifier_enabled === true,
    provider: typeof value.classifier_provider === 'string' ? value.classifier_provider : DEFAULT_SETTINGS.provider,
    model: typeof value.classifier_model === 'string' && value.classifier_model.trim()
      ? value.classifier_model.trim() : DEFAULT_SETTINGS.model,
    threshold: threshold > 0.5 && threshold < 1 ? threshold : DEFAULT_SETTINGS.threshold,
  }
}

export type ClassifyStats = { classified: number; tech: number; not_tech: number; unsure: number; errors: string[] }

const CONCURRENCY = 4

type Pending = Subject & { id: string }
const PENDING_COLUMNS = 'id, kind, name, city, starts_on, details'

/** The pending suggestions that discovery has details for. */
const pending = (db: SupabaseClient) =>
  db.from('import_suggestions').select(PENDING_COLUMNS).eq('status', 'pending').not('details', 'is', null)

async function saveVerdict(db: SupabaseClient, id: string, result: TopicResult) {
  const { error } = await db.from('import_suggestions').update({
    tech_score: result.tech,
    classification: { provider: result.provider, model: result.model, raw: result.raw ?? null, usage: result.usage ?? null },
    classified_at: new Date().toISOString(),
  }).eq('id', id)
  if (error) throw new Error(error.message)
}

/**
 * Clears the verdict of every pending suggestion, e.g. after switching model,
 * so the following runs classify them again, picking up where they stopped.
 */
export async function resetVerdicts(db: SupabaseClient) {
  const { error } = await db.from('import_suggestions')
    .update({ tech_score: null, classification: null, classified_at: null })
    .eq('status', 'pending').not('classified_at', 'is', null)
  if (error) throw new Error(error.message)
}

/**
 * Classifies the pending suggestions that discovery has details for and that
 * have no verdict yet. Calls stop at the deadline (what is left waits for the
 * next run); an error that would repeat on every suggestion stops the run.
 */
export async function classifyPending(
  db: SupabaseClient,
  classifier: TopicClassifier,
  opts: { threshold: number; deadline: number; limit?: number },
): Promise<ClassifyStats> {
  const stats: ClassifyStats = { classified: 0, tech: 0, not_tech: 0, unsure: 0, errors: [] }
  const { data, error } = await pending(db).is('classified_at', null)
    .order('created_at', { ascending: false }).limit(opts.limit ?? 400)
  if (error) throw new Error(error.message)

  const queue = [...(data ?? [])] as Pending[]
  let stop = false
  const worker = async () => {
    for (let row = queue.shift(); row && !stop; row = queue.shift()) {
      if (opts.deadline - Date.now() < MIN_CALL_MS) return
      try {
        const result = await classifier.classify(row, { deadline: opts.deadline })
        await saveVerdict(db, row.id, result)
        stats.classified++
        stats[topicOf(result.tech, opts.threshold)]++
      } catch (err) {
        if (err instanceof OutOfTime) return
        const message = err instanceof Error ? err.message : String(err)
        if (stats.errors.length < 20) stats.errors.push(`${row.name}: ${message}`)
        if (err instanceof ClassifierError && err.fatal) stop = true
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return stats
}

/**
 * Classifies every pending suggestion again, e.g. after switching model. One
 * suggestion is classified first: only when the provider answers are the other
 * verdicts cleared, so a bad key or an unknown model loses none of them. The
 * cleared ones are picked up by this run and the next ones, like new ones.
 */
export async function reclassifyAll(
  db: SupabaseClient,
  classifier: TopicClassifier,
  opts: { threshold: number; deadline: number; limit?: number },
): Promise<ClassifyStats> {
  const { data, error } = await pending(db).order('created_at', { ascending: false }).limit(1)
  if (error) throw new Error(error.message)
  const probe = data?.[0] as Pending | undefined
  if (!probe) return { classified: 0, tech: 0, not_tech: 0, unsure: 0, errors: [] }

  const result = await classifier.classify(probe, { deadline: opts.deadline })
  await resetVerdicts(db)
  await saveVerdict(db, probe.id, result)
  const stats = await classifyPending(db, classifier, opts)
  stats.classified++
  stats[topicOf(result.tech, opts.threshold)]++
  return stats
}
