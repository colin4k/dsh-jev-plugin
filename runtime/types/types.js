/** Public Jev judgment, operation, and safe Remote data types. */
export function isJevConnectionId(id) {
    return id === 'jev' || id === 'jev-configured';
}
/** Resolve the explicitly selected protocol; custom URLs do not change its identity. */
export function resolveConnectionIdentity(values, id, configured) {
    const connectionId = id ?? (values.judgmentModel === 'luna' ? `luna-${values.lunaApi}`
        : values.configuredJevModel === null || values.configuredJevModel === undefined ? 'jev' : 'jev-configured');
    const baseUrl = connectionId === 'jev-configured' ? configured?.baseUrl ?? ''
        : connectionId === 'jev' ? values.baseUrl
            : connectionId === 'luna-openrouter' ? values.lunaOpenRouterBaseUrl : values.lunaOpenAIBaseUrl;
    let safeUrl = '';
    try {
        const url = new URL(baseUrl.trim());
        if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && !url.search && !url.hash)
            safeUrl = url.toString();
    }
    catch { /* An unconfigured address has no dispatchable URL. */ }
    return { connectionId, baseUrl: safeUrl,
        model: connectionId === 'jev-configured' ? configured?.model ?? values.configuredJevModel?.model.trim() ?? ''
            : connectionId === 'jev' ? values.model.trim() : connectionId === 'luna-openrouter' ? 'openai/gpt-6-luna-decisions' : 'gpt-6-luna',
        credentialRef: (connectionId === 'jev-configured' ? configured?.credentialRef ?? ''
            : connectionId === 'jev' ? values.credentialRef
                : connectionId === 'luna-openrouter' ? values.lunaOpenRouterCredentialRef : values.lunaOpenAICredentialRef).trim(),
        timeoutMs: values.timeoutMs,
        ...connectionId === 'jev-configured' ? { configuredProvider: configured?.configuredProvider ?? values.configuredJevModel?.provider.trim() ?? '' } : {} };
}
//# sourceMappingURL=types.js.map