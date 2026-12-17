// MiniMax chat client for the vision slot (category recognition, image-aware
// selling-point analysis). Uses the OpenAI-compatible endpoint so the model
// choice stays user-configurable (DeepSeek-Flash on MiniMax, or another
// multimodal route). Endpoint: POST {baseUrl}/v1/chat/completions.
import { resolveApiKey } from './minimax.js'

export async function minimaxChat({ baseUrl, apiKey, model, prompt, images = [], maxTokens = 1200, signal }) {
  const content = [{ type: 'text', text: prompt }]
  for (const image of images) {
    content.push({ type: 'image_url', image_url: { url: image } })
  }
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      max_tokens: maxTokens,
      temperature: 0.2,
    }),
    signal,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload || payload.error) {
    const message = payload?.error?.message ?? payload?.message ?? `HTTP ${response.status}`
    const error = new Error(`MiniMax chat failed: ${message}`)
    error.code = String(payload?.error?.code ?? response.status)
    throw error
  }
  const text = payload.choices?.[0]?.message?.content ?? ''
  return {
    text: typeof text === 'string' ? text : '',
    usage: payload.usage ?? null,
    requestId: payload.id ?? null,
  }
}

export async function resolveVisionKey({ credentials, env } = {}) {
  return resolveApiKey({ credentials, env })
}
