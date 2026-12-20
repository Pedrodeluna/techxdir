// The HTTP call every provider adapter makes: POST JSON, retry rate limits and
// server errors, and turn other failures into a ClassifierError. Nothing runs
// past the caller's deadline: each try is cut to the time left, and a retry
// that cannot fit is not made.
import { ClassifierError, OutOfTime } from '../topics.ts'

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** The longest one try may take. */
const TRY_MS = 10_000
/** A try with less time than this left is not worth starting. */
const MIN_TRY_MS = 2_000

export async function postJson(
  label: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  fetcher: typeof fetch = fetch,
  deadline = Infinity,
): Promise<unknown> {
  const payload = JSON.stringify(body)
  for (let attempt = 0; ; attempt++) {
    const left = deadline - Date.now()
    if (left < MIN_TRY_MS) throw new OutOfTime(label)
    let res: Response
    try {
      res = await fetcher(url, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: payload,
        signal: AbortSignal.timeout(Math.min(TRY_MS, left)),
      })
      if (res.ok) return await res.json()
    } catch (error) {
      if (Date.now() >= deadline) throw new OutOfTime(label)
      throw error
    }
    const detail = (await res.text().catch(() => '')).slice(0, 200)
    // 429 rate limit, 5xx overloaded: back off, honoring retry-after up to 5 s,
    // three tries at most, and only when the next try still fits.
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      const after = Number(res.headers.get('retry-after'))
      const pause = Math.min(after > 0 ? after * 1000 : 1000 * 2 ** attempt, 5_000)
      if (deadline - Date.now() - pause >= MIN_TRY_MS) {
        await wait(pause)
        continue
      }
    }
    throw new ClassifierError(res.status, `${label} ${res.status}${detail ? `: ${detail}` : ''}`)
  }
}
