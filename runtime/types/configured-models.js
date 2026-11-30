import { builtinModels } from '@earendil-works/pi-ai/providers/all';
let catalog;
function models() {
    catalog ??= builtinModels();
    return catalog;
}
/** Shared registry used to invoke the built-in classifier implementation. */
export function configuredModelStore() { return models(); }
function record(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/** Keep aliases such as `opencodego`/`opencode-go` comparable without leaking profile data. */
export function providerProfiles(value) {
    if (!record(value))
        return {};
    const providers = record(value.providers) ? value.providers : value;
    return Object.fromEntries(Object.entries(providers).filter(([, profile]) => record(profile)));
}
export function isJevModel(id, name = '') {
    return /(?:^|[/:_\s-])jev(?:$|[/:_\s.-])/i.test(id) || /\bjev\b/i.test(name);
}
function text(value, fallback = '') {
    return typeof value === 'string' ? value.trim() : fallback;
}
function safeHeaders(value) {
    if (!record(value))
        return undefined;
    const entries = Object.entries(value).filter((entry) => typeof entry[1] === 'string' || entry[1] === null);
    return entries.length === 0 ? undefined : Object.fromEntries(entries);
}
function normalizedId(value) {
    return value.toLowerCase().replaceAll(/[^a-z0-9]/g, '');
}
function normalizedUrl(value) {
    try {
        return new URL(value).toString().replace(/\/$/, '');
    }
    catch {
        return value.replace(/\/$/, '');
    }
}
function preferredProvider(id, profile) {
    const providers = models().getProviders();
    const baseURL = normalizedUrl(text(profile.baseURL));
    return providers.find(provider => provider.id === id)
        ?? providers.find(provider => normalizedId(provider.id) === normalizedId(id))
        ?? providers.find(provider => baseURL && provider.baseUrl && normalizedUrl(provider.baseUrl) === baseURL)
        ?? models().getProvider('typesafe');
}
function classifiers(provider) {
    return models().getModelsOfType('classifier', provider?.id).filter(model => isJevModel(model.id, model.name));
}
function templateFor(modelId, provider) {
    const exact = classifiers(provider).find(model => model.id === modelId)
        ?? models().getModelsOfType('classifier').find(model => model.id === modelId && isJevModel(model.id, model.name));
    return exact ?? classifiers(models().getProvider('typesafe'))[0];
}
function entries(id, profile) {
    const provider = preferredProvider(id, profile);
    const headers = { ...provider?.headers, ...safeHeaders(profile.headers) };
    const configuredModels = Array.isArray(profile.models) ? profile.models : classifiers(provider);
    const seen = new Set();
    const result = [];
    for (const value of configuredModels) {
        if (!record(value))
            continue;
        const model = text(value.id);
        const name = text(value.name, model);
        if (!model || seen.has(model) || !isJevModel(model, name))
            continue;
        seen.add(model);
        const template = templateFor(model, provider);
        const baseUrl = text(profile.baseURL) || template.baseUrl || provider?.baseUrl || '';
        result.push({
            provider: id, model, name, providerName: text(profile.displayName, id), baseUrl,
            credentialRef: text(profile.apiKeyEnv),
            ...Object.keys(headers).length === 0 ? {} : { headers },
            classifier: {
                ...template, id: model, name, baseUrl,
                // Keep the built-in owner: its registered provider supplies the classifier implementation.
                provider: template.provider,
            },
        });
    }
    return result;
}
/** List non-secret classifier options; profile headers and credential values never leave this module. */
export function listConfiguredJevModels(value) {
    return Object.entries(providerProfiles(value)).flatMap(([provider, profile]) => entries(provider, profile).map(({ classifier: _classifier, credentialRef: _credentialRef, headers: _headers, ...entry }) => entry));
}
/** Resolve one saved reference against the latest redacted DSH model settings. */
export function resolveConfiguredJevModel(value, ref) {
    const provider = ref.provider.trim();
    const model = ref.model.trim();
    const profile = providerProfiles(value)[provider];
    return profile === undefined ? undefined : entries(provider, profile).find(entry => entry.model === model);
}
//# sourceMappingURL=configured-models.js.map