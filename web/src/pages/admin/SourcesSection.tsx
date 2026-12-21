import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorText } from '../../lib/dbError'
import { supabase } from '../../lib/supabase'
import { addUrl } from '../../features/sources/api'
import { SourceManager } from '../../features/sources/SourceManager'
import { type Topic, topicOf, topicPercent } from '../../features/sources/topic'
import { formatDate, useAdmin, type Org } from './context'
import { DangerZone, Empty, SectionHead } from './shared'

type Suggestion = {
  id: string; kind: 'luma_calendar' | 'luma_event' | 'techconf_event' | 'gdg_event'; external_id: string; url: string; name: string
  city: string | null; starts_on: string | null; found_via: string
  tech_score: number | null; classification: { provider?: string; model?: string } | null
  /** Lo que el descubrimiento vio (SuggestionDetails en supabase/functions/_shared/topics.ts). */
  details: {
    calendar?: { name: string; description?: string | null; personal?: boolean } | null
    hosts?: string[]
    events?: string[]
    description?: string | null
    tags?: string[]
  } | null
}

type Filter = 'all' | Topic

const filterLabels: Record<Filter, string> = { all: 'Todas', tech: 'Tech', unsure: 'Dudosas', not_tech: 'No tech', none: 'Sin clasificar' }

/** Descripción, anfitriones, próximos eventos y etiquetas, en una línea. */
function context(details: Suggestion['details']) {
  const parts: string[] = []
  const description = (details?.calendar && !details.calendar.personal ? details.calendar.description?.trim() : '')
    || details?.description?.trim() || ''
  if (description) parts.push(description)
  if (details?.hosts?.length) parts.push(`Anfitriones: ${details.hosts.join(', ')}`)
  if (details?.events?.length) parts.push(`Próximos: ${details.events.join(' · ')}`)
  if (details?.tags?.length) parts.push(details.tags.join(' · '))
  return parts.join(' — ')
}

function sourceLabel(foundVia: string): string {
  if (foundVia === 'discover:techconf') return 'TechConf'
  if (foundVia === 'discover:gdg') return 'GDG España'
  if (foundVia.startsWith('discover:')) return `descubrimiento de Luma (${foundVia.slice(9)})`
  return foundVia
}

function suggestedOrgName(s: Suggestion): string | null {
  if (s.kind === 'luma_calendar') return s.name
  if (s.kind === 'gdg_event') return s.details?.calendar?.name?.trim() || 'GDG España'
  if (s.kind === 'techconf_event') return s.name.replace(/\s+\b20\d{2}\b$/, '').trim() || s.name
  return null
}

const topicTag: Record<Exclude<Topic, 'none'>, string> = { tech: 'Tech', unsure: 'Dudosa', not_tech: 'No tech' }

