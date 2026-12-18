// Image-generation adapters for the supported vendors. All adapters take the
// same normalized request and return the MiniMax-compatible result shape:
// { results: [{ ok, url, size, error }], usage, requestId, outputFormat }.
import { minimaxImageEdit } from './minimax.js'
import {
  findImageProvider,
  findImageModel,
  imageProviderBaseUrl,
  resolveImagePixelSize,
} from './image-catalog.js'

function adapterError(label, payload, status) {
  const detail = payload?.error?.message ?? payload?.error ?? payload?.message ?? payload?.msg
  const code = payload?.error?.code ?? payload?.code ?? payload?.error?.type ?? status
  const error = new Error(`${label} failed: ${typeof detail === 'string' ? detail : JSON.stringify(detail ?? `HTTP ${status}`)}`)
  error.code = String(code ?? status)
  return error
}

async function responseJson(response) {
  return response.json().catch(() => null)
}

function sizeFromText(text) {
  const match = /^(\d{2,5})\s*[xX×*]\s*(\d{2,5})$/.exec(String(text ?? '').trim())
  return match ? { w: Number(match[1]), h: Number(match[2]) } : null
}

function formatFromUrl(url) {
  const ext = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(String(url ?? ''))?.[1]?.toLowerCase()
  if (ext === 'png') return 'png'
  if (ext === 'webp') return 'webp'
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg'
  return null
}

async function dashscopeGenerate({ provider, model, apiKey, prompt, images, size, aspectRatio, area, signal }) {
  const pixel = resolveImagePixelSize({ model, size, aspectRatio, area })
  const body = {
    model: model.id,
    input: {
      messages: [{
        role: 'user',
        content: [
          ...images.map((image) => ({ image })),
          { text: prompt },
        ],
      }],
    },
    parameters: {
      size: `${pixel.width}*${pixel.height}`,
      n: 1,
      watermark: false,
    },
  }
  const response = await fetch(imageProviderBaseUrl(provider), {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  const payload = await responseJson(response)
  if (!response.ok || !payload || payload.error || (payload.code && !payload.output)) {
    throw adapterError('通义万相', payload, response.status)
  }
  const content = payload.output?.choices?.[0]?.message?.content ?? []
  const urls = []
  for (const item of Array.isArray(content) ? content : []) {
    if (typeof item?.image === 'string' && item.image) urls.push(item.image)
  }
  if (!urls.length) throw adapterError('通义万相', { message: 'provider returned no image' }, response.status)
  const reported = sizeFromText(payload.usage?.size) ?? { w: pixel.width, h: pixel.height }
  return {
    results: urls.map((url) => ({ ok: true, url, size: `${reported.w}x${reported.h}`, error: null })),
    usage: payload.usage ?? null,
    requestId: payload.request_id ?? null,
    outputFormat: 'png',
  }
}

async function arkGenerate({ provider, model, apiKey, prompt, images, size, aspectRatio, area, signal }) {
  const pixel = resolveImagePixelSize({ model, size, aspectRatio, area })
  const body = {
    model: model.id,
    prompt,
    image: images.length === 1 ? images[0] : images,
    size: pixel.size,
    response_format: 'url',
    watermark: false,
  }
  const endpoint = imageProviderBaseUrl(provider).replace(/\/$/, '') + '/images/generations'
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  const payload = await responseJson(response)
  if (!response.ok || !payload || payload.error) throw adapterError('火山方舟 Seedream', payload, response.status)
  const data = Array.isArray(payload.data) ? payload.data : []
  const results = data.map((item) => ({
    ok: Boolean(item?.url),
    url: item?.url ?? null,
    size: typeof item?.size === 'string' ? item.size : pixel.size,
    revisedPrompt: item?.revised_prompt ?? null,
    error: item?.error ? String(item.error.message ?? item.error) : (item?.url ? null : 'provider returned no image'),
  }))
  if (!results.length || !results.some((item) => item.ok)) {
    throw adapterError('火山方舟 Seedream', { message: 'provider returned no image' }, response.status)
  }
  return {
    results,
    usage: payload.usage ?? null,
    requestId: payload.request_id ?? payload.id ?? null,
    outputFormat: payload.output_format ?? null,
  }
}

async function hunyuanGenerate({ provider, model, apiKey, prompt, images, size, aspectRatio, area, signal }) {
  const pixel = resolveImagePixelSize({ model, size, aspectRatio, area })
  const body = {
    model: model.id,
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        ...images.map((image) => ({ type: 'image_url', image_url: { url: image } })),
      ],
    }],
    size: pixel.size,
  }
  // Hy-Image-3.5 (final) requires task_type; the preview model does not use it.
  // generation_mode is intentionally omitted so the service chooses the mode.
  if (model.id === 'hy-image-v3.5') body.task_type = images.length ? 'image2image' : 'text2image'
  const endpoint = imageProviderBaseUrl(provider).replace(/\/$/, '') + '/' + model.endpoint
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  const payload = await responseJson(response)
  if (!response.ok || !payload || payload.error) throw adapterError('腾讯混元生图', payload, response.status)
  const image = payload.choices?.[0]?.delta?.image
  if (!image?.url) throw adapterError('腾讯混元生图', { message: 'provider returned no image' }, response.status)
  const width = Number(image.width) || pixel.width
  const height = Number(image.height) || pixel.height
  return {
    results: [{ ok: true, url: image.url, size: `${width}x${height}`, error: null }],
    usage: payload.tokenhub_usage ?? payload.usage ?? null,
    requestId: payload.request_id ?? payload.id ?? null,
    outputFormat: formatFromUrl(image.url),
  }
}

/**
 * Dispatch one normalized image request to the selected provider adapter.
 * `minimaxBaseUrl` is the existing user-configurable MiniMax endpoint; other
 * providers use their documented endpoint or env override.
 */
export async function generateImageWithRoute({
  providerId,
  modelId,
  apiKey,
  prompt,
  images,
  size,
  aspectRatio,
  area,
  minimaxBaseUrl,
  signal,
}) {
  const provider = findImageProvider(providerId)
  const model = findImageModel(providerId, modelId)
  if (!provider) throw new Error('不支持的图像提供商：' + providerId)
  if (!model) throw new Error('不支持的图像模型：' + providerId + ' / ' + modelId)
  if (images.length > model.maxReferences) {
    throw new Error(`${model.name} 最多支持 ${model.maxReferences} 张参考图，当前为 ${images.length} 张。`)
  }
  if (providerId === 'minimax-image') {
    return minimaxImageEdit({
      baseUrl: minimaxBaseUrl ?? provider.defaultBaseUrl,
      apiKey,
      model: model.id,
      prompt,
      images,
      size,
      aspectRatio,
      area,
      signal,
    })
  }
  const request = { provider, model, apiKey, prompt, images, size, aspectRatio, area, signal }
  if (providerId === 'dashscope') return dashscopeGenerate(request)
  if (providerId === 'ark') return arkGenerate(request)
  if (providerId === 'hunyuan') return hunyuanGenerate(request)
  throw new Error('图像提供商 ' + providerId + ' 尚未实现适配器。')
}
