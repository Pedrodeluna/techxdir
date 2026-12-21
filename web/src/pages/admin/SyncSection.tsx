import { useCallback, useEffect, useState } from 'react'
import { errorText } from '../../lib/dbError'
import { supabase } from '../../lib/supabase'
import { callFunction } from '../../features/sources/api'
import { formatDate, useAdmin } from './context'
import { Empty, SectionHead, SkeletonRows } from './shared'

type Run = { id: number; job: string; started_at: string; finished_at: string | null; ok: boolean | null; stats: Record<string, unknown>; error: string | null }
type Coverage = { synced_events: number; guest_total: number; with_handle: number; coverage: number | null }
type Settings = Record<'guest_ingest_enabled' | 'luma_full_list_enabled', boolean>
type Classifier = { enabled: boolean; provider: string; model: string; threshold: number }

const timeFormat = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })

const JOBS: Record<string, string> = { sources: 'Fuentes', discover: 'Descubrimiento', guests: 'Asistentes', retention: 'Retención', classify: 'Clasificación' }

const STATS: Record<string, string> = {
  sources: 'fuentes', created: 'nuevos', updated: 'actualizados', canceled: 'cancelados', pending: 'pendientes',
  places: 'ciudades leídas', partial: 'sin terminar por tiempo', listed: 'listados', suggested: 'sugerencias',
  events: 'eventos', stored: 'invitados',
  linked: 'cruzados', frozen: 'congelados', people_deleted: 'personas borradas', runs_deleted: 'ejecuciones borradas',
  abroad: 'fuera de España', classified: 'clasificadas', tech: 'tech', not_tech: 'no tech', unsure: 'dudosas',
}

/** Proveedores que entiende supabase/functions/_shared/classifiers/index.ts. */
const PROVIDERS: Record<string, { label: string; secret: string; model: string }> = {
  cloudflare: { label: 'Cloudflare Workers AI', secret: 'CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN', model: '@cf/cloudflare/clef-flash' },
  jev: { label: 'Jev (TypeSafe AI)', secret: 'JEV_API_KEY', model: 'jev-1.16.0' },
}

function summary(stats: Record<string, unknown>) {
  const parts = Object.entries(stats)
    .filter(([, value]) => typeof value === 'number' && value > 0)
    .map(([key, value]) => `${value} ${STATS[key] ?? key}`)
  if (typeof stats.classifier === 'string') parts.push(`clasificador: ${stats.classifier}`)
  return parts.join(' · ')
}