export function SourcesSection() {
  const { busy, run } = useAdmin()
  const [orgs, setOrgs] = useState<Org[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)
  const [threshold, setThreshold] = useState(0.85)
  const [filter, setFilter] = useState<Filter>('all')
  const [targets, setTargets] = useState<Record<string, string>>({})
  const [loadError, setLoadError] = useState('')
  // Sube tras cada cambio para que la lista de fuentes recoja las aceptadas aquí.
  const [round, setRound] = useState(0)

  const reload = useCallback(async () => {
    const client = supabase
    if (!client) return
    const [orgResult, suggestionResult, thresholdResult] = await Promise.all([
      client.from('orgs').select('id, name, logo').order('name'),
      client.from('import_suggestions')
        .select('id, kind, external_id, url, name, city, starts_on, found_via, tech_score, classification, details')
        .eq('status', 'pending').order('created_at', { ascending: false }).limit(500),
      client.from('app_settings').select('value').eq('key', 'classifier_threshold').maybeSingle(),
    ])
    const failed = orgResult.error || suggestionResult.error || thresholdResult.error
    if (failed) throw failed
    setOrgs(orgResult.data ?? [])
    setSuggestions(suggestionResult.data ?? [])
    const value = Number(thresholdResult.data?.value)
    if (value > 0.5 && value < 1) setThreshold(value)
  }, [])

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: 0, tech: 0, unsure: 0, not_tech: 0, none: 0 }
    for (const s of suggestions ?? []) {
      result.all++
      result[topicOf(s.tech_score, threshold)]++
    }
    return result
  }, [suggestions, threshold])

  // Lo más probablemente tech primero; lo no clasificado, al final.
  const visible = useMemo(() => (suggestions ?? [])
    .filter(s => filter === 'all' || topicOf(s.tech_score, threshold) === filter)
    .sort((a, b) => (b.tech_score ?? -1) - (a.tech_score ?? -1)), [suggestions, filter, threshold])

  useEffect(() => { void Promise.resolve().then(reload).catch(err => setLoadError(errorText(err))) }, [reload])

  const change = (action: () => Promise<void>, success: string) => run(async () => { await action(); await reload(); setRound(r => r + 1) }, success)
  const orgByName = useMemo(() => new Map(orgs.map(org => [org.name.trim().toLowerCase(), org.id])), [orgs])
  // '' = crear una organización nueva con el nombre sugerido
  const targetOf = (s: Suggestion) => {
    if (targets[s.id] !== undefined) return targets[s.id]
    const proposed = suggestedOrgName(s)
    if (proposed) return orgByName.get(proposed.toLowerCase()) ?? ''
    return orgs[0]?.id ?? ''
  }

  return (
    <>
      <SectionHead title="Fuentes" />
      {loadError && <p className="adm-error" role="alert">{loadError}</p>}
      {orgs.length > 0 && <SourceManager key={round} orgs={orgs} admin busy={busy} run={change} />}

      <h2 className="adm-subhead">Sugerencias del descubrimiento</h2>
      <p className="adm-note">Calendarios y eventos de Luma, TechConf y GDG en España que aún no seguimos. Nada se importa hasta que lo aceptas. Si el clasificador está encendido (Sincronización), cada sugerencia indica si es tech.</p>
      {!!suggestions?.length && (
        <div className="adm-filters">
          <div className="adm-segmented" role="group" aria-label="Tema">
            {(Object.keys(filterLabels) as Filter[]).map(value => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {filterLabels[value]} {counts[value]}
              </button>
            ))}
          </div>
          {counts.not_tech > 0 && (
            <DangerZone key={counts.not_tech} id={String(counts.not_tech)} label={`Descartar las ${counts.not_tech} no tech`}
              consequence={`Las ${counts.not_tech} sugerencias que el clasificador da como no tech pasan a descartadas. Una sugerencia descartada no vuelve a aparecer en el descubrimiento y no se puede recuperar desde aquí.`}
              onConfirm={() => void change(async () => {
                const ids = (suggestions ?? []).filter(s => topicOf(s.tech_score, threshold) === 'not_tech').map(s => s.id)
                for (let i = 0; i < ids.length; i += 100) {
                  const { error } = await supabase!.from('import_suggestions').update({ status: 'dismissed' })
                    .in('id', ids.slice(i, i + 100)).eq('status', 'pending')
                  if (error) throw error
                }
              }, `${counts.not_tech} sugerencias no tech descartadas.`)} />
          )}
        </div>
      )}
      {!suggestions ? null : !suggestions.length ? <Empty>No hay sugerencias pendientes.</Empty> : !visible.length ? (
        <Empty>Ninguna sugerencia en este filtro.</Empty>
      ) : (
        <ul className="adm-ledger">
          {visible.map(s => {
            const topic = topicOf(s.tech_score, threshold)
            const percent = s.tech_score === null ? null : topicPercent(s.tech_score, threshold)
            const about = context(s.details)
            const proposedOrg = suggestedOrgName(s)
            const isAggregatorEvent = s.kind === 'techconf_event' || s.kind === 'gdg_event'
            return (
            <li key={s.id}>
              <div className="adm-row adm-row-static">
                <span className="adm-date">{s.kind === 'luma_calendar' ? 'Calendario' : s.starts_on ? formatDate(s.starts_on) : 'Evento'}</span>
                <span className="adm-row-main">
                  <strong><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a></strong>
                  <small>{s.city ?? 'Sin ciudad'} · {sourceLabel(s.found_via)}</small>
                  {about && <small className="adm-suggest-context" title={about}>{about}</small>}
                </span>
                {topic !== 'none' && (
                  <span className={`adm-tag${topic === 'tech' ? '' : ' adm-tag-ban'}`}
                    title={`${percent} % tech según ${s.classification?.model ?? s.classification?.provider ?? 'el clasificador'}`}>
                    {topicTag[topic]} {percent} %
                  </span>
                )}
                <span className="adm-suggest-actions">
                  <select aria-label="Organización" value={targetOf(s)} onChange={event => setTargets(t => ({ ...t, [s.id]: event.target.value }))}>
                    {proposedOrg && <option value="">Nueva: {proposedOrg}</option>}
                    {orgs.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
                  </select>
                  <button type="button" className="adm-pill adm-pill-quiet" disabled={busy}
                    onClick={() => void change(async () => {
                      const org = targetOf(s)
                      if (isAggregatorEvent) {
                        await addUrl(org ? { suggestion_id: s.id, org_id: org } : { suggestion_id: s.id, new_org: proposedOrg ?? s.name })
                      } else {
                        await addUrl(org ? { url: s.url, org_id: org } : { url: s.url, new_org: s.name })
                      }
                    }, s.kind === 'luma_calendar' ? 'Calendario añadido como fuente.' : 'Evento importado como borrador.')}>Aceptar</button>
                  <button type="button" className="adm-link" disabled={busy}
                    onClick={() => void change(async () => {
                      const { error } = await supabase!.from('import_suggestions').update({ status: 'dismissed' }).eq('id', s.id)
                      if (error) throw error
                    }, 'Sugerencia descartada.')}>Descartar</button>
                </span>
              </div>
            </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
