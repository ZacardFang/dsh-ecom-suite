// Supported image-generation providers and models. This is the only source of
// truth for the image capability's selectable models; the workbench renders
// these groups instead of asking for arbitrary model IDs. Each model carries
// the reference-image limits the adapters enforce before spending money.

export const IMAGE_AREA_PIXELS = {
  '1K': 1024 * 1024,
  '2K': 2048 * 2048,
  '4K': 4096 * 4096,
}

export const IMAGE_PROVIDERS = [
  {
    id: 'minimax-image',
    label: 'MiniMax',
    credentialKey: 'MINIMAX_API_KEY',
    defaultBaseUrl: 'https://api.minimax.cn',
    models: [
      {
        id: 'MiniMax-H3-Image',
        name: 'MiniMax H3 Image',
        description: '标准版，支持多参考图编辑；可输出 1K / 2K / 4K 档',
        maxReferences: 16,
      },
      {
        id: 'MiniMax-H3-Image-Highspeed',
        name: 'MiniMax H3 Image 极速版',
        description: '极速版，支持多参考图编辑；可输出 1K / 2K / 4K 档',
        maxReferences: 16,
      },
    ],
  },
  {
    id: 'dashscope',
    label: '阿里云百炼 · 通义万相',
    credentialKey: 'DASHSCOPE_API_KEY',
    baseUrlEnv: 'DASHSCOPE_IMAGE_URL',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    models: [
      {
        id: 'wan2.7-image',
        name: '通义万相 2.7',
        description: '支持多图参考与图像编辑，编辑最高 2K',
        maxReferences: 9,
        minArea: 768 * 768,
        maxArea: 2048 * 2048,
        minSide: 240,
        maxSide: 8000,
      },
      {
        id: 'wan2.7-image-pro',
        name: '通义万相 2.7 Pro',
        description: '专业版，支持多图参考与图像编辑，编辑最高 2K',
        maxReferences: 9,
        minArea: 768 * 768,
        maxArea: 2048 * 2048,
        minSide: 240,
        maxSide: 8000,
      },
    ],
  },
  {
    id: 'ark',
    label: '火山方舟 · 豆包 Seedream',
    credentialKey: 'ARK_API_KEY',
    baseUrlEnv: 'ARK_IMAGE_BASE_URL',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    models: [
      {
        id: 'doubao-seedream-5-5-261028',
        name: '豆包 Seedream 5.5',
        description: '支持单图/多图输入与图像编辑，最高 2K 档',
        maxReferences: 10,
        minArea: 921600,
        maxArea: 8294400,
        maxSide: 8192,
      },
      {
        id: 'doubao-seedream-5-0-pro-260628',
        name: '豆包 Seedream 5.0 Pro',
        description: '支持单图/多图输入与图像编辑，最高 2K 档',
        maxReferences: 10,
        minArea: 921600,
        maxArea: 4624220,
        maxSide: 8192,
      },
      {
        id: 'doubao-seedream-4-0-260415',
        name: '豆包 Seedream 4.0',
        description: '支持单图/多图输入与图像编辑，支持 4K 档',
        maxReferences: 14,
        minArea: 921600,
        maxArea: 16777216,
        maxSide: 8192,
      },
    ],
  },
  {
    id: 'hunyuan',
    label: '腾讯混元 · TokenHub',
    credentialKey: 'HUNYUAN_API_KEY',
    baseUrlEnv: 'HUNYUAN_IMAGE_BASE_URL',
    defaultBaseUrl: 'https://tokenhub.tencentmaas.com/v1/wand/hunyuan-image',
    models: [
      {
        id: 'hy-image-v3.5',
        name: '混元生图 3.5',
        description: '支持参考生图、图像编辑，最高 2K 输出',
        endpoint: 'generation',
        maxReferences: 5,
        minSide: 256,
        maxSide: 8192,
        maxArea: 4194304,
      },
      {
        id: 'hy-image-v3.5-preview',
        name: '混元生图 3.5 Preview',
        description: '支持参考生图、多轮编辑，最高 4K 输出',
        endpoint: 'v35-generation',
        maxReferences: 20,
        minSide: 256,
        maxSide: 8192,
        maxArea: 16777216,
      },
    ],
  },
]

export function findImageProvider(providerId) {
  return IMAGE_PROVIDERS.find((provider) => provider.id === providerId) ?? null
}

