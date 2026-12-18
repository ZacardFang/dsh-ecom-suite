// Capability-oriented model routing. The workbench lets the user bind one
// selectable model to each business capability; callers ask for routes by
// capability instead of reading individual model-name config fields.

export const DSH_DEFAULT_ROUTE = Object.freeze({ provider: 'deepseek-account', model: 'deepseek-flash' })

export const CAPABILITIES = [
  {
    id: 'text',
    label: '文本模型',
    description: '卖点提取、详情标题、A+ 分镜、敏感词合规改写',
    requirement: 'DSH 已配置的对话模型',
    backend: 'dsh',
  },
  {
    id: 'vision',
    label: '视觉理解',
    description: '类目识别、排版参考词提取',
    requirement: 'DSH 已配置且声明支持图片输入的模型',
    backend: 'dsh',
  },
  {
    id: 'image',
    label: '图像生成',
    description: '白底图、场景图、特写、卖点图、尺寸图底图、详情图底图、A+ 底图',
    requirement: '插件已支持的图像模型',
    backend: 'image',
  },
]

export const CAPABILITY_IDS = CAPABILITIES.map((item) => item.id)

export function normalizeRoute(value) {
  if (!value || typeof value !== 'object') return null
  const provider = typeof value.provider === 'string' ? value.provider.trim() : ''
  const model = typeof value.model === 'string' ? value.model.trim() : ''
  if (!provider || !model) return null
  return { provider, model }
}

export function sameRoute(a, b) {
  const left = normalizeRoute(a)
  const right = normalizeRoute(b)
  return Boolean(left && right && left.provider === right.provider && left.model === right.model)
}

export function isCompleteSelection(selection) {
  const value = selection && typeof selection === 'object' ? selection : {}
  return CAPABILITY_IDS.every((id) => normalizeRoute(value[id]))
}

export function normalizeSelection(selection) {
  const value = selection && typeof selection === 'object' ? selection : {}
  return Object.fromEntries(CAPABILITY_IDS.map((id) => [id, normalizeRoute(value[id])]))
}

function legacyTextRoutes(legacy = {}) {
  const primary = normalizeRoute({
    provider: legacy.planningProvider ?? DSH_DEFAULT_ROUTE.provider,
    model: legacy.planningModel ?? DSH_DEFAULT_ROUTE.model,
  }) ?? { ...DSH_DEFAULT_ROUTE }
  const routes = [primary]
  // The old fallback fields stay honoured only while the new text slot is not
  // configured. Once the user saves a capability model, the selection is the
  // single explicit route shown in the settings page.
  const fallback = normalizeRoute({
    provider: legacy.planningFallbackProvider,
    model: legacy.planningFallbackModel,
  })
  if (fallback && !sameRoute(primary, fallback)) routes.push(fallback)
  return routes
}

/**
 * Resolve ordered routes for each capability.
 * `models` is the new per-capability config block; `legacy` carries the old
 * flat fields so existing configurations keep working until the user saves
 * the new page. The vision legacy direct-MiniMax path is intentionally retired
 * because vision now runs through DSH's model service.
 */
export function resolveModelRoutes({ models, legacy } = {}) {
  const chosen = models && typeof models === 'object' ? models : {}
  const text = normalizeRoute(chosen.text)
  const vision = normalizeRoute(chosen.vision)
  const image = normalizeRoute(chosen.image)
  return {
    text: text ? [text] : legacyTextRoutes(legacy ?? {}),
    vision: vision ? [vision] : [{ ...DSH_DEFAULT_ROUTE }],
    image: image ? [image] : [{
      provider: 'minimax-image',
      model: typeof legacy?.imageModel === 'string' && legacy.imageModel.trim()
        ? legacy.imageModel.trim()
        : 'MiniMax-H3-Image',
    }],
  }
}

export function primaryModelSelection(routes) {
  return Object.fromEntries(CAPABILITY_IDS.map((id) => [id, normalizeRoute(routes?.[id]?.[0])]))
}
