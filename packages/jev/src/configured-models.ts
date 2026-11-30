/** Discover typed Jev classifiers from providers already configured in DSH. */
import type { ClassifierApi, ClassifierModel, MutableModels, Provider, ProviderHeaders } from '@earendil-works/pi-ai'
import { builtinModels } from '@earendil-works/pi-ai/providers/all'
import type { JevConfiguredModel, JevModelRef } from './types.ts'

interface ProviderProfile {
  displayName?: unknown
  baseURL?: unknown
  apiKeyEnv?: unknown
  headers?: unknown
  models?: unknown
}

export interface ResolvedConfiguredJevModel extends JevConfiguredModel {
  classifier: ClassifierModel<ClassifierApi>
  credentialRef: string
  headers?: ProviderHeaders
}

let catalog: MutableModels | undefined

function models(): MutableModels {
  catalog ??= builtinModels()
  return catalog
}

/** Shared registry used to invoke the built-in classifier implementation. */
export function configuredModelStore(): MutableModels { return models() }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Keep aliases such as `opencodego`/`opencode-go` comparable without leaking profile data. */
export function providerProfiles(value: unknown): Readonly<Record<string, ProviderProfile>> {
  if (!record(value)) return {}
  const providers = record(value.providers) ? value.providers : value
  return Object.fromEntries(Object.entries(providers).filter(([, profile]) => record(profile))) as Record<string, ProviderProfile>
}

export function isJevModel(id: string, name = ''): boolean {
  return /(?:^|[/:_\s-])jev(?:$|[/:_\s.-])/i.test(id) || /\bjev\b/i.test(name)
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function safeHeaders(value: unknown): ProviderHeaders | undefined {
  if (!record(value)) return undefined
  const entries = Object.entries(value).filter((entry): entry is [string, string | null] =>
    typeof entry[1] === 'string' || entry[1] === null)
  return entries.length === 0 ? undefined : Object.fromEntries(entries)
}

function normalizedId(value: string): string {
  return value.toLowerCase().replaceAll(/[^a-z0-9]/g, '')
}

function normalizedUrl(value: string): string {
  try { return new URL(value).toString().replace(/\/$/, '') }
  catch { return value.replace(/\/$/, '') }
}

function preferredProvider(id: string, profile: ProviderProfile): Provider | undefined {
  const providers = models().getProviders()
  const baseURL = normalizedUrl(text(profile.baseURL))
  return providers.find(provider => provider.id === id)
    ?? providers.find(provider => normalizedId(provider.id) === normalizedId(id))
    ?? providers.find(provider => baseURL && provider.baseUrl && normalizedUrl(provider.baseUrl) === baseURL)
    ?? models().getProvider('typesafe')
}

function classifiers(provider?: Provider): readonly ClassifierModel<ClassifierApi>[] {
  return models().getModelsOfType('classifier', provider?.id).filter(model => isJevModel(model.id, model.name))
}

function templateFor(modelId: string, provider?: Provider): ClassifierModel<ClassifierApi> {
  const exact = classifiers(provider).find(model => model.id === modelId)
    ?? models().getModelsOfType('classifier').find(model => model.id === modelId && isJevModel(model.id, model.name))
  return exact ?? classifiers(models().getProvider('typesafe'))[0]!
}

function entries(id: string, profile: ProviderProfile): ResolvedConfiguredJevModel[] {
  const provider = preferredProvider(id, profile)
  const headers = { ...provider?.headers, ...safeHeaders(profile.headers) }
  const configuredModels = Array.isArray(profile.models) ? profile.models : classifiers(provider)
  const seen = new Set<string>()
  const result: ResolvedConfiguredJevModel[] = []
  for (const value of configuredModels) {
    if (!record(value)) continue
    const model = text(value.id)
    const name = text(value.name, model)
    if (!model || seen.has(model) || !isJevModel(model, name)) continue
    seen.add(model)
    const template = templateFor(model, provider)
    const baseUrl = text(profile.baseURL) || template.baseUrl || provider?.baseUrl || ''
    result.push({
      provider: id, model, name, providerName: text(profile.displayName, id), baseUrl,
      credentialRef: text(profile.apiKeyEnv),
      ...Object.keys(headers).length === 0 ? {} : { headers },
      classifier: {
        ...template, id: model, name, baseUrl,
        // Keep the built-in owner: its registered provider supplies the classifier implementation.
        provider: template.provider,
      },
    })
  }
  return result
}

/** List non-secret classifier options; profile headers and credential values never leave this module. */
export function listConfiguredJevModels(value: unknown): JevConfiguredModel[] {
  return Object.entries(providerProfiles(value)).flatMap(([provider, profile]) => entries(provider, profile).map(({ classifier: _classifier, credentialRef: _credentialRef, headers: _headers, ...entry }) => entry))
}

/** Resolve one saved reference against the latest redacted DSH model settings. */
export function resolveConfiguredJevModel(value: unknown, ref: JevModelRef): ResolvedConfiguredJevModel | undefined {
  const provider = ref.provider.trim()
  const model = ref.model.trim()
  const profile = providerProfiles(value)[provider]
  return profile === undefined ? undefined : entries(provider, profile).find(entry => entry.model === model)
}