function ClassifierSettings({ value, busy, onSave }: { value: Classifier; busy: boolean; onSave: (next: Classifier) => void }) {
  const [model, setModel] = useState(value.model)
  const [threshold, setThreshold] = useState(String(Math.round(value.threshold * 100)))
  // Whole percentages only: 85.5 would be saved as 0.855 and shown back as 86.
  const percent = Number(threshold)
  const valid = model.trim() !== '' && Number.isInteger(percent) && percent > 50 && percent < 100
  const stored = Math.round(value.threshold * 100)
  const dirty = model.trim() !== value.model || percent !== stored
  return (
    <div className="adm-switches">
      <label><input type="checkbox" checked={value.enabled} disabled={busy} onChange={() => onSave({ ...value, enabled: !value.enabled })} /> Clasificar las sugerencias (tech o no)</label>
      <label>Proveedor
        <select value={value.provider} disabled={busy} onChange={event => onSave({ ...value, provider: event.target.value, model: PROVIDERS[event.target.value]?.model ?? value.model })}>
          {Object.entries(PROVIDERS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
        </select>
      </label>
      <label>Modelo <input value={model} disabled={busy} onChange={event => setModel(event.target.value)} /></label>
      <label>Tech desde <input type="number" min={51} max={99} step={1} value={threshold} disabled={busy} onChange={event => setThreshold(event.target.value)} /> %</label>
      {dirty && <button type="button" className="adm-pill adm-pill-quiet" disabled={busy || !valid}
        onClick={() => onSave({ ...value, model: model.trim(), threshold: percent / 100 })}>Guardar</button>}
      <p className="adm-note">
        No tech hasta el {100 - (valid ? percent : stored)} %; entre medias, dudosa. Solo clasifica: aceptar y descartar
        sigue siendo tuyo. Necesita {PROVIDERS[value.provider]?.secret ?? 'los secretos del proveedor'} en las Edge Functions.
      </p>
    </div>
  )
}

export function SyncSection() {
  const { busy, run } = useAdmin()
  const [runs, setRuns] = useState<Run[] | null>(null)
  const [coverage, setCoverage] = useState<Coverage | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [classifier, setClassifier] = useState<Classifier | null>(null)
  const [loadError, setLoadError] = useState('')

  const reload = useCallback(async () => {
    const client = supabase
    if (!client) return
    const [runResult, coverageResult, settingResult] = await Promise.all([
      client.from('sync_runs').select('id, job, started_at, finished_at, ok, stats, error').order('started_at', { ascending: false }).limit(30),
      client.rpc('ingest_coverage').single(),
      client.from('app_settings').select('key, value'),
    ])
    const failed = runResult.error || coverageResult.error || settingResult.error
    if (failed) throw failed
    setRuns(runResult.data as Run[])
    setCoverage(coverageResult.data as Coverage)
    const values = Object.fromEntries((settingResult.data ?? []).map(row => [row.key, row.value]))
    setSettings({ guest_ingest_enabled: values.guest_ingest_enabled === true, luma_full_list_enabled: values.luma_full_list_enabled === true })
    setClassifier({
      enabled: values.classifier_enabled === true,
      provider: typeof values.classifier_provider === 'string' ? values.classifier_provider : 'cloudflare',
      model: typeof values.classifier_model === 'string' ? values.classifier_model : '',
      threshold: typeof values.classifier_threshold === 'number' ? values.classifier_threshold : 0.85,
    })
  }, [])

  useEffect(() => { void Promise.resolve().then(reload).catch(err => setLoadError(errorText(err))) }, [reload])

  const change = (action: () => Promise<void>, success: string) => run(async () => { await action(); await reload() }, success)
  const launch = (fn: 'sync-sources' | 'sync-guests', body: object, label: string) => void change(async () => {
    const result = await callFunction<{ errors?: string[] }>(fn, body)
    if (result.errors?.length) throw new Error(`${label}: ${result.errors[0]}`)
  }, `${label}: hecho.`)
  const saveClassifier = (next: Classifier) => void change(async () => {
    const rows = { classifier_enabled: next.enabled, classifier_provider: next.provider, classifier_model: next.model, classifier_threshold: next.threshold }
    for (const [key, value] of Object.entries(rows)) {
      const { error } = await supabase!.from('app_settings').update({ value }).eq('key', key)
      if (error) throw error
    }
  }, 'Clasificador guardado.')
  const toggle = (key: keyof Settings) => void change(async () => {
    const { error } = await supabase!.from('app_settings').update({ value: !settings?.[key] }).eq('key', key)
    if (error) throw error
  }, 'Ajuste guardado.')

  return (
    <>
      <SectionHead title="Sincronización" />
      {loadError && <p className="adm-error" role="alert">{loadError}</p>}

      <div className="adm-sync-grid">
        <section>
          <h2 className="adm-subhead">Lanzar ahora</h2>
          <div className="adm-actions">
            <button type="button" className="adm-pill" disabled={busy} onClick={() => launch('sync-sources', { job: 'sources', force: true }, 'Fuentes')}>Sincronizar fuentes</button>
            <button type="button" className="adm-pill adm-pill-quiet" disabled={busy} onClick={() => launch('sync-guests', {}, 'Asistentes')}>Leer asistentes</button>
            <button type="button" className="adm-pill adm-pill-quiet" disabled={busy} onClick={() => launch('sync-sources', { job: 'discover' }, 'Descubrimiento')}>Descubrir</button>
          </div>
          <p className="adm-note">Se ejecutan solas: fuentes cada día a las 06:00, asistentes cada hora, descubrimiento (32 ciudades de España, TechConf y GDG) los lunes y, con el clasificador encendido, clasificación de las pendientes cada día a las 06:45.</p>
        </section>

        <section>
          <h2 className="adm-subhead">Clasificador de temas</h2>
          {classifier && <ClassifierSettings key={`${classifier.model}-${classifier.threshold}`} value={classifier} busy={busy} onSave={saveClassifier} />}
          {classifier?.enabled && (
            <div className="adm-actions">
              <button type="button" className="adm-pill adm-pill-quiet" disabled={busy} onClick={() => launch('sync-sources', { job: 'classify' }, 'Clasificación')}>Clasificar pendientes</button>
              <button type="button" className="adm-link" disabled={busy} onClick={() => launch('sync-sources', { job: 'classify', all: true }, 'Clasificación')}>Volver a clasificar todas</button>
            </div>
          )}
        </section>

        <section>
          <h2 className="adm-subhead">Asistentes de Luma</h2>
          {coverage && (
            <p className="adm-coverage">
              <strong>{coverage.coverage === null ? '–' : `${Math.round(coverage.coverage * 100)} %`}</strong>
              <span>{coverage.with_handle} con X de {coverage.guest_total} asistentes en {coverage.synced_events} {coverage.synced_events === 1 ? 'evento' : 'eventos'}</span>
            </p>
          )}
          {settings && (
            <div className="adm-switches">
              <label><input type="checkbox" checked={settings.guest_ingest_enabled} disabled={busy} onChange={() => toggle('guest_ingest_enabled')} /> Leer la muestra pública de invitados (Fase A)</label>
              <label><input type="checkbox" checked={settings.luma_full_list_enabled} disabled={busy} onChange={() => toggle('luma_full_list_enabled')} /> Lista completa con cuenta propia (Fase B, sin implementar)</label>
            </div>
          )}
        </section>
      </div>

      <h2 className="adm-subhead">Últimas ejecuciones</h2>
      {!runs ? <SkeletonRows rows={3} /> : !runs.length ? <Empty>Todavía no se ha ejecutado nada.</Empty> : (
        <ul className="adm-ledger">
          {runs.map(r => (
            <li key={r.id}>
              <div className="adm-row adm-row-static">
                <time className="adm-date" dateTime={r.started_at}>{formatDate(r.started_at)} {timeFormat.format(new Date(r.started_at))}</time>
                <span className="adm-row-main">
                  <strong>{JOBS[r.job] ?? r.job}</strong>
                  <small>{summary(r.stats) || 'sin cambios'}</small>
                  {r.error && <small className="adm-run-error">{r.error}</small>}
                </span>
                <span className={`adm-tag${r.ok === false ? ' adm-tag-ban' : ''}`}>{r.ok === null ? 'En curso' : r.ok ? 'OK' : 'Error'}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
