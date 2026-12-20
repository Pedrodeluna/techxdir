// TypeSafe AI's Jev decision model (https://docs.typesafe.ai/api).
//   POST {base}/v1/systemone  Authorization: Bearer <key>
//   { model, state, questions: { topic: { type: 'choice', instructions, criteria } } }
// → { model, answers: { topic: { type: 'choice', choice, confidence, probabilities } }, usage }
// Input tokens are billed; output tokens are free.
import { ClassifierError, type Subject, subjectState, TOPIC_CRITERIA, TOPIC_QUESTION, type TopicClassifier,
  type TopicResult } from '../topics.ts'
import { postJson } from './http.ts'

export const JEV_API_BASE = 'https://api.typesafe.ai'

type JevAnswer = { type?: string; choice?: string; confidence?: number; probabilities?: Record<string, number> }
type JevResponse = { model?: string; answers?: Record<string, JevAnswer>; usage?: { input_tokens: number; output_tokens: number } }

export class JevClassifier implements TopicClassifier {
  readonly provider = 'jev'

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly base = JEV_API_BASE,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  /** The request body, exported for tests and for measuring other providers on the same input. */
  body(subject: Subject) {
    return {
      model: this.model,
      state: subjectState(subject),
      questions: { topic: { type: 'choice', instructions: TOPIC_QUESTION, criteria: TOPIC_CRITERIA } },
    }
  }

  async classify(subject: Subject, opts: { deadline?: number } = {}): Promise<TopicResult> {
    const url = `${this.base.replace(/\/$/, '')}/v1/systemone`
    const response = await postJson('Jev', url, { 'Authorization': `Bearer ${this.apiKey}` }, this.body(subject),
      this.fetcher, opts.deadline)
    return this.read(response as JevResponse)
  }

  private read(response: JevResponse): TopicResult {
    const answer = response.answers?.topic
    const tech = answer?.probabilities?.tech
    if (answer?.type !== 'choice' || typeof tech !== 'number' || !(tech >= 0 && tech <= 1)) {
      throw new ClassifierError(502, 'Jev returned an answer without a tech probability')
    }
    return {
      tech,
      provider: this.provider,
      model: response.model ?? this.model,
      raw: answer,
      usage: response.usage,
    }
  }
}
