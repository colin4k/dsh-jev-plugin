/** Dedicated System One adapter used only by JevService's typed one-shot calls. */
import { randomUUID } from 'node:crypto'
import { LlmAdapter, LlmError, attributionHeaders, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import type { ClassifierApi, ClassifierModel, FetchFunction, ProviderHeaders } from '@earendil-works/pi-ai'
import { configuredModelStore } from './configured-models.ts'
import type { JevConnectionIdentity, JevNetworkRecord, JevRequest, Json } from './types.ts'
import { classifierContext, DecisionResponseError, isJson, knownUsage, parseClassifierResponse, parseProtocolResponse, protocolBody, validateRequest } from './wire.ts'

function domainError(message: string, code: string, cause?: unknown): LlmError {
  return LlmError.fromFailure({ message, code }, { cause })
}

export const JEV_PROVIDER = 'jev-system-one'

const MAX_RESPONSE_BYTES = 2_000_000

/** Read at most 2 MB of the decompressed response body and decode it as UTF-8. */
async function readResponseBody(response: Response, signal?: AbortSignal): Promise<string> {
  const reader = response.body?.getReader()
  if (reader === undefined) return ''
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return text + decoder.decode()
      bytes += value.byteLength
      if (bytes > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => { /* Preserve the size failure if transport cleanup fails. */ })
        throw domainError('Jev response exceeds 2 MB', 'INVALID_RESPONSE')
      }
      text += decoder.decode(value, { stream: true })
    }
  } catch (error) {
    if (error instanceof LlmError) throw error
    throw domainError('Decision response could not be read', signal?.aborted ? 'ABORTED' : 'NETWORK', error)
  } finally {
    reader.releaseLock()
  }
}

export interface JevConnection extends JevConnectionIdentity {
  apiKey: string
  classifier?: ClassifierModel<ClassifierApi>
  providerHeaders?: ProviderHeaders
}

interface PendingCall {
  request: JevRequest
  connection: JevConnection
  canStart?: () => boolean
  records: JevNetworkRecord[]
  record?: (records: readonly JevNetworkRecord[]) => Promise<void>
}

/** The adapter never advertises a chat model and rejects calls lacking a service-issued nonce. */
export class JevAdapter extends LlmAdapter {
  private readonly pending = new Map<string, PendingCall>()

  issue(request: JevRequest, connection: JevConnection, canStart?: () => boolean,
    record?: (records: readonly JevNetworkRecord[]) => Promise<void>): { envelope: string; records: readonly JevNetworkRecord[]; release: () => void } {
    const nonce = randomUUID()
    const records: JevNetworkRecord[] = []
    this.pending.set(nonce, { request, connection, canStart, record, records })
    return {
      envelope: JSON.stringify({ version: 1, nonce, state: request.state, questions: request.questions }),
      records,
      release: () => { this.pending.delete(nonce) },
    }
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const { nonce, request } = this.envelope(options)
    const call = this.pending.get(nonce)
    if (call === undefined || options.model !== call.connection.model
      || JSON.stringify(request) !== JSON.stringify(call.request)) {
      throw domainError('Jev accepts only issued typed judgments', 'UNSUPPORTED_OPTION')
    }
    const { connection } = call
    const limit = connection.connectionId === 'luna-openrouter' ? 200 : request.questions.length
    for (let offset = 0; offset < request.questions.length; offset += limit) {
      if (options.signal?.aborted) throw domainError('Decision request was cancelled or timed out', 'ABORTED')
      if (call.canStart?.() === false) throw domainError('Decision feature was disabled before dispatch', 'FEATURE_DISABLED')
      const part: JevRequest = { state: request.state, questions: request.questions.slice(offset, offset + limit) }
      const exchange: JevNetworkRecord = { id: randomUUID(), questionIds: part.questions.map(question => question.id),
        requestBody: connection.connectionId === 'jev-configured'
          ? { model: connection.model, ...classifierContext(part) } as unknown as Json : protocolBody(connection.connectionId, connection.model, part),
        startedAt: new Date().toISOString(), status: 'pending' }
      call.records.push(exchange)
      await this.save(call)
      try {
        if (options.signal?.aborted) throw domainError('Decision request was cancelled or timed out', 'ABORTED')
        if (call.canStart?.() === false) throw domainError('Decision feature was disabled before dispatch', 'FEATURE_DISABLED')
        exchange.dispatchedAt = new Date().toISOString()
        if (connection.connectionId === 'jev-configured') await this.classifyExchange(exchange, part, connection, options.signal)
        else await this.exchange(exchange, part, connection, options.signal)
        exchange.status = 'succeeded'
      } catch (error) {
        exchange.status = 'failed'
        const code = error instanceof LlmError ? error.code : 'INVALID_RESPONSE'
        exchange.failure = { code, message: 'Decision network request failed' }
        throw error
      } finally {
        exchange.settledAt = new Date().toISOString()
        await this.save(call)
      }
    }
    const text = JSON.stringify(call.records.map(record => record.rawResponse))
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }

  private async save(call: PendingCall): Promise<void> {
    try { await call.record?.(call.records) }
    catch (error) { throw domainError('Decision network record could not be saved', 'LOG_WRITE_FAILED', error) }
  }

