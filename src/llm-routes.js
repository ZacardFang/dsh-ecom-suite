// Shared DSH llm.stream helpers for auxiliary vision calls. These are direct
// model calls (not agent turns): they pass an explicit provider/model route
// and persist input images as DSH attachments first.

export const FALLBACK_CODES = new Set(['MISSING_CREDENTIAL', 'ACCOUNT_SIGN_IN_REQUIRED'])

export function isRetryableLlmError(error) {
  const code = String(error?.code ?? '')
  return FALLBACK_CODES.has(code) || code.startsWith('ECOM_SUITE_LLM')
}

const MEDIA_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }

function normalizeMediaType(value) {
  const type = String(value ?? '').split(';')[0].trim().toLowerCase()
  if (type === 'image/jpg') return 'image/jpeg'
  return ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type) ? type : null
}

/**
 * Turn a data URL or an http(s) image URL into a DSH image attachment ref.
 * DSH's model service consumes attachments (not vendor image URLs), so this
 * also lets any vision-capable DSH route accept the same inputs.
 */
export async function saveImageSourceAsAttachment(attachments, source, name) {
  if (!attachments?.saveImage) throw new Error('DSH attachments service is unavailable for vision input.')
  const value = String(source ?? '')
  let bytes
  let mediaType
  if (value.startsWith('data:')) {
    const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(value)
    if (!match) throw new Error('Unsupported image data URL for vision input.')
    mediaType = normalizeMediaType(match[1])
    if (!mediaType) throw new Error('Unsupported image media type for vision input: ' + match[1])
    bytes = new Uint8Array(Buffer.from(match[2], 'base64'))
  } else if (/^https?:\/\//i.test(value)) {
    const response = await fetch(value)
    if (!response.ok) throw new Error(`Failed to download vision input: HTTP ${response.status}`)
    const contentType = normalizeMediaType(response.headers.get('content-type'))
    const ext = (new URL(value).pathname.split('.').pop() ?? '').toLowerCase()
    mediaType = contentType ?? MEDIA_BY_EXT[ext]
    if (!mediaType) throw new Error('Unsupported image media type for vision input.')
    bytes = new Uint8Array(await response.arrayBuffer())
  } else {
    throw new Error('Vision input must be an image data URL or http(s) URL.')
  }
  return attachments.saveImage({ data: bytes, mediaType, name: name || 'ecom-suite-vision-input' })
}

/**
 * One direct streaming call against an explicit DSH provider/model route.
 * Error codes follow DSH's LlmFailure codes so fallback decisions can be made
 * per capability.
 */
export async function streamTextOnce({ llm, provider, model, messages, system, temperature = 0.2, maxTokens = 1200, signal, label = 'LLM call' }) {
  if (!llm?.stream) {
    const error = new Error('LLM service unavailable (' + label + ').')
    error.code = 'ECOM_SUITE_LLM_UNAVAILABLE'
    throw error
  }
  const chunks = llm.stream({ provider, model, messages, system, temperature, maxTokens, signal })
  let out = ''
  let sawDelta = false
  for await (const chunk of chunks) {
    if (chunk.type === 'text-delta') {
      out += chunk.text
      sawDelta = true
    }
    if (chunk.type === 'block-end' && chunk.block?.type === 'text' && !sawDelta) out += chunk.block.text ?? ''
    if (chunk.type === 'finish') {
      const reason = chunk.reason
      if (reason === 'aborted' || reason?.kind === 'aborted') {
        const error = new Error(label + ' aborted.')
        error.code = 'ECOM_SUITE_LLM_ABORTED'
        throw error
      }
      if (reason === 'error' || reason?.kind === 'error') {
        const failure = reason.failure
        const error = new Error(`${label} failed: [${failure?.code ?? '?'}] ${failure?.message ?? 'unknown error'}`)
        error.code = failure?.code ?? 'ECOM_SUITE_LLM_ERROR'
        throw error
      }
    }
  }
  if (!out.trim()) {
    const error = new Error(`${label} returned empty output from ${provider}/${model}.`)
    error.code = 'ECOM_SUITE_LLM_EMPTY'
    throw error
  }
  return out
}

export async function streamTextWithRoutes({ llm, routes, messages, system, temperature, maxTokens, signal, label }) {
  const list = Array.isArray(routes) ? routes.filter((route) => route?.provider && route?.model) : []
  if (!list.length) {
    const error = new Error('No model route is configured for ' + label + '.')
    error.code = 'ECOM_SUITE_LLM_NO_ROUTE'
    throw error
  }
  let lastError = null
  for (const route of list) {
    try {
      const text = await streamTextOnce({
        llm,
        provider: route.provider,
        model: route.model,
        messages,
        system,
        temperature,
        maxTokens,
        signal,
        label,
      })
      return { text, provider: route.provider, model: route.model }
    } catch (error) {
      lastError = error
      if (!isRetryableLlmError(error)) throw error
    }
  }
  throw lastError ?? new Error(label + ' failed.')
}
