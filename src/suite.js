import { promises as fs } from 'node:fs'
import path from 'node:path'
import { IMAGE_EDIT_TIMEOUT_MS, toDataUrl } from './minimax.js'
import { extractPoints, planAPlusStory } from './planner.js'
import { composite } from './compositor.js'
import { brandPromptSection, normalizeBrandGene, primaryColor } from './brand.js'
import { applyReplaceLibrary, matchWords, rewriteSensitive } from './words.js'
import { PLATFORMS, resolveTypeForPlatform } from './platforms.js'
import { candidatesFor, recognizeCategory } from './category.js'
import { listSystemLayouts, layoutPromptSection, extractLayoutTerm } from './materials.js'
import { buildStylePrompt } from '../platform-kit/index.js'
import { resolveCredential } from './credentials.js'
import { normalizeRoute, resolveModelRoutes } from './models.js'
import { findImageModel, findImageProvider } from './image-catalog.js'
import { generateImageWithRoute } from './image-adapters.js'

const MEDIA_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

const COMMON_FAITHFUL = [
  '商品主体与参考图完全一致：形状、比例、颜色、材质、图案、文字与标识都不得改变、增删或重绘。',
].join('\n')

/** A+ output sizes per LinkFox specs (aPlusStandardSize). */
export const APLUS_PRESETS = {
  standard: { w: 970, h: 600 },
  pro: { w: 1464, h: 600 },
  phone: { w: 600, h: 450 },
}

export const IMAGE_TYPES = {
  whiteBg: {
    label: '白底图',
    build: () => [
      '基于参考图生成一张跨境电商商品主图：',
      '1. ' + COMMON_FAITHFUL,
      '2. 纯白色背景（#FFFFFF），无任何道具、水印、文字或装饰；',
      '3. 商品居中占画面约 85%，专业电商棚拍质感，柔和均匀布光，仅保留自然的浅淡落地软阴影；',
      '4. 输出为干净、锐利、可直接上架的商品白底图。',
    ].join('\n'),
  },
  scene: {
    label: '场景图',
    build: ({ productInfo }) => [
      '基于参考图生成一张跨境电商商品使用场景图：',
      '1. ' + COMMON_FAITHFUL,
      '2. 把商品置于真实使用环境中（依据商品信息选择场景：如客厅、桌面、厨房、户外），光影自然、景深合理，商品为画面主体；',
      '3. 画面不得出现文字、水印或品牌 logo 以外的叠加元素；',
      '4. 商业摄影质感，适合电商详情页。',
      productInfo ? `商品信息供参考：${productInfo}` : '',
    ].filter(Boolean).join('\n'),
  },
  closeUp: {
    label: '特写图',
    build: ({ productInfo }) => [
      '基于参考图生成一张跨境电商商品细节特写图：',
      '1. ' + COMMON_FAITHFUL,
      '2. 选择商品最具质感或最能体现卖点的局部（材质纹理、按键、接口、缝线等）做微距特写构图；',
      '3. 背景虚化或简洁环境，突出细节质感；不得改变商品本体的任何细节；',
      '4. 商业摄影微距质感。',
      productInfo ? `商品信息供参考：${productInfo}` : '',
    ].filter(Boolean).join('\n'),
  },
  closeUpWhite: {
    label: '白底特写图',
    build: () => [
      '基于参考图生成一张跨境电商商品细节特写图：',
      '1. ' + COMMON_FAITHFUL,
      '2. 选择商品最具质感或最能体现卖点的局部做微距特写构图；',
      '3. 纯白色背景（#FFFFFF），无道具、无文字、无水印；',
      '4. 商业摄影微距质感，适合主图组细节位。',
    ].join('\n'),
  },
  sellPoint: {
    label: '卖点图',
    build: ({ point, language }) => [
      `基于参考图生成一张跨境电商商品卖点图，突出这个核心卖点：`,
      `卖点标题：${point.title}${point.description ? `（${point.description}）` : ''}`,
      `1. ${COMMON_FAITHFUL}`,
      `2. 画面围绕该卖点设计构图：${point.visual || '真实使用场景或质感特写，能直观传达该卖点'}`,
      `3. 图内以「${language}」渲染卖点标题文字「${point.title}」，字体现代无衬线、清晰醒目，位置与配色须与画面和谐；画面中除该标题外不得出现其他文字或水印；`,
      `4. 使用品牌主色作为文字或点缀色；商业摄影质感，适合电商主图组。`,
    ].join('\n'),
  },
  sizeChart: {
    label: '商品尺寸图',
    build: () => [
      '基于参考图生成一张跨境电商商品尺寸图用底图：',
      '1. ' + COMMON_FAITHFUL,
      '2. 纯白色背景（#FFFFFF），商品完整居中、呈标准展示角度（正面或 3/4 视角），四周留出约 12% 边距供标注线使用；',
      '3. 无道具、无文字、无水印；棚拍质感。',
    ].join('\n'),
  },
  aPlus: {
    label: 'A+ 模块',
    build: ({ module }) => [
      '基于参考图生成一张电商 A+ 页面模块配图：',
      `模块主题：${module.headline}${module.body ? `（${module.body}）` : ''}`,
      `1. ${COMMON_FAITHFUL}`,
      `2. 画面围绕主题设计：${module.visual || '商品使用场景或质感展示'}`,
      '3. 构图规则：画面上部约 22% 与下部约 18% 保持相对干净（浅色、低细节），供后续叠加标题与说明文字；',
      '4. 商业摄影质感，适合 A+ 图文模块。',
    ].join('\n'),
  },
  detail: {
    label: '详情图',
    build: ({ productInfo }) => [
      '基于参考图生成一张跨境电商商品详情页配图：',
      '1. ' + COMMON_FAITHFUL,
      '2. 画面围绕商品的核心使用场景与卖点设计：' + (productInfo ? productInfo.slice(0, 400) : '真实使用场景，构图完整、主体突出'),
      '3. 画面上部约 20% 与下部约 18% 保持相对干净（浅色、低细节），供后续叠加标题与说明文字；',
      '4. 商业摄影质感，适合电商详情页长图模块。',
    ].join('\n'),
  },
}

