// Cloudflare's Clef decision models on Workers AI, over the REST API
// (https://developers.cloudflare.com/workers-ai/models/clef/).
//   POST {base}/accounts/{account}/ai/run/@cf/cloudflare/{clef|clef-flash}  Authorization: Bearer <token>
//   { model: 'clef-flash', state, questions: { topic: { type: 'choice', instructions, criteria } } }
// → { success, errors, result: { model, answers: { topic: { choice, confidence, probabilities } }, usage } }
// The same request and answer shape as Jev, so the score is the model's class
// probability, not a confidence it states. Input tokens are billed; output is free.
// Chat models (e.g. Llama) were tried first and dropped: they give no probabilities.
import { ClassifierError, type Subject, subjectState, TOPIC_CRITERIA, TOPIC_QUESTION, type TopicClassifier,
  type TopicResult } from '../topics.ts'
import { postJson } from './http.ts'

export const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4'
export const CLOUDFLARE_DEFAULT_MODEL = '@cf/cloudflare/clef-flash'

/** A Workers AI catalog id such as @cf/cloudflare/clef-flash: it goes in the URL path as is. */
const MODEL_ID = /^@[a-z0-9-]+(\/[a-z0-9][a-z0-9._-]*)+$/i

type ClefAnswer = { type?: string; choice?: string; confidence?: number; probabilities?: Record<string, number> }
type ClefResult = { model?: string; answers?: Record<string, ClefAnswer>; usage?: { input_tokens: number; output_tokens: number } }
type CloudflareResponse = { success?: boolean; errors?: { code?: number; message?: string }[]; result?: ClefResult }

export class CloudflareClassifier implements TopicClassifier {
  readonly provider = 'cloudflare'

  constructor(
    private readonly accountId: string,
    private readonly apiToken: string,
    /** The Workers AI model id, e.g. @cf/cloudflare/clef-flash. */
    readonly model: string,
    private readonly base = CLOUDFLARE_API_BASE,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  body(subject: Subject) {
    return {
      // The body names the model without its catalog prefix: clef or clef-flash.
      model: this.model.split('/').pop(),
      state: subjectState(subject),
      questions: { topic: { type: 'choice', instructions: TOPIC_QUESTION, criteria: TOPIC_CRITERIA } },
    }
  }

  async classify(subject: Subject, opts: { deadline?: number } = {}): Promise<TopicResult> {
    // The model id goes in the path as is: its slashes are part of the route,
    // so anything that could change the route is refused before calling.
    if (!MODEL_ID.test(this.model) || this.model.includes('..')) {
      throw new ClassifierError(400, `Cloudflare: invalid model id "${this.model}" (expected e.g. ${CLOUDFLARE_DEFAULT_MODEL})`)
    }
    const url = `${this.base.replace(/\/$/, '')}/accounts/${encodeURIComponent(this.accountId)}/ai/run/${this.model}`
    const response = await postJson('Cloudflare', url, { 'Authorization': `Bearer ${this.apiToken}` },
      this.body(subject), this.fetcher, opts.deadline) as CloudflareResponse
    return this.read(response)
  }

  private read(response: CloudflareResponse): TopicResult {
    // A 200 with success: false is Cloudflare refusing the request itself
    // (model not available, input rejected). Every suggestion is sent in the
    // same shape, so it would fail the same way for all: stop the run.
    if (response.success === false) {
      const error = response.errors?.map(e => e.message).filter(Boolean).join('; ') || 'unknown error'
      throw new ClassifierError(422, `Cloudflare: ${error}`)
    }
    const result = response.result
    const answer = result?.answers?.topic
    const tech = answer?.probabilities?.tech
    if (typeof tech !== 'number' || !(tech >= 0 && tech <= 1)) {
      throw new ClassifierError(502, 'Cloudflare returned an answer without a tech probability')
    }
    return {
      tech,
      provider: this.provider,
      model: result?.model ?? this.model,
      raw: answer,
      usage: result?.usage,
    }
  }
}