  private async capture(exchange: JevNetworkRecord, response: Response, signal?: AbortSignal): Promise<void> {
    exchange.httpStatus = response.status
    const requestId = response.headers.get('x-request-id')
    if (requestId !== null) exchange.requestId = requestId
    const raw = await readResponseBody(response, signal)
    exchange.rawResponseText = raw
    try {
      const parsed: unknown = JSON.parse(raw)
      if (isJson(parsed)) {
        exchange.rawResponse = parsed
        exchange.usage = knownUsage(parsed)
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          if ('model' in parsed && typeof parsed.model === 'string') exchange.returnedModel = parsed.model
          if (exchange.requestId === undefined && 'id' in parsed && typeof parsed.id === 'string') exchange.requestId = parsed.id
        }
      }
    } catch { /* The original body remains available even when it is not finite JSON. */ }
  }

  private httpFailure(status: number): LlmError {
    const code = status === 401 || status === 403 ? 'AUTH'
      : status === 402 ? 'PAYMENT_REQUIRED'
        : status === 429 ? 'RATE_LIMIT'
          : status >= 500 ? 'SERVER' : 'BAD_REQUEST'
    return LlmError.fromFailure({ message: `Jev service returned HTTP ${status}`, code, status })
  }

  private async exchange(exchange: JevNetworkRecord, part: JevRequest, connection: JevConnection, signal?: AbortSignal): Promise<void> {
    const response = await fetch(connection.baseUrl, {
      method: 'POST',
      headers: {
        ...attributionHeaders(),
        authorization: `Bearer ${connection.apiKey}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(exchange.requestBody),
      signal,
      redirect: 'error',
    }).catch(error => {
      if (signal?.aborted) throw domainError('Jev request was cancelled or timed out', 'ABORTED')
      throw domainError('Jev service could not be reached', 'NETWORK', error)
    })
    await this.capture(exchange, response, signal)
    if (!response.ok) throw this.httpFailure(response.status)
    try { parseProtocolResponse(exchange.rawResponse, part, connection.connectionId) }
    catch (error) { throw domainError('Decision answer failed complete type validation', error instanceof DecisionResponseError ? error.code : 'INVALID_RESPONSE') }
  }

  private async classifyExchange(exchange: JevNetworkRecord, part: JevRequest, connection: JevConnection, signal?: AbortSignal): Promise<void> {
    if (connection.classifier === undefined) throw domainError('Configured Jev model is unavailable', 'CONNECTION_MISSING')
    let captureError: unknown
    const fetchWithAudit: FetchFunction = async (input, init) => {
      try {
        const response = await fetch(input, { ...init, redirect: 'error' })
        await this.capture(exchange, response, signal)
        return new Response(exchange.rawResponseText || null, { status: response.status, statusText: response.statusText, headers: response.headers })
      } catch (error) {
        captureError = error
        throw error
      }
    }
    const result = await configuredModelStore().classify(connection.classifier, classifierContext(part), {
      apiKey: connection.apiKey,
      ...connection.providerHeaders === undefined ? {} : { headers: connection.providerHeaders },
      fetch: fetchWithAudit,
      maxRetries: 0,
      signal,
      onPayload: payload => {
        if (isJson(payload) && typeof payload === 'object' && payload !== null && !Array.isArray(payload)) exchange.requestBody = payload
      },
    })
    if (captureError !== undefined) throw captureError
    exchange.returnedModel = result.model
    if (result.usage !== undefined) exchange.usage = { inputTokens: result.usage.input, outputTokens: result.usage.output }
    if (isJson(result)) exchange.classifierResult = result
    if (result.stopReason !== 'stop') {
      if (signal?.aborted || result.stopReason === 'aborted') throw domainError('Jev request was cancelled or timed out', 'ABORTED')
      if (exchange.httpStatus !== undefined && (exchange.httpStatus < 200 || exchange.httpStatus >= 300)) throw this.httpFailure(exchange.httpStatus)
      throw domainError('Configured classifier did not complete a typed answer', 'INVALID_RESPONSE')
    }
    try { parseClassifierResponse(result, part) }
    catch (error) { throw domainError('Decision answer failed complete type validation', error instanceof DecisionResponseError ? error.code : 'INVALID_RESPONSE') }
  }

  private envelope(options: GenerateOptions): { nonce: string; request: JevRequest } {
    if (options.provider !== JEV_PROVIDER || options.system !== undefined || options.tools !== undefined
      || options.temperature !== undefined || options.stop !== undefined || options.maxTokens !== undefined
      || options.reasoningEffort !== undefined || options.messages.length !== 1) {
      throw domainError('Jev is not a chat model', 'UNSUPPORTED_OPTION')
    }
    const message = options.messages[0]
    const content = message?.role === 'user' ? message.content : undefined
    if (!Array.isArray(content) || content.length !== 1 || content[0]?.type !== 'text') {
      throw domainError('Jev accepts only issued typed judgments', 'UNSUPPORTED_OPTION')
    }
    let raw: unknown
    try { raw = JSON.parse(content[0].text) } catch {
      throw domainError('Jev typed request envelope is invalid', 'UNSUPPORTED_OPTION')
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)
      || !('version' in raw) || raw.version !== 1
      || !('nonce' in raw) || typeof raw.nonce !== 'string'
      || !('state' in raw) || !('questions' in raw)) {
      throw domainError('Jev typed request envelope is invalid', 'UNSUPPORTED_OPTION')
    }
    const request = { state: raw.state, questions: raw.questions } as JevRequest
    try { validateRequest(request) } catch {
      throw domainError('Jev typed request envelope is invalid', 'UNSUPPORTED_OPTION')
    }
    return { nonce: raw.nonce, request }
  }
}
