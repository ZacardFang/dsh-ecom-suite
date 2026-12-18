// Workbench API (M5): the Host half of the e-commerce suite workbench.
// It exposes the same domain operations the agent tools use over one REST
// route so the Client page and the agent share a single implementation.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLATFORMS, PLATFORM_KEYS } from './platforms.js'
import { normalizeBrandGene, primaryColor } from './brand.js'
import { listSystemLayouts, extractLayoutTerm } from './materials.js'
import { detectPlatform, parseProductLink } from './linkparser.js'
import { categoryChoices } from './category.js'
import { validateAspectRatio, validatePixelSize } from './size.js'
import { validateGenerationConfig, validateOutput } from '../platform-kit/index.js'
import { MINIMAX_PRICING, PRICING_NOTE, estimateTaskCost } from './pricing.js'
import { packageTask } from './zip.js'

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WORKBENCH_DIR = path.join(PLUGIN_ROOT, 'workspace')
const ROUTE_PREFIX = '/api/ecom-suite'

export function createWorkbench(ctx, suite, store, options = {}) {
  const workspaceDir = options.workspaceDir ?? WORKBENCH_DIR

  function json(res, status, body) {
    const payload = JSON.stringify(body)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(payload),
      'Cache-Control': 'no-store',
    })
    res.end(payload)
  }

  async function readBody(req) {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    if (!chunks.length) return {}
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      throw new Error('Request body is not valid JSON.')
    }
  }

  async function state() {
    const [brands, libraries, materials, history] = await Promise.all([
      store.listBrands(),
      store.listLibraries(),
      store.listMaterials(),
      store.listHistory(),
    ])
    return {
      platforms: PLATFORM_KEYS.map((key) => {
        const platform = PLATFORMS[key]
        return {
          key,
          label: platform.label,
          labelZh: platform.labelZh,
          region: platform.region,
          defaultLanguage: platform.defaultLanguage,
          mainRatio: platform.mainRatio,
          allowedRatios: platform.allowedRatios,
          ratioSpecs: platform.ratioSpecs,
          aPlus: platform.aPlus,
          detailGroup: platform.detailGroup,
          types: platform.types,
          style: platform.style,
          mainImage: platform.mainImage,
          notes: platform.notes,
          manualChecks: platform.manualChecks,
          sources: platform.sources,
          catalogVersion: platform.catalogVersion,
          downloadNotice: platform.downloadNotice,
          categories: categoryChoices(key),
        }
      }),
      brands,
      libraries: libraries.map((library) => ({
        id: library.id,
        name: library.name,
        type: library.type,
        words: library.words ?? [],
        pairs: library.pairs ?? [],
      })),
      materials: [...listSystemLayouts().map((layout) => ({ ...layout, url: null })), ...materials],
      history: history.map((run) => ({
        taskId: run.taskId,
        platform: run.platform,
        type: run.type,
        language: run.language,
        model: run.model,
        imageCount: run.imageCount ?? 0,
        createdAt: run.createdAt,
        outputs: (run.outputs ?? []).map((output) => ({
          kind: output.kind,
          path: output.path,
          width: output.width ?? null,
          height: output.height ?? null,
        })),
      })),
      pricing: { models: MINIMAX_PRICING, note: PRICING_NOTE },
      settings: {
        imageModel: suite.settings.imageModel,
        imageFastModel: suite.settings.imageFastModel,
        visionModel: suite.settings.visionModel,
        planningProvider: suite.settings.planningProvider,
        planningModel: suite.settings.planningModel,
        concurrency: suite.settings.concurrency,
        brandColor: primaryColor({}),
      },
    }
  }

  async function generate(body) {
    const refs = await suite.resolveRefs(body.images ?? [], workspaceDir)
    const platformKey = body.platform ?? 'Other'
    const platform = PLATFORMS[platformKey] ?? PLATFORMS.Other
    const brand = normalizeBrandGene({
      ...(body.brand ?? {}),
      platform: body.brand?.platform ?? (platformKey === 'Other' ? body.platformName : platform.label),
    })
    const language = body.language || brand.language || platform.defaultLanguage

    let productInfo = body.productInfo ?? ''
    if (body.category) productInfo = (productInfo ? productInfo + '\n' : '') + '所属类目：' + body.category
    let compliance = null
    if (body.sensitiveLibraryId || body.replaceLibraryId) {
      const libraries = await store.listLibraries()
      const result = await suite.applyCompliance({
        text: productInfo,
        sensitiveLibrary: libraries.find((library) => library.id === body.sensitiveLibraryId),
        replaceLibrary: libraries.find((library) => library.id === body.replaceLibraryId),
      })
      productInfo = result.text
      compliance = result.report
    }

    const notes = []
    let points = null
    if (body.type === 'sellPoint' && Array.isArray(body.points) && body.points.length) {
      points = body.points.map((title) => ({ title: String(title), description: '', visual: '' }))
    }
    if (body.type === 'sellPoint' && !points) {
      points = await suite.planPoints({ productInfo })
    }
    if (body.type === 'detail' && !points && productInfo) {
      try {
        points = await suite.planPoints({ productInfo, maxPoints: 4 })
      } catch (error) {
        points = null
        notes.push('详情图标题提取失败，已降级为无标题底图：' + String(error?.message ?? error))
      }
    }

    let layout = null
    if (body.layoutMaterialId) layout = await suite.resolveLayout(body.layoutMaterialId)

    const customSize = body.size ? validatePixelSize(body.size) : null
    const validRatio = body.aspectRatio ? validateAspectRatio(body.aspectRatio) : null
    const platformCheck = validateGenerationConfig({
      platform: platformKey,
      type: body.type === 'combo' ? undefined : body.type,
      count: body.type === 'combo' ? undefined : body.count,
      types: body.type === 'combo' ? body.types : undefined,
      aspectRatio: validRatio ?? undefined,
      size: customSize ? `${customSize.width}x${customSize.height}` : undefined,
    })
    if (!platformCheck.ok) throw new Error(platformCheck.errors.join('；'))
    const platformWarnings = [...platformCheck.warnings]
    let items = []
    if (body.type === 'combo' && body.types && typeof body.types === 'object') {
      const counts = body.types
      const sizeFor = customSize ? { size: `${customSize.width}x${customSize.height}` } : null
      const mapDims = (built, kind) => built.map((item) => ({
        ...item,
        ...(sizeFor ?? { aspectRatio: validRatio ?? (kind === 'detail' ? '3:4' : platform.mainRatio), area: body.area }),
      }))
      const limit = (v, max = 12) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)))
      for (const kind of ['whiteBg', 'scene', 'closeUp', 'closeUpWhite']) {
        const count = limit(counts[kind])
        if (!count) continue
        const built = suite.buildItems({ type: kind, count, language, productInfo, brand, platform: platformKey, layoutBlock: layoutBlockOf(layout), noText: Boolean(body.noText) })
        items.push(...mapDims(built, kind))
      }
      const spCount = limit(counts.sellPoint)
      if (spCount > 0) {
        let spPoints = null
        if (Array.isArray(body.points) && body.points.length) {
          spPoints = body.points.slice(0, spCount).map((title) => ({ title: String(title), description: '', visual: '' }))
        } else {
          try {
            spPoints = await suite.planPoints({ productInfo, maxPoints: spCount })
          } catch (error) {
            spPoints = []
            notes.push('卖点图跳过：' + String(error?.message ?? error))
          }
        }
        if (spPoints.length) {
          const built = suite.buildItems({ type: 'sellPoint', points: spPoints, language, productInfo, brand, platform: platformKey, layoutBlock: layoutBlockOf(layout), noText: Boolean(body.noText) })
          items.push(...mapDims(built, 'sellPoint'))
        }
      }
      if (limit(counts.sizeChart, 1) > 0) {
        items.push(suite.buildSizeChartItem({ widthLabel: body.widthLabel, heightLabel: body.heightLabel, title: body.title, brandColor: body.brandColor, brand, platform: platformKey }))
      }
      const detailCount = limit(counts.detail)
      if (detailCount > 0) {
        let detailPoints = null
        if (productInfo) {
          try {
            detailPoints = await suite.planPoints({ productInfo, maxPoints: detailCount })
          } catch (error) {
            detailPoints = null
            notes.push('详情图标题提取失败，已降级为无标题底图：' + String(error?.message ?? error))
          }
        }
        const built = suite.buildItems({ type: 'detail', count: detailCount, points: detailPoints ?? [], productInfo, brand, platform: platformKey, layoutBlock: layoutBlockOf(layout), noText: Boolean(body.noText) })
        items.push(...mapDims(built, 'detail'))
      }
      const aPlusCount = limit(counts.aPlus, 8)
      if (aPlusCount > 0) {
        try {
          const modules = await suite.planAPlusModules({ productInfo, moduleCount: aPlusCount })
          items.push(...suite.buildAPlusItems({ modules, variants: variantsOf(body), brandColor: body.brandColor, brand, platform: platformKey }))
        } catch (error) {
          notes.push('A+ 图跳过：' + String(error?.message ?? error))
        }
      }
      if (items.length === 0) {
        throw new Error('未生成任何任务：请至少设置一种图片类型的张数' + (notes.length ? '（' + notes.join('；') + '）' : '。'))
      }
    } else if (body.type === 'sizeChart') {
      items = [
        suite.buildSizeChartItem({
          widthLabel: body.widthLabel,
          heightLabel: body.heightLabel,
          title: body.title,
          brandColor: body.brandColor,
          brand,
          platform: platformKey,
        }),
      ]
    } else if (body.type === 'aPlus') {
      const modules = await suite.planAPlusModules({
        productInfo,
        moduleCount: Math.min(8, Math.max(1, Number(body.moduleCount) || 4)),
      })
      items = suite.buildAPlusItems({
        modules,
        variants: variantsOf(body),
        brandColor: body.brandColor,
        brand,
        platform: platformKey,
      })
    } else {
      items = suite.buildItems({
        type: body.type,
        count: body.count,
        points,
        language,
        productInfo,
        brand,
        platform: platformKey,
        layoutBlock: layoutBlockOf(layout),
        noText: Boolean(body.noText),
      }).map((item) => ({
        ...item,
        ...(customSize
          ? { size: `${customSize.width}x${customSize.height}` }
          : {
              aspectRatio: validRatio ?? (body.type === 'detail' ? '3:4' : platform.mainRatio),
              area: body.area,
            }),
      }))
    }
    if (body.noText) {
      for (const item of items) {
        if (item.post) item.post = { ...item.post, disabled: true }
      }
    }
    const task = suite.startTask({
      type: body.type === 'combo' ? 'combo' : body.type,
      refs,
      items,
      cwd: workspaceDir,
      platform: platformKey,
      language,
      brand,
    })
    const estimate = estimateTaskCost({ model: task.model, refCount: refs.length, items })
    return {
      taskId: task.id,
      itemCount: items.length,
      platform: platformKey,
      language,
      points: points?.map((point) => point.title) ?? [],
      compliance,
      estimate,
      ...(notes.length || platformWarnings.length ? { notes: [...platformWarnings, ...notes] } : {}),
    }
  }

  async function buildOutputReport(task) {
    const platform = PLATFORMS[task.platform] ?? PLATFORMS.Other
    const checks = []
    for (const item of task.items ?? []) {
      for (const output of item.outputs ?? []) {
        let bytes = 0
        try {
          const stat = await fs.stat(path.join(workspaceDir, output.path))
          bytes = stat.size
        } catch {
          continue
        }
        const report = validateOutput({ platform: task.platform, type: item.kind, width: output.width, height: output.height, bytes })
        checks.push({ kind: item.kind, path: output.path, ok: report.ok, errors: report.errors, warnings: report.warnings })
      }
    }
    const errors = checks.flatMap((check) => check.errors.map((message) => `${check.path}: ${message}`))
    const warnings = checks.flatMap((check) => check.warnings.map((message) => `${check.path}: ${message}`))
    return {
      taskId: task.id,
      platform: task.platform,
      platformLabel: platform.labelZh ?? platform.label,
      catalogVersion: platform.catalogVersion,
      ok: errors.length === 0,
      errors,
      warnings,
      manualChecks: platform.manualChecks,
      downloadNotice: platform.downloadNotice,
      checks,
    }
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const route = url.pathname
    try {
      if (route === `${ROUTE_PREFIX}/state` && req.method === 'GET') {
        return json(res, 200, await state())
      }
      if (route === `${ROUTE_PREFIX}/upload` && req.method === 'POST') {
        const body = await readBody(req)
        const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(String(body.dataUrl ?? ''))
        if (!match) return json(res, 400, { error: '仅支持 jpg/jpeg/png/webp 图片上传。' })
        const ext = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase()
        const bytes = Buffer.from(match[2], 'base64')
        if (bytes.length > 10 * 1024 * 1024) return json(res, 400, { error: '单张图片需 ≤10MB。' })
        const safe = String(body.name ?? 'upload').replace(/[^\w.-]+/g, '-').replace(/\.(jpe?g|png|webp)$/i, '')
        const fileName = `${Date.now()}-${safe || 'image'}.${ext}`
        const dir = path.join(workspaceDir, 'inputs')
        await fs.mkdir(dir, { recursive: true })
        await fs.writeFile(path.join(dir, fileName), bytes)
        return json(res, 200, { path: `inputs/${fileName}` })
      }
      if (route === `${ROUTE_PREFIX}/history` && req.method === 'POST') {
        const body = await readBody(req)
        if (body.action === 'delete') {
          const taskId = String(body.taskId ?? '')
          if (!taskId) return json(res, 400, { error: '缺少任务编号。' })
          const current = await suite.taskStatus(taskId)
          if (current && current.status === 'running') {
            return json(res, 409, { error: '任务仍在进行中，请完成后再删除历史记录。' })
          }
          await store.deleteHistory(taskId)
          await suite.deleteTask(taskId)
          return json(res, 200, { ok: true, taskId })
        }
        return json(res, 400, { error: '未知操作。' })
      }
      if (route === `${ROUTE_PREFIX}/generate` && req.method === 'POST') {
        return json(res, 200, await generate(await readBody(req)))
      }
      if (route === `${ROUTE_PREFIX}/task` && req.method === 'GET') {
        const taskId = url.searchParams.get('id') ?? ''
        const task = await suite.taskStatus(taskId)
        return json(res, task ? 200 : 404, task ?? { error: 'Task not found.' })
      }
      if (route === `${ROUTE_PREFIX}/retry` && req.method === 'POST') {
        const body = await readBody(req)
        return json(res, 200, suite.retryItem(body.taskId, body.index))
      }
      if (route === `${ROUTE_PREFIX}/link` && req.method === 'POST') {
        const body = await readBody(req)
        if (body.detectOnly) {
          const platform = detectPlatform(body.url)
          return json(res, 200, { ok: Boolean(platform), platform: platform ?? 'unknown' })
        }
        const result = await parseProductLink({ url: body.url })
        return json(res, 200, result)
      }
      if (route === `${ROUTE_PREFIX}/category` && req.method === 'POST') {
        const body = await readBody(req)
        if (body.listOnly) {
          return json(res, 200, { ok: false, candidates: suite.categoryCandidates(body.platform) })
        }
        const refs = await suite.resolveRefs(body.images ?? [], workspaceDir)
        const result = await suite.recognize({
          platform: body.platform,
          images: body.images ?? [],
          productInfo: body.productInfo ?? '',
          cwd: workspaceDir,
        })
        return json(res, 200, { ...result, refs: undefined })
      }
      if (route === `${ROUTE_PREFIX}/compliance` && req.method === 'POST') {
        const body = await readBody(req)
        const libraries = await store.listLibraries()
        const result = await suite.applyCompliance({
          text: body.text ?? '',
          sensitiveLibrary: libraries.find((library) => library.id === body.sensitiveLibraryId),
          replaceLibrary: libraries.find((library) => library.id === body.replaceLibraryId),
        })
        return json(res, 200, { text: result.text, report: result.report })
      }
      if (route === `${ROUTE_PREFIX}/plan` && req.method === 'POST') {
        const body = await readBody(req)
        const points = await suite.planPoints({ productInfo: body.productInfo ?? '', maxPoints: body.maxPoints })
        return json(res, 200, { points })
      }
      if (route === `${ROUTE_PREFIX}/material` && req.method === 'POST') {
        const body = await readBody(req)
        if (body.action === 'delete') {
          if (!body.id) return json(res, 400, { error: '缺少素材 id。' })
          await store.deleteMaterial(body.id)
          return json(res, 200, { materials: [...listSystemLayouts().map((l) => ({ ...l, url: null })), ...(await store.listMaterials())] })
        }
        const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(String(body.dataUrl ?? ''))
        if (!match) return json(res, 400, { error: '请上传 jpg/png/webp 排版参考图。' })
        const ext = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase()
        const bytes = Buffer.from(match[2], 'base64')
        if (bytes.length > 10 * 1024 * 1024) return json(res, 400, { error: '单张图片需 ≤10MB。' })
        const dir = path.join(workspaceDir, 'inputs')
        await fs.mkdir(dir, { recursive: true })
        const fileName = `layout-${Date.now()}.${ext}`
        await fs.writeFile(path.join(dir, fileName), bytes)
        const dataUrl = `data:image/${ext};base64,${bytes.toString('base64')}`
        let analysis
        try {
          analysis = await extractLayoutTerm({
            credentials: ctx.get?.('credentials') ?? ctx.credentials,
            env: process.env,
            baseUrl: suite.settings.minimaxBaseUrl,
            model: suite.settings.visionModel,
            image: dataUrl,
          })
        } catch (error) {
          analysis = { ok: false, reason: String(error?.message ?? error) }
        }
        const record = {
          id: `mat-${Date.now().toString(36)}`,
          kind: body.kind === 'size' ? 'size' : 'point',
          source: 'USER',
          name: body.name || fileName,
          url: dataUrl,
          layoutTerm: analysis.ok ? analysis.layoutTerm : '',
          orientation: analysis.ok ? analysis.orientation : '',
          structure: analysis.ok ? analysis.structure : '',
          analysisStatus: analysis.ok ? 'READY' : 'FAILED',
          analysisNote: analysis.ok ? '' : analysis.reason,
          updatedAt: Date.now(),
        }
        await store.saveMaterial(record)
        return json(res, 200, { uploaded: true, analysisStatus: record.analysisStatus, note: record.analysisNote, materials: [...listSystemLayouts().map((l) => ({ ...l, url: null })), ...(await store.listMaterials())] })
      }
      if (route === `${ROUTE_PREFIX}/brand` && req.method === 'POST') {
        const body = await readBody(req)
        if (body.action === 'delete') {
          await store.deleteBrand(body.name)
          return json(res, 200, { brands: await store.listBrands() })
        }
        const record = {
          name: String(body.name ?? '').trim() || '未命名品牌',
          ...normalizeBrandGene(body),
          updatedAt: Date.now(),
        }
        await store.saveBrand(record)
        return json(res, 200, { brands: await store.listBrands() })
      }
      if (route === `${ROUTE_PREFIX}/words` && req.method === 'POST') {
        const body = await readBody(req)
        if (body.action === 'delete') {
          await store.deleteLibrary(body.id)
          return json(res, 200, { libraries: await store.listLibraries() })
        }
        await store.saveLibrary({
          id: body.id,
          name: body.name ?? body.id,
          type: body.type,
          words: body.words ?? [],
          pairs: body.pairs ?? [],
          updatedAt: Date.now(),
        })
        return json(res, 200, { libraries: await store.listLibraries() })
      }
      if (route === `${ROUTE_PREFIX}/validate` && req.method === 'GET') {
        const taskId = url.searchParams.get('taskId') ?? ''
        const task = await suite.taskStatus(taskId)
        if (!task) return json(res, 404, { error: '未找到该任务。' })
        return json(res, 200, await buildOutputReport(task))
      }
      if (route === `${ROUTE_PREFIX}/zip` && req.method === 'GET') {
        const taskId = url.searchParams.get('taskId') ?? url.searchParams.get('id') ?? ''
        const task = await suite.taskStatus(taskId)
        if (!task) return json(res, 404, { error: '未找到该任务，无法打包下载。' })
        let packaged
        try {
          packaged = await packageTask(task, workspaceDir)
        } catch (error) {
          return json(res, 400, { error: String(error?.message ?? error) })
        }
        let data
        try {
          data = await fs.readFile(path.join(workspaceDir, packaged.path))
        } catch {
          return json(res, 404, { error: '图片文件不存在（可能已被清理），无法打包。' })
        }
        const filename = `ecom-suite-${task.id}.zip`
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Length': data.length,
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        })
        return res.end(data)
      }
      if (route === `${ROUTE_PREFIX}/download` && req.method === 'POST') {
        const body = await readBody(req)
        const task = await suite.taskStatus(body.taskId)
        if (!task) return json(res, 404, { error: 'Run not found.' })
        const packaged = await packageTask(task, workspaceDir)
        const platform = PLATFORMS[task.platform] ?? PLATFORMS.Other
        return json(res, 200, { ...packaged, notice: platform.downloadNotice })
      }
      if (route.startsWith(`${ROUTE_PREFIX}/image/`)) {
        const relative = decodeURIComponent(route.slice(`${ROUTE_PREFIX}/image/`.length))
        const resolved = path.resolve(workspaceDir, relative)
        if (!resolved.startsWith(workspaceDir)) {
          return json(res, 403, { error: 'Forbidden path.' })
        }
        try {
          const data = await fs.readFile(resolved)
          const type = /\.png$/i.test(resolved) ? 'image/png' : 'image/jpeg'
          res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': 'no-store' })
          return res.end(data)
        } catch {
          return json(res, 404, { error: 'Image not found.' })
        }
      }
      return json(res, 404, { error: 'Unknown workbench route.' })
    } catch (error) {
      return json(res, 500, { error: String(error?.message ?? error) })
    }
  }

  return {
    workspaceDir,
    routePrefix: ROUTE_PREFIX,
    handle,
  }
}

function variantsOf(body) {
  const preset = body.aPlusPreset ?? 'pro'
  if (preset === 'custom') {
    const w = Number(body.aPlusWidth)
    const h = Number(body.aPlusHeight)
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 600 || h < 600 || w > 4096 || h > 4096) {
      throw new Error('custom aPlus requires aPlusWidth/aPlusHeight within 600-4096.')
    }
    if (Math.max(w, h) / Math.min(w, h) > 2.5) {
      throw new Error('custom aPlus aspect ratio must be within 2.5.')
    }
    return [{ label: 'custom', w, h }]
  }
  if (preset === 'standard') return [{ label: 'standard', w: 970, h: 600 }]
  if (preset === 'phone') return [{ label: 'phone', w: 600, h: 450 }]
  return [
    { label: 'pro', w: 1464, h: 600 },
    { label: 'phone', w: 600, h: 450 },
  ]
}

function layoutBlockOf(layout) {
  if (!layout?.layoutTerm) return ''
  return `\n\n排版要求（严格遵循）：\n- ${layout.layoutTerm}${layout.structure ? `\n- 元素结构：${layout.structure}` : ''}`
}