export function findImageModel(providerId, modelId) {
  const provider = findImageProvider(providerId)
  return provider?.models.find((model) => model.id === modelId) ?? null
}

export function isSupportedImageRoute(route) {
  if (!route?.provider || !route?.model) return false
  return Boolean(findImageModel(route.provider, route.model))
}

export function imageProviderBaseUrl(provider) {
  if (!provider) return null
  if (provider.baseUrlEnv && process.env[provider.baseUrlEnv]) return process.env[provider.baseUrlEnv]
  return provider.defaultBaseUrl ?? null
}

export function describeImageProvider(provider) {
  return {
    id: provider.id,
    label: provider.label,
    credentialKey: provider.credentialKey,
    models: provider.models.map((model) => ({
      id: model.id,
      name: model.name,
      description: model.description,
      maxReferences: model.maxReferences,
      maxArea: model.maxArea ?? null,
    })),
  }
}

function parseRatio(text) {
  const match = /^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(String(text ?? '').trim())
  if (!match) return { width: 1, height: 1 }
  const width = Number(match[1])
  const height = Number(match[2])
  return width > 0 && height > 0 ? { width, height } : { width: 1, height: 1 }
}

function parseSize(text) {
  const match = /^(\d{2,5})\s*[xX×*]\s*(\d{2,5})$/.exec(String(text ?? '').trim())
  if (!match) return null
  return { width: Number(match[1]), height: Number(match[2]) }
}

function floor16(value) {
  return Math.max(16, Math.floor(value / 16) * 16)
}

/**
 * Convert the plugin's area bucket / aspect ratio request into an explicit
 * WxH size for providers that accept pixel sizes. Explicit `size` always wins.
 */
export function resolveImagePixelSize({ model, size, aspectRatio = '1:1', area = '2K' }) {
  const limits = model ?? {}
  let width
  let height
  if (size) {
    const parsed = parseSize(size)
    if (!parsed) throw new Error('图片尺寸格式无效：' + size)
    width = parsed.width
    height = parsed.height
  } else {
    const requestedArea = IMAGE_AREA_PIXELS[area] ?? IMAGE_AREA_PIXELS['2K']
    if (limits.maxArea && requestedArea > limits.maxArea) {
      throw new Error(`${limits.name ?? limits.id} 最高支持 ${formatMpx(limits.maxArea)}，请将分辨率档调低或换用支持该档位的模型。`)
    }
    if (limits.minArea && requestedArea < limits.minArea) {
      throw new Error(`${limits.name ?? limits.id} 不支持 ${area} 档，请选择更高的分辨率档。`)
    }
    const ratio = parseRatio(aspectRatio)
    width = floor16(Math.sqrt(requestedArea * ratio.width / ratio.height))
    const targetHeight = width * ratio.height / ratio.width
    height = Math.max(16, Math.round(targetHeight / 16) * 16)
    if (limits.maxArea && width * height > limits.maxArea) {
      // Rounding up the short side can push us just past the area cap. Use
      // floor rounding instead; this keeps the aspect ratio within a few px.
      height = floor16(targetHeight)
    }
    while (limits.maxArea && width * height > limits.maxArea && width > 16) {
      width = floor16(width - 16)
      height = floor16(width * ratio.height / ratio.width)
    }
  }
  if (limits.minSide && (width < limits.minSide || height < limits.minSide)) {
    throw new Error(`${limits.name ?? limits.id} 的宽高均需 ≥ ${limits.minSide}px，请调高尺寸。`)
  }
  if (limits.maxSide && (width > limits.maxSide || height > limits.maxSide)) {
    throw new Error(`${limits.name ?? limits.id} 的宽高均需 ≤ ${limits.maxSide}px，请调低尺寸。`)
  }
  if (limits.minArea && width * height < limits.minArea) {
    throw new Error(`${limits.name ?? limits.id} 的图片面积过小，请调高尺寸。`)
  }
  if (limits.maxArea && width * height > limits.maxArea) {
    throw new Error(`${limits.name ?? limits.id} 最高支持 ${formatMpx(limits.maxArea)} 像素，请调低尺寸。`)
  }
  return { width, height, size: `${width}x${height}` }
}

function formatMpx(area) {
  if (area >= 1000000) return `${(area / 1000000).toFixed(1)}MP`
  return `${area}px`
}
