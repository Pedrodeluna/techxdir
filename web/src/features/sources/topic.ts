// The topic verdict of a discovery suggestion, as the admin sees it.

export type Topic = 'tech' | 'not_tech' | 'unsure' | 'none'

/** Same rule as topicOf() in supabase/functions/_shared/topics.ts. */
export function topicOf(score: number | null, threshold: number): Topic {
  if (score === null) return 'none'
  if (score >= threshold) return 'tech'
  if (score <= 1 - threshold) return 'not_tech'
  return 'unsure'
}

/**
 * The tech score as a whole percentage. A doubtful one stays strictly between
 * the two limits, so 0.846 with a threshold of 0.85 reads 84 %, not 85 %.
 */
export function topicPercent(score: number, threshold: number): number {
  const percent = Math.round(score * 100)
  if (topicOf(score, threshold) !== 'unsure') return percent
  // Rounded to hundredths first: 0.85 * 100 is 85.00000000000001.
  const limit = Math.round(threshold * 10_000) / 100
  const highest = Math.ceil(limit) - 1
  const lowest = Math.floor(100 - limit) + 1
  return Math.max(lowest, Math.min(highest, percent))
}
