/**
 * Minimal MiniMax OpenAPI client for MiniMax-H3-Image generation and editing.
 * Endpoint: POST {baseUrl}/v1/images/edits (Bearer auth, JSON images[] with image_url).
 * Notes from the official API doc:
 * - The endpoint is NOT idempotent: timeout or disconnect still bills successful images; callers must not auto-retry.
 * - Server waits up to 600 s; clients should use a timeout of at least 600 s and max_retries=0.
 * - data[] always has n items; per-item `error` marks failure. HTTP 200 means at least one success.
 */

export const IMAGE_EDIT_TIMEOUT_MS = 600_000

/**
 * Resolve the MiniMax API key from the DSH credentials service first, then
 * the environment. The credentials service returns a Promise of
 * { value, source } (never the raw string), so it must be awaited and
 * unwrapped; passing the promise itself would send "Bearer [object Promise]".
 */
export async function resolveApiKey({ credentials, env } = {}) {
  if (credentials?.resolve) {
    try {
      const hit = await credentials.resolve('MINIMAX_API_KEY')
      const value = typeof hit === 'string' ? hit : hit?.value
      if (typeof value === 'string' && value.trim()) return value.trim()
    } catch {
      // Fall through to the environment variable.
    }
  }
  const fromEnv = env?.MINIMAX_API_KEY
  return typeof fromEnv === 'string' && fromEnv.trim() ? fromEnv.trim() : null
}

export function toDataUrl(bytes, mediaType) {
  return `data:${mediaType};base64,${Buffer.from(bytes).toString('base64')}`
}

export async function minimaxImageEdit({ baseUrl, apiKey, model, prompt, images, size, aspectRatio, area, signal }) {
  const body = { model, prompt }
  body.images = images.map((image) => ({ image_url: image }))
  if (size) {
    body.size = size
  } else {
    if (aspectRatio && aspectRatio !== 'auto') body.aspect_ratio = aspectRatio
    if (area) body.area = area
  }
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/v1/images/edits`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload || payload.error) {
    const message = payload?.error?.message ?? payload?.message ?? `HTTP ${response.status}`
    const error = new Error(`MiniMax image edit failed: ${message}`)
    error.code = String(payload?.error?.code ?? response.status)
    throw error
  }
  const results = (payload.data ?? []).map((item) => ({
    ok: !item.error,
    url: item.url ?? null,
    size: item.size ?? null,
    revisedPrompt: item.revised_prompt ?? null,
    error: typeof item.error === 'string' ? item.error : (item.error?.message ?? null),
  }))
  return {
    results,
    usage: payload.usage ?? null,
    requestId: payload.request_id ?? null,
    outputFormat: payload.output_format ?? 'jpeg',
  }
}
