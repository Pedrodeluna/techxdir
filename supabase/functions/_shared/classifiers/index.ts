// The registry of topic classifiers. Adding a provider means one file that
// implements TopicClassifier and one entry here; nothing else changes.
import type { ClassifierSettings, TopicClassifier } from '../topics.ts'
import { CLOUDFLARE_API_BASE, CloudflareClassifier } from './cloudflare.ts'
import { JEV_API_BASE, JevClassifier } from './jev.ts'

type Env = (name: string) => string | undefined

const PROVIDERS: Record<string, (model: string, env: Env) => TopicClassifier | string> = {
  jev: (model, env) => {
    const key = env('JEV_API_KEY')
    return key ? new JevClassifier(key, model, env('JEV_API_BASE') || JEV_API_BASE) : 'Falta el secreto JEV_API_KEY'
  },
  cloudflare: (model, env) => {
    const missing = ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'].filter(name => !env(name))
    if (missing.length) return `Falta el secreto ${missing.join(' y ')}`
    return new CloudflareClassifier(env('CLOUDFLARE_ACCOUNT_ID')!, env('CLOUDFLARE_API_TOKEN')!, model,
      env('CLOUDFLARE_API_BASE') || CLOUDFLARE_API_BASE)
  },
}

/** The configured classifier, or why there is none. */
export function classifierFor(settings: ClassifierSettings, env: Env = name => Deno.env.get(name)): TopicClassifier | string {
  const build = PROVIDERS[settings.provider]
  if (!build) return `Proveedor desconocido: ${settings.provider}`
  return build(settings.model, env)
}
