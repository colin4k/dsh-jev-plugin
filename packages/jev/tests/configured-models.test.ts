import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JevAdapter } from '../src/adapter.ts'
import { listConfiguredJevModels, resolveConfiguredJevModel } from '../src/configured-models.ts'
import type { JevConnection, JevRequest } from '../src/types.ts'
import { replayNetworkResponses } from '../src/wire.ts'

const request: JevRequest = {
  state: { task: 'route' },
  questions: [
    { id: 'route', kind: 'choice', prompt: 'Choose a path', options: [
      { id: 'left', description: 'Left path' }, { id: 'right', description: 'Right path' },
    ] },
  ],
}

const configured = (value: object) => value as never

afterEach(() => vi.unstubAllGlobals())

describe('configured DSH Jev models', () => {
  it('discovers only Jev classifiers and honors an explicit provider model table', () => {
    const value = configured({
      typesafe: { apiKeyEnv: 'TYPESAFE_API_KEY' },
      unrelated: { api: 'openai-completions', models: [{ id: 'chat-only', name: 'Chat' }] },
      custom: { api: 'openai-completions', baseURL: 'https://openrouter.ai/api/v1', models: [
        { id: '~typesafe/jev-custom', name: 'Configured Jev' },
      ] },
    })
    const models = listConfiguredJevModels(value)
    expect(models.some(model => model.provider === 'typesafe' && model.model === 'jev-latest')).toBe(true)
    expect(models.some(model => model.provider === 'custom' && model.model === '~typesafe/jev-custom')).toBe(true)
    expect(models.some(model => model.provider === 'unrelated')).toBe(false)
    expect(models.every(model => !('headers' in model) && !('credentialRef' in model))).toBe(true)
  })

  it('resolves endpoint and credential without persisting the secret', () => {
    const value = configured({ typesafe: { apiKeyEnv: 'TYPESAFE_API_KEY', headers: { 'x-test': 'configured' } } })
    const model = resolveConfiguredJevModel(value, { provider: 'typesafe', model: 'jev-latest' })!
    expect(model.credentialRef).toBe('TYPESAFE_API_KEY')
    expect(model.classifier.baseUrl).toBe('https://api.typesafe.ai/v1/')
    expect(model.headers).toEqual({ 'x-test': 'configured' })
    expect(resolveConfiguredJevModel(value, { provider: 'typesafe', model: 'missing' })).toBeUndefined()
  })

  it('dispatches a typed classifier request and keeps a replayable bounded audit', async () => {
    const value = configured({ typesafe: { apiKeyEnv: 'TYPESAFE_API_KEY' } })
    const resolved = resolveConfiguredJevModel(value, { provider: 'typesafe', model: 'jev-latest' })!
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ answers: {
      route: { type: 'choice', choice: 'left', probabilities: { left: 0.8, right: 0.2 }, confidence: 0.9 },
    } }), { status: 200, headers: { 'content-type': 'application/json', 'x-request-id': 'classifier-test' } }))
    vi.stubGlobal('fetch', fetchMock)
    const adapter = new JevAdapter()
    const connection: JevConnection = {
      connectionId: 'jev-configured', configuredProvider: 'typesafe', baseUrl: resolved.classifier.baseUrl,
      model: resolved.classifier.id, credentialRef: resolved.credentialRef, timeoutMs: 1_000,
      apiKey: 'test-secret', classifier: resolved.classifier, providerHeaders: resolved.headers,
    }
    const issued = adapter.issue(request, connection)
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream({
      provider: 'jev-system-one', model: connection.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: issued.envelope }] }],
    } as unknown as GenerateOptions)) chunks.push(chunk)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://api.typesafe.ai/v1/systemone')
    expect(issued.records[0]).toMatchObject({
      questionIds: ['route'], status: 'succeeded', httpStatus: 200, requestId: 'classifier-test',
      requestBody: { model: 'jev-latest', state: { task: 'route' } },
      classifierResult: { stopReason: 'stop', answers: { route: { choice: 'left' } } },
    })
    expect(replayNetworkResponses(request, issued.records, 'jev-configured').answers[0]).toMatchObject({ id: 'route', optionId: 'left' })
    expect(JSON.stringify(chunks)).toContain('left')
    expect(JSON.stringify(issued.records)).toContain('classifier-test')
    expect(JSON.stringify(issued.records)).not.toContain('test-secret')
    issued.release()
  })
})
