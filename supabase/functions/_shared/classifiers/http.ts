// The HTTP call every provider adapter makes: POST JSON, retry rate limits and
// server errors, and turn other failures into a ClassifierError.
import { ClassifierError } from '../topics.ts'

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export async function postJson(
  label: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const payload = JSON.stringify(body)
  for (let attempt = 0; ; attempt++) {
    const res = await fetcher(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: payload,
      signal: AbortSignal.timeout(10_000),
    })
    if (res.ok) return await res.json()
    const detail = (await res.text().catch(() => '')).slice(0, 200)
    // 429 rate limit, 5xx overloaded: back off, honoring retry-after up to 5 s.
    // Three tries of 10 s and two waits of 5 s stay within MAX_CALL_MS (40 s).
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      const after = Number(res.headers.get('retry-after'))
      await wait(Math.min(after > 0 ? after * 1000 : 1000 * 2 ** attempt, 5_000))
      continue
    }
    throw new ClassifierError(res.status, `${label} ${res.status}${detail ? `: ${detail}` : ''}`)
  }
}
