// sync-sources: imports events from the curated sources, runs the weekly
// discovery, or classifies the pending discovery suggestions by topic.
//
//   POST /functions/v1/sync-sources
//     { job?: 'sources' | 'discover' | 'classify', source_id?: string, force?: boolean, all?: boolean }
//
// Called by pg_cron (x-cron-secret), by admins, and by managers for the
// sources of their organizations ("Sincronizar ahora"). Discovery classifies
// what it found when the classifier is on and time is left; 'classify' does
// the rest (all: true classifies every pending one again, e.g. after
// switching model; the old verdicts stay until the provider has answered).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { authorize, canManage, serviceClient } from '../_shared/auth.ts'
import { classifierFor } from '../_shared/classifiers/index.ts'
import { corsHeaders, json } from '../_shared/cors.ts'
import { deadlineFrom, discover, finishRun, type Job, startRun, syncAll, useSharedLumaPace } from '../_shared/ingest.ts'
import { classifyPending, type ClassifyStats, readClassifierSettings, reclassifyAll } from '../_shared/topics.ts'

/** Classifies when the classifier is on. 'skipped' says why it did not run. */
async function classify(db: SupabaseClient, deadline: number, opts: { all?: boolean; required: boolean }) {
  const settings = await readClassifierSettings(db)
  if (!settings.enabled) {
    if (opts.required) throw new Error('El clasificador está apagado')
    return { skipped: 'apagado' }
  }
  const classifier = classifierFor(settings)
  if (typeof classifier === 'string') {
    if (opts.required) throw new Error(classifier)
    return { skipped: classifier }
  }
  const run = opts.all ? reclassifyAll : classifyPending
  return await run(db, classifier, { threshold: settings.threshold, deadline })
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const deadline = deadlineFrom()

  const db = serviceClient()
  const caller = await authorize(req, db)
  if (!caller) return json({ error: 'Not allowed' }, 403)

  let body: { job?: string; source_id?: string; force?: boolean; all?: boolean } = {}
  try {
    body = await req.json()
  } catch {
    // an empty body runs the default job
  }
  const job: Job = body.job === 'discover' || body.job === 'classify' ? body.job : 'sources'

  if (job !== 'sources' && caller.kind === 'manager') return json({ error: 'Only admins run this job' }, 403)
  if (job === 'sources' && caller.kind === 'manager') {
    if (!body.source_id) return json({ error: 'Pick a source' }, 400)
    const { data: src } = await db.from('event_sources').select('org_id').eq('id', body.source_id).maybeSingle()
    if (!src || !canManage(caller, src.org_id)) return json({ error: 'Not allowed' }, 403)
  }

  useSharedLumaPace(db)
  const run = await startRun(db, job)
  try {
    let stats: { errors?: string[] } & Record<string, unknown>
    if (job === 'classify') {
      stats = await classify(db, deadline, { all: body.all === true, required: true }) as ClassifyStats
    } else if (job === 'discover') {
      // The suggestions are stored by now: a classifier problem is reported,
      // not turned into a failed discovery. What is left, the daily run does.
      const found = await discover(db, deadline)
      let topics: Awaited<ReturnType<typeof classify>>
      try {
        topics = await classify(db, deadline, { required: false })
      } catch (error) {
        topics = { skipped: error instanceof Error ? error.message : String(error) }
      }
      stats = 'skipped' in topics
        ? { ...found, classifier: topics.skipped }
        : { ...found, classified: topics.classified, tech: topics.tech, not_tech: topics.not_tech, unsure: topics.unsure,
          ...(topics.errors.length ? { classifier: `${topics.errors.length} errores: ${topics.errors[0]}` } : {}) }
    } else {
      stats = await syncAll(db, { sourceId: body.source_id, force: body.force === true, deadline })
    }
    await finishRun(db, run, stats)
    return json(stats)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await finishRun(db, run, {}, message)
    return json({ error: message }, 500)
  }
})
