// add-url: "Añadir por URL". A Luma calendar, Meetup group or Itnig agenda becomes a
// source and is read at once. A single Luma event (or a discovery suggestion
// from TechConf / GDG via suggestion_id) is imported as a draft.
//
//   POST /functions/v1/add-url
//   { url?: string, suggestion_id?: string, org_id?: string, new_org?: string, country_filter?: 'ES' | null }
//
// Admins can add to any organization and create one (new_org); managers
// only add to the organizations they run.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { authorize, canManage, serviceClient, userIdOf } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/cors.ts'
import { deadlineFrom, emptyStats, fromLuma, eventIdBase, meetupGroup, meetupIcalUrl, shortName, slugify,
  type Source, syncSource, useSharedLumaPace } from '../_shared/ingest.ts'
import { lumaSlug, resolve } from '../_shared/luma.ts'
import { itnigSourceUrl, readItnigCalendar } from '../_shared/itnig.ts'
import type { SuggestionDetails } from '../_shared/topics.ts'

type Body = { url?: unknown; suggestion_id?: unknown; org_id?: unknown; new_org?: unknown; country_filter?: unknown }

async function createOrg(db: SupabaseClient, name: string): Promise<string> {
  const base = slugify(name).slice(0, 40) || 'org'
  let id = base
  for (let n = 2; ; n++) {
    const { data } = await db.from('orgs').select('id').eq('id', id).maybeSingle()
    if (!data) break
    id = `${base}-${n}`
  }
  const { error } = await db.from('orgs').insert({ id, name })
  if (error) throw new Error(error.message)
  return id
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const db = serviceClient()
  const caller = await authorize(req, db)
  if (!caller || caller.kind === 'cron') return json({ error: 'Not allowed' }, 403)
  const deadline = deadlineFrom()
  useSharedLumaPace(db)

  let body: Body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Body must be valid JSON' }, 400)
  }
  const url = typeof body.url === 'string' ? body.url.trim() : ''
  const suggestionId = typeof body.suggestion_id === 'string' ? body.suggestion_id.trim() : ''
  if (!suggestionId && (!url || url.length > 300)) {
    return json({ error: 'Pega un enlace de Luma, Meetup o la agenda de Itnig' }, 400)
  }
  const countryFilter = body.country_filter === 'ES' ? 'ES' : null
  const newOrg = typeof body.new_org === 'string' ? body.new_org.trim().slice(0, 80) : ''
  let orgId = typeof body.org_id === 'string' ? body.org_id : ''
  if (!newOrg && !orgId) return json({ error: 'Elige una organización' }, 400)
  if (newOrg && caller.kind !== 'admin') return json({ error: 'Solo un admin crea organizaciones' }, 403)
  if (orgId && !canManage(caller, orgId)) return json({ error: 'No gestionas esa organización' }, 403)

  // Accepting a non-Luma discovery suggestion (TechConf, GDG): imports the
  // event directly from the stored suggestion metadata as a draft.
  if (suggestionId) {
    if (caller.kind !== 'admin') return json({ error: 'Solo un admin acepta sugerencias' }, 403)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(suggestionId)) {
      return json({ error: 'Identificador de sugerencia no válido' }, 400)
    }
    const { data: suggestion, error: lookupError } = await db.from('import_suggestions')
      .select('id, kind, external_id, url, name, city, starts_on, details')
      .eq('id', suggestionId)
      .maybeSingle()
    if (lookupError) return json({ error: lookupError.message }, 500)
    if (!suggestion) return json({ error: 'No encontramos esa sugerencia' }, 404)
    if (suggestion.kind !== 'techconf_event' && suggestion.kind !== 'gdg_event') {
      return json({ error: 'Usa el enlace de Luma para aceptar esta sugerencia' }, 400)
    }
    if (!suggestion.starts_on) return json({ error: 'La sugerencia no tiene fecha' }, 400)
    const details = (suggestion.details ?? {}) as SuggestionDetails
    // Noon UTC maps to the exact same calendar day in Europe/Madrid year-round (CET and CEST).
    const startsAt = details.starts_at?.trim() || `${suggestion.starts_on}T12:00:00Z`
    const endsAt = details.ends_at?.trim() || (details.ends_on?.trim() ? `${details.ends_on.trim()}T12:00:00Z` : null)
    const externalKind = suggestion.kind === 'techconf_event' ? 'techconf' : 'gdg'
    const { data: existingEvent, error: existingError } = await db.from('events').select('id, org_id')
      .eq('external_kind', externalKind).eq('external_id', suggestion.external_id).maybeSingle()
    if (existingError) return json({ error: existingError.message }, 500)
    if (existingEvent && (newOrg || existingEvent.org_id !== orgId)) {
      return json({ error: 'Ese evento ya está en otra organización', event: existingEvent }, 409)
    }
    try {
      if (newOrg) orgId = await createOrg(db, newOrg)
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : String(error) }, 500)
    }
    const { data, error } = await db.rpc('ingest_event', {
      payload: {
        external_kind: externalKind,
        external_id: suggestion.external_id,
        name: suggestion.name,
        starts_at: startsAt,
        ends_at: endsAt,
        url: suggestion.url,
        ...(suggestion.city ? { city: suggestion.city } : {}),
        country: details.country ?? 'ES',
        guest_count: null,
        canceled: false,
        source_id: null,
        org_id: orgId,
        id_base: eventIdBase(suggestion.name, startsAt),
        short: shortName(suggestion.name),
      },
    })
    if (error) return json({ error: error.message }, 500)
    if (data?.reason === 'other_org') {
      return json({ error: 'Ese evento ya está en otra organización', event: data }, 409)
    }
    await db.from('import_suggestions').update({ status: 'accepted' }).eq('id', suggestion.id)
    return json({ kind: 'event', event: data })
  }

  // What is behind the link?
  let source: Omit<Source, 'id' | 'org_id'> & { name: string }
  const group = meetupGroup(url)
  const slug = group ? null : lumaSlug(url)
  const itnig = itnigSourceUrl(url)
  if (itnig) {
    await readItnigCalendar()
    source = { kind: 'itnig_ical', url: itnig, external_id: 'itnig', name: 'Itnig', country_filter: countryFilter }
  } else if (group) {
    const res = await fetch(meetupIcalUrl(group), { signal: AbortSignal.timeout(15_000) })
    await res.body?.cancel()
    if (!res.ok) return json({ error: 'No encontramos ese grupo de Meetup' }, 404)
    source = { kind: 'meetup_ical', url: `https://www.meetup.com/${group}/`, external_id: group,
      name: group, country_filter: countryFilter }
  } else if (slug) {
    const found = await resolve(slug)
    if (!found) return json({ error: 'No encontramos ese enlace en Luma' }, 404)
    if (found.kind === 'event') {
      if (!orgId) return json({ error: 'Elige una organización para el evento' }, 400)
      const payload = fromLuma(found.data)
      const { data, error } = await db.rpc('ingest_event', {
        payload: { ...payload, source_id: null, org_id: orgId,
          id_base: eventIdBase(payload.name, payload.starts_at), short: shortName(payload.name) },
      })
      if (error) return json({ error: error.message }, 500)
      if (data?.reason === 'other_org') {
        return json({ error: 'Ese evento ya está en otra organización', event: data }, 409)
      }
      await db.from('import_suggestions').update({ status: 'accepted' }).eq('external_id', payload.external_id)
      return json({ kind: 'event', event: data })
    }
    const cal = found.data.calendar
    source = { kind: 'luma_calendar', url: `https://luma.com/${cal.slug ?? slug}`, external_id: cal.api_id,
      name: cal.name, country_filter: countryFilter }
  } else {
    return json({ error: 'Solo admitimos enlaces de luma.com, meetup.com y la agenda itnig.net/events/' }, 400)
  }

  const { data: existing } = await db.from('event_sources').select('id, org_id')
    .eq('kind', source.kind).eq('external_id', source.external_id).maybeSingle()
  if (existing) return json({ error: 'Esa fuente ya está añadida', source_id: existing.id }, 409)

  if (newOrg) {
    try {
      orgId = await createOrg(db, newOrg)
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : String(error) }, 500)
    }
  }

  const { data: created, error } = await db.from('event_sources')
    .insert({ ...source, org_id: orgId, created_by: userIdOf(caller) })
    .select('id, org_id, kind, url, external_id, country_filter, name')
    .single()
  if (error) return json({ error: error.message }, 500)
  await db.from('import_suggestions').update({ status: 'accepted' }).eq('external_id', source.external_id)

  const stats = emptyStats()
  await syncSource(db, created as Source, stats, deadline)
  return json({ kind: 'source', source: created, org_id: orgId, stats }, 201)
})