export function createSuite(ctx, config = {}, store = null) {
  function readConfig(name) {
    const value = config?.[name]
    if (value && typeof value === 'object' && typeof value.get === 'function') return value.get()
    return value
  }

  function legacyModelConfig() {
    return {
      planningProvider: readConfig('planningProvider'),
      planningModel: readConfig('planningModel'),
      planningFallbackProvider: readConfig('planningFallbackProvider'),
      planningFallbackModel: readConfig('planningFallbackModel'),
      imageModel: readConfig('imageModel'),
    }
  }

  function readModelRoutes() {
    return resolveModelRoutes({ models: readConfig('models'), legacy: legacyModelConfig() })
  }

  function currentModelSelection() {
    const routes = readModelRoutes()
    return {
      text: { ...routes.text[0] },
      vision: { ...routes.vision[0] },
      image: { ...routes.image[0] },
    }
  }

  function snapshotModelSelection(value) {
    const current = currentModelSelection()
    return {
      text: normalizeRoute(value?.text) ?? current.text,
      vision: normalizeRoute(value?.vision) ?? current.vision,
      image: normalizeRoute(value?.image) ?? current.image,
    }
  }

  // Getters keep a single source of truth for both old flat config fields and
  // the new capability selection. Volatile config fields update in place, so
  // reading them at operation start picks up a saved model page immediately.
  const settings = {
    get minimaxBaseUrl() { return readConfig('minimaxBaseUrl') ?? 'https://api.minimax.cn' },
    get imageModel() { return readModelRoutes().image[0].model },
    get imageProvider() { return readModelRoutes().image[0].provider },
    get visionModel() { return readModelRoutes().vision[0].model },
    get visionProvider() { return readModelRoutes().vision[0].provider },
    get planningProvider() { return readModelRoutes().text[0].provider },
    get planningModel() { return readModelRoutes().text[0].model },
    get models() { return currentModelSelection() },
    get concurrency() { return Math.min(8, Math.max(1, Number(readConfig('concurrency')) || 3)) },
  }

  const tasks = new Map()
  let nextTaskId = 1
  const persistedIds = new Set()
  const controllers = new Map()
  if (store?.listTasks) {
    void Promise.resolve(store.listTasks())
      .then((list) => {
        for (const saved of list ?? []) {
          persistedIds.add(saved.id)
          const match = /^suite-(\d+)$/.exec(saved.id ?? '')
          if (match) nextTaskId = Math.max(nextTaskId, Number(match[1]) + 1)
        }
      })
      .catch(() => {})
  }

  function snapshotOf(task) {
    return {
      id: task.id,
      type: task.type,
      model: task.model,
      models: task.models,
      platform: task.platform,
      language: task.language,
      createdAt: task.createdAt,
      finishedAt: task.finishedAt,
      status: task.status,
      usage: task.usage,
      items: task.items.map((item) => ({
        index: item.index,
        kind: item.kind,
        title: item.title,
        status: item.status,
        error: item.error,
        outputs: (item.outputs ?? []).map((output) => ({ path: output.path, width: output.width, height: output.height })),
      })),
    }
  }

  function persist(task) {
    if (!store?.saveTask) return
    try {
      void Promise.resolve(store.saveTask(snapshotOf(task))).catch(() => {})
    } catch {
      // Task persistence must never break generation.
    }
  }

  async function readImageSource(source, baseDir) {
    if (/^https?:\/\//i.test(source)) return source
    const resolved = path.resolve(baseDir ?? process.cwd(), source)
    const bytes = await fs.readFile(resolved)
    const mediaType = MEDIA_BY_EXT[path.extname(resolved).toLowerCase()]
    if (!mediaType) throw new Error(`Unsupported image extension: ${resolved} (use jpg/jpeg/png/webp)`)
    return toDataUrl(bytes, mediaType)
  }

  async function resolveRefs(images, cwd) {
    if (!Array.isArray(images) || images.length < 1) throw new Error('images requires at least one product photo.')
    if (images.length > 16) throw new Error('images accepts 1 to 16 reference photos.')
    return Promise.all(images.map((image) => readImageSource(image, cwd)))
  }

  function planningAttempts() {
    return readModelRoutes().text
  }

  async function planPoints({ productInfo, maxPoints, signal }) {
    const llm = ctx.get?.('llm') ?? ctx.llm
    return extractPoints({ llm, attempts: planningAttempts(), productInfo, maxPoints, signal })
  }

  async function planAPlusModules({ productInfo, moduleCount, signal }) {
    const llm = ctx.get?.('llm') ?? ctx.llm
    return planAPlusStory({ llm, attempts: planningAttempts(), productInfo, moduleCount, signal })
  }

  /** Resolve a layout material by id: system layouts first, then personal ones. */
  async function resolveLayout(id) {
    const system = listSystemLayouts().find((layout) => layout.id === id)
    if (system) return system
    if (!store) return null
    const personal = await store.listMaterials()
    return personal.find((material) => material.id === id) ?? null
  }

  /** Vision-based level-1 category recognition for one platform. */
  async function recognize({ platform, images, productInfo, signal, cwd }) {
    const platformKey = PLATFORMS[platform] ? platform : 'Other'
    const refs = images?.length ? await resolveRefs(images, cwd) : []
    return recognizeCategory({
      llm: ctx.get?.('llm') ?? ctx.llm,
      attachments: ctx.get?.('attachments') ?? ctx.attachments,
      routes: readModelRoutes().vision,
      platform: platformKey,
      images: refs,
      productInfo,
      signal,
    })
  }

  /** Extract a layout term through the configured DSH vision route. */
  async function analyzeLayout({ image, signal } = {}) {
    return extractLayoutTerm({
      llm: ctx.get?.('llm') ?? ctx.llm,
      attachments: ctx.get?.('attachments') ?? ctx.attachments,
      routes: readModelRoutes().vision,
      image,
      signal,
    })
  }

  function buildItems({ type, count, points, language, productInfo, brand, platform, layoutBlock, noText }) {
    const template = IMAGE_TYPES[type]
    if (!template) throw new Error(`Unknown image type: ${type} (known: ${Object.keys(IMAGE_TYPES).join(', ')})`)
    const brandBlock = brandPromptSection(brand)
    const profile = PLATFORMS[platform] ?? PLATFORMS.Other
    const styleBlock = platform ? buildStylePrompt(platform, type) : ''
    const platformBlock = platform
      ? (styleBlock || `\n\n目标平台：${platform}。`) + `\n\n平台规范：${profile.label} 默认画布比例 ${profile.mainRatio}，请严格遵守该平台官方图片规范。`
      : ''
    const extra = (layoutBlock ?? '') + (noText ? '\n\n无字模式：画面中不得出现任何文字、字母或数字。' : '')
    if (type === 'sellPoint') {
      if (!Array.isArray(points) || points.length === 0) {
        throw new Error('sellPoint generation requires points; run the plan step first.')
      }
      return points.map((point) => ({
        kind: type,
        title: point.title,
        prompt: template.build({ point, language: language ?? 'English' }) + brandBlock + platformBlock + extra,
      }))
    }
    const n = Math.min(12, Math.max(1, Number(count) || 1))
    return Array.from({ length: n }, (_, index) => {
      const item = {
        kind: type,
        prompt: template.build({ productInfo }) + brandBlock + platformBlock + extra,
      }
      if (type === 'detail') {
        // Detail modules carry a headline band, composed deterministically so
        // the text is exact in every target language.
        const headline = points?.[index]?.title ?? ''
        item.title = headline || null
        // Only compose an overlay when there is a headline; otherwise keep the
        // single clean base image (no duplicate blank overlay copy).
        if (headline) {
          item.post = {
            kind: 'overlay',
            width: 1200,
            height: 900,
            texts: [{ text: headline, xPct: 50, yPct: 11, size: 48, weight: 'bold', align: 'center', color: primaryColor(brand) }],
            bands: [{ xPct: 0, yPct: 11 - (48 * 1.7 / 900) * 50, wPct: 100, hPct: (48 * 1.7 / 900) * 100, fill: '#FFFFFF', opacity: 0.72 }],
          }
        }
      }
      return item
    })
  }

  /** sizeChart item: one clean product view + deterministic annotation overlay. */
  function buildSizeChartItem({ widthLabel, heightLabel, title, brandColor, brand, platform }) {
    const color = brandColor ?? primaryColor(brand)
    const lines = []
    if (widthLabel) lines.push({ x1Pct: 34, y1Pct: 88, x2Pct: 66, y2Pct: 88, label: widthLabel, color })
    if (heightLabel) lines.push({ x1Pct: 26, y1Pct: 16, x2Pct: 26, y2Pct: 82, label: heightLabel, color, dashed: true })
    return {
      kind: 'sizeChart',
      title: title ?? '尺寸图',
      prompt: IMAGE_TYPES.sizeChart.build() + brandPromptSection(brand) + (platform ? buildStylePrompt(platform, 'sizeChart') : ''),
      post: {
        kind: 'overlay',
        width: 1200,
        height: 900,
        texts: title ? [{ text: title, xPct: 50, yPct: 8, size: 44, weight: 'bold', align: 'center', color }] : [],
        lines,
      },
    }
  }

  /** aPlus items: one module per item; each output is composited to exact A+ sizes. */
  function buildAPlusItems({ modules, variants, brandColor, brand, platform }) {
    const color = brandColor ?? primaryColor(brand)
    return modules.map((module) => ({
      kind: 'aPlus',
      title: module.headline,
      prompt: IMAGE_TYPES.aPlus.build({ module }) + brandPromptSection(brand) + (platform ? buildStylePrompt(platform, 'aPlus') : ''),
      post: {
        kind: 'aPlusModule',
        headline: module.headline,
        body: module.body,
        brandColor: color,
        variants,
      },
    }))
  }

  /**
   * Compliance pass over product info and points: sensitive library first
   * (LLM rewrite), then the replace library (deterministic). Replacement runs
   * regardless of whether a sensitive rewrite succeeded.
   */
  async function applyCompliance({ text, sensitiveLibrary, replaceLibrary, signal }) {
    let out = String(text ?? '')
    const report = { sensitiveMatched: [], rewritten: false, replaced: [], rewriteError: null }
    if (!out.trim()) return { text: out, report }
    if (sensitiveLibrary) {
      const matched = matchWords(out, sensitiveLibrary)
      report.sensitiveMatched = matched
      if (matched.length) {
        const llm = ctx.get?.('llm') ?? ctx.llm
        try {
          const rewritten = await rewriteSensitive({
            llm,
            attempts: planningAttempts(),
            text: out,
            matched,
            signal,
          })
          out = rewritten.text
          report.rewritten = rewritten.rewritten
        } catch (error) {
          // A failed rewrite must not block the replace library: replacement
          // runs regardless of the sensitive step (competitor parity).
          report.rewriteError = String(error?.message ?? error)
        }
      }
    }
    if (replaceLibrary) {
      const applied = applyReplaceLibrary(out, replaceLibrary)
      out = applied.text
      report.replaced = applied.replaced
    }
    return { text: out, report }
  }

  function startTask({ type, refs, items, cwd, platform, language, brand, models }) {
    let id
    do {
      id = `suite-${String(nextTaskId++).padStart(4, '0')}`
    } while (tasks.has(id) || persistedIds.has(id))
    const controller = new AbortController()
    controllers.set(id, controller)
    // Freeze the effective choice for the whole task, including retries. A
    // settings change applies to the next task, not to running work.
    const snapshot = snapshotModelSelection(models)
    const task = {
      id,
      type,
      model: snapshot.image.model,
      models: snapshot,
      platform: platform ?? 'Other',
      language: language ?? null,
      brand: brand ?? null,
      createdAt: Date.now(),
      finishedAt: null,
      status: 'running',
      usage: null,
      requestId: null,
      items: items.map((item, index) => ({
        index: index + 1,
        kind: item.kind,
        title: item.title ?? null,
        status: 'queued',
        outputs: [],
        error: null,
      })),
    }
    task._run = { refs, items, cwd, imageRoute: { ...snapshot.image }, models: { ...snapshot } }
    tasks.set(id, task)
    persist(task)
    void runTask(task, { refs, items, cwd, imageRoute: snapshot.image, signal: controller.signal })
    return task
  }

  async function applyPost(item, record, ctxData) {
    if (!item.post || item.post.disabled) return
    const saveImage = (ctxData.ctx.get?.('attachments') ?? ctxData.ctx.attachments)?.saveImage
    if (item.post.kind === 'overlay') {
      const source = path.join(ctxData.cwd, record.outputs[0].path)
      const width = item.post.width
      const height = item.post.height
      const out = path.join(ctxData.cwd, 'ecom-suite', ctxData.task.id, `${String(record.index).padStart(2, '0')}-${item.kind}-annotated.jpg`)
      await composite({
        source,
        out,
        width,
        height,
        texts: item.post.texts,
        lines: item.post.lines,
        bands: item.post.bands,
      })
      const bytes = new Uint8Array(await fs.readFile(out))
      record.outputs.push({
        path: path.relative(ctxData.cwd, out),
        width,
        height,
        attachment: await saveAttachment(saveImage, bytes, 'image/jpeg', `${ctxData.task.id}-${record.index}-annotated`),
      })
    }
    if (item.post.kind === 'aPlusModule') {
      const source = path.join(ctxData.cwd, record.outputs[0].path)
      for (const variant of item.post.variants) {
        const out = path.join(ctxData.cwd, 'ecom-suite', ctxData.task.id, `${String(record.index).padStart(2, '0')}-${item.kind}-${variant.label}.jpg`)
        const headlineSize = Math.max(24, Math.round(variant.w / 22))
        const bodySize = Math.max(16, Math.round(variant.w / 46))
        const bandH = headlineSize * 1.7
        const bodyBandH = bodySize * 2.6
        const headlineBandY = 11 - (bandH / variant.h) * 50
        const bodyBandY = 92 - (bodyBandH / variant.h) * 50
        await composite({
          source,
          out,
          width: variant.w,
          height: variant.h,
          fit: 'cover',
          background: '#FFFFFF',
          bands: [
            { xPct: 0, yPct: headlineBandY, wPct: 100, hPct: (bandH / variant.h) * 100, fill: '#FFFFFF', opacity: 0.72 },
            ...(item.post.body ? [{ xPct: 0, yPct: bodyBandY, wPct: 100, hPct: (bodyBandH / variant.h) * 100, fill: '#FFFFFF', opacity: 0.72 }] : []),
          ],
          texts: [
            { text: item.post.headline, xPct: 50, yPct: 11, size: headlineSize, weight: 'bold', align: 'center', color: item.post.brandColor },
            ...(item.post.body ? [{ text: item.post.body, xPct: 50, yPct: 92, size: bodySize, align: 'center', color: item.post.brandColor }] : []),
          ],
        })
        const bytes = new Uint8Array(await fs.readFile(out))
        record.outputs.push({
          path: path.relative(ctxData.cwd, out),
          width: variant.w,
          height: variant.h,
          attachment: await saveAttachment(saveImage, bytes, 'image/jpeg', `${ctxData.task.id}-${record.index}-${variant.label}`),
        })
      }
    }
  }

  async function saveAttachment(saveImage, bytes, mediaType, name) {
    if (!saveImage) return null
    try {
      return await saveImage({ data: bytes, mediaType, name })
    } catch {
      return null
    }
  }

  async function runTask(task, { refs, items, cwd, imageRoute, signal }) {
    const provider = findImageProvider(imageRoute.provider)
    const modelInfo = findImageModel(imageRoute.provider, imageRoute.model)
    if (!provider || !modelInfo) {
      failAll(task, `不支持的图像模型：${imageRoute.provider} / ${imageRoute.model}。请在「模型设置」中重新选择。`)
      return
    }
    const credential = await resolveCredential(
      { credentials: ctx.get?.('credentials') ?? ctx.credentials, env: process.env },
      provider.credentialKey,
    )
    const apiKey = credential.value
    if (!apiKey) {
      failAll(task, `${provider.label} 的 API Key 未配置：请设置 ${provider.credentialKey}（DSH 凭据或环境变量）后再生成。`)
      return
    }
    if (refs.length > modelInfo.maxReferences) {
      failAll(task, `${modelInfo.name} 最多支持 ${modelInfo.maxReferences} 张参考图，当前为 ${refs.length} 张。`)
      return
    }
    const outDir = path.join(cwd, 'ecom-suite', task.id)
    await fs.mkdir(outDir, { recursive: true })
    let usageTotal = null
    let nextIndex = 0
    const workerCount = Math.min(settings.concurrency, items.length)
    const workers = Array.from({ length: workerCount }, () => (async () => {
      for (;;) {
        const index = nextIndex++
        if (index >= items.length) return
        const item = items[index]
        const record = task.items[index]
        if (signal.aborted) {
          record.status = 'failed'
          record.error = 'task cancelled'
          continue
        }
        record.status = 'running'
        try {
          const result = await generateImageWithRoute({
            providerId: imageRoute.provider,
            modelId: imageRoute.model,
            apiKey,
            prompt: item.prompt,
            images: refs,
            ...(item.size
              ? { size: item.size }
              : {
                  aspectRatio: item.aspectRatio ?? (item.post?.kind === 'aPlusModule' ? '16:9' : '1:1'),
                  area: item.area ?? '2K',
                }),
            minimaxBaseUrl: settings.minimaxBaseUrl,
            signal,
          })
          if (result.usage) usageTotal = result.usage
          const first = result.results.find((entry) => entry.ok && entry.url)
          if (!first) {
            throw new Error(result.results[0]?.error ?? 'provider returned no image')
          }
          const response = await fetch(first.url, { signal })
          if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`)
          const bytes = new Uint8Array(await response.arrayBuffer())
          const headerType = String(response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
          let mediaType = result.outputFormat === 'png'
            ? 'image/png'
            : ['jpeg', 'jpg'].includes(result.outputFormat)
              ? 'image/jpeg'
              : result.outputFormat === 'webp'
                ? 'image/webp'
                : headerType.startsWith('image/') ? headerType : null
          if (!mediaType) mediaType = /\.png(?:[?#]|$)/i.test(first.url) ? 'image/png' : 'image/jpeg'
          const ext = mediaType === 'image/png' ? 'png' : mediaType === 'image/webp' ? 'webp' : 'jpg'
          const file = path.join(outDir, `${String(index + 1).padStart(2, '0')}-${item.kind}.${ext}`)
          await fs.writeFile(file, bytes)
          const dims = parseSizeLenient(first.size)
          const saveImage = (ctx.get?.('attachments') ?? ctx.attachments)?.saveImage
          record.outputs.push({
            path: path.relative(cwd, file),
            width: dims?.w ?? null,
            height: dims?.h ?? null,
            attachment: await saveAttachment(saveImage, bytes, mediaType, `${task.id}-${index + 1}`),
          })
          if (item.post) {
            await applyPost(item, record, { ctx, cwd, task })
          }
          record.status = 'done'
          persist(task)
        } catch (error) {
          record.status = 'failed'
          record.error = String(error?.message ?? error)
          persist(task)
        }
      }
    })())
    await Promise.all(workers)
    task.finishedAt = Date.now()
    task.usage = usageTotal
    const done = task.items.filter((item) => item.status === 'done').length
    const failed = task.items.filter((item) => item.status === 'failed').length
    task.status = failed === 0 ? 'completed' : done > 0 ? 'partial' : 'failed'
    controllers.delete(task.id)
    persist(task)
    if (store && done > 0) {
      try {
        await store.addHistory({
          taskId: task.id,
          platform: task.platform,
          type: task.type,
          language: task.language,
          model: task.model,
          models: task.models,
          createdAt: task.createdAt,
          finishedAt: task.finishedAt,
          imageCount: task.items.reduce((total, item) => total + item.outputs.length, 0),
          outputs: task.items.flatMap((item) =>
            item.outputs.map((output) => ({ kind: item.kind, path: output.path, width: output.width, height: output.height })),
          ),
        })
      } catch {
        // History persistence must never break a finished run.
      }
    }
  }

  function failAll(task, message) {
    for (const item of task.items) {
      if (item.status !== 'done') {
        item.status = 'failed'
        item.error = message
      }
    }
    task.status = 'failed'
    task.finishedAt = Date.now()
    controllers.delete(task.id)
    persist(task)
  }

  async function taskStatus(id) {
    const key = String(id)
    const task = tasks.get(key)
    if (!task) {
      if (!store?.findTask) return null
      try {
        return await store.findTask(key)
      } catch {
        return null
      }
    }
    return {
      id: task.id,
      type: task.type,
      model: task.model,
      models: task.models,
      platform: task.platform,
      language: task.language,
      status: task.status,
      createdAt: task.createdAt,
      finishedAt: task.finishedAt,
      usage: task.usage,
      items: task.items.map((item) => ({
        index: item.index,
        kind: item.kind,
        title: item.title,
        status: item.status,
        error: item.error,
        outputs: item.outputs.map((output) => ({
          path: output.path,
          width: output.width,
          height: output.height,
          hasAttachment: Boolean(output.attachment),
          attachment: output.attachment,
        })),
      })),
    }
  }

  /**
   * Retry one failed image of a task as a fresh single-image task. Only
   * possible while the task is still in memory (its reference photos and
   * item specs are not persisted).
   */
  function retryItem(taskId, index) {
    const task = tasks.get(String(taskId))
    if (!task || !task._run) {
      throw new Error('任务不在内存中（可能已重启或清理），无法单图重试；请重新提交生成。')
    }
    if (task.status === 'running') throw new Error('任务仍在运行中，请等待结束后再重试失败图。')
    const record = task.items.find((item) => item.index === Number(index))
    if (!record) throw new Error('找不到要重试的图片序号：' + index)
    if (record.status !== 'failed') throw new Error('只有失败的图片可以重试（#' + index + ' 状态为 ' + record.status + '）。')
    const spec = task._run.items[record.index - 1]
    if (!spec) throw new Error('缺少该图片的生成规格，无法重试。')
    const single = startTask({
      type: task.type,
      refs: task._run.refs,
      items: [spec],
      cwd: task._run.cwd,
      models: task.models,
      platform: task.platform,
      language: task.language,
      brand: task.brand,
    })
    return { retryTaskId: single.id, originalTaskId: task.id, index: record.index, status: 'started' }
  }

  /** Remove a task from memory and its persisted snapshot (used when deleting history). */
  async function deleteTask(id) {
    const key = String(id)
    tasks.delete(key)
    if (store?.deleteTask) await store.deleteTask(key)
  }

  function dispose() {
    for (const controller of controllers.values()) controller.abort()
    controllers.clear()
    tasks.clear()
  }

  return {
    ctx,
    store,
    settings,
    modelSelection: currentModelSelection,
    modelRoutes: readModelRoutes,
    planPoints,
    planAPlusModules,
    applyCompliance,
    recognize,
    analyzeLayout,
    resolveLayout,
    categoryCandidates: candidatesFor,
    platforms: PLATFORMS,
    resolveTypeForPlatform,
    buildItems,
    buildSizeChartItem,
    buildAPlusItems,
    resolveRefs,
    startTask,
    retryItem,
    deleteTask,
    taskStatus,
    dispose,
    editTimeoutMs: IMAGE_EDIT_TIMEOUT_MS,
  }
}

function parseSizeLenient(sizeText) {
  const match = /^(\d+)x(\d+)$/.exec(String(sizeText ?? '').trim())
  return match ? { w: Number(match[1]), h: Number(match[2]) } : null
}
