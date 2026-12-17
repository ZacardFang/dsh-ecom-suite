// M4 tools: layout materials, product-link parsing, history, and download
// packaging. Each operation is a Host service method so the workbench UI and
// the agent tools share one implementation.
import { MATERIAL_KINDS, SYSTEM_LAYOUTS, extractLayoutTerm, listSystemLayouts } from './materials.js'
import { detectPlatform, parseProductLink } from './linkparser.js'
import { packageTask } from './zip.js'

export function createMaterialTool(suite, store) {
  return {
    name: 'ecom_suite_material',
    host: 'independent',
    description: [
      'Manage suite layout materials: upload a layout reference image, let the plugin extract a reusable layout term, then reuse it in later generations.',
      'action=list reads the library (system, personal and team layouts); action=upload registers an image; action=delete removes one.',
      'Layout kinds are separate pools: "point" (selling-point and A+ layouts) and "size" (size-chart layouts).',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'upload', 'delete'], description: 'Operation to run.' },
        kind: {
          type: 'string',
          enum: ['point', 'size'],
          description: 'Layout pool: selling-point/A+ layouts or size-chart layouts.',
        },
        image: {
          type: 'string',
          description: 'upload only: local image path (workspace-relative or absolute) of the layout reference.',
        },
        name: { type: 'string', description: 'upload only: material name.' },
        id: { type: 'string', description: 'delete only: material id.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          materials: { type: 'array', items: { type: 'object' } },
          uploaded: { type: 'boolean' },
          removed: { type: 'boolean' },
        },
        required: ['materials'],
      },
      render(_args, value) {
        const lines = value.materials.map(
          (material) =>
            `${material.id} (${material.source}/${material.kind}): ${material.name}` +
            (material.layoutTerm ? ` — ${material.layoutTerm}` : ''),
        )
        return [{ type: 'text', text: lines.length ? lines.join('\n') : 'no layout materials' }]
      },
    },
    async execute(args, exec) {
      if (args.action === 'list') {
        const system = listSystemLayouts(args.kind).map((layout) => ({ ...layout, url: null }))
        const personal = await store.listMaterials()
        const filtered = args.kind ? personal.filter((item) => item.kind === args.kind) : personal
        return { materials: [...system, ...filtered] }
      }
      if (args.action === 'upload') {
        if (!args.image) throw new Error('image is required to upload a layout material.')
        if (!args.kind) throw new Error('kind is required (point or size).')
        const cwd = await resolveWorkspace(suite, exec)
        const imagePath = pathResolve(cwd, args.image)
        const bytes = await readFile(imagePath)
        const mediaType = /\.png$/i.test(imagePath) ? 'image/png' : 'image/jpeg'
        const dataUrl = `data:${mediaType};base64,${bytes.toString('base64')}`
        const analysis = await extractLayoutTerm({
          credentials: suite.ctx.get?.('credentials') ?? suite.ctx.credentials,
          env: process.env,
          baseUrl: suite.settings.minimaxBaseUrl,
          model: suite.settings.visionModel,
          image: dataUrl,
          signal: exec.signal,
        })
        const record = {
          id: `mat-${Date.now().toString(36)}`,
          kind: args.kind,
          source: 'USER',
          name: args.name ?? pathBasename(imagePath),
          url: dataUrl,
          layoutTerm: analysis.ok ? analysis.layoutTerm : '',
          orientation: analysis.ok ? analysis.orientation : '',
          structure: analysis.ok ? analysis.structure : '',
          analysisStatus: analysis.ok ? 'READY' : 'FAILED',
          analysisNote: analysis.ok ? '' : analysis.reason,
          updatedAt: Date.now(),
        }
        await store.saveMaterial(record)
        return { materials: await store.listMaterials(), uploaded: true }
      }
      if (!args.id) throw new Error('id is required to delete a layout material.')
      await store.deleteMaterial(args.id)
      return { materials: await store.listMaterials(), removed: true }
    },
  }
}

export function createLinkTool(suite) {
  return {
    name: 'ecom_suite_link',
    host: 'independent',
    description: [
      'Parse a marketplace product link (Amazon, TikTok Shop, Shopee, Etsy) and return the product title, image URLs, and bullet text.',
      'Use the returned images as generation references instead of downloading them by hand.',
      'Parsing is best-effort: when a marketplace blocks the request, fall back to uploading photos manually.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Product URL to parse.' },
        detectOnly: {
          type: 'boolean',
          description: 'Return only the detected platform without fetching the page.',
        },
      },
      required: ['url'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          platform: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          images: { type: 'array', items: { type: 'string' } },
          bullets: { type: 'array', items: { type: 'string' } },
          reason: { type: 'string' },
        },
        required: ['ok', 'platform'],
      },
      render(_args, value) {
        if (!value.ok) return [{ type: 'text', text: `parse failed (${value.platform ?? 'unknown platform'}): ${value.reason}` }]
        const images = value.images ?? []
        const bullets = value.bullets ?? []
        const lines = [
          `platform: ${value.platform}`,
          `title: ${value.title ?? '(none)'}`,
          `images: ${images.length}`,
          ...(bullets.length ? bullets.map((bullet) => `- ${bullet}`) : []),
        ]
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      if (args.detectOnly) {
        const platform = detectPlatform(args.url)
        return { ok: Boolean(platform), platform: platform ?? 'unknown', reason: platform ? '' : 'Unsupported product URL.' }
      }
      const result = await parseProductLink({ url: args.url, signal: exec.signal })
      return {
        ok: result.ok,
        platform: result.platform ?? 'unknown',
        ...(result.ok
          ? {
              title: result.title,
              description: result.description,
              images: result.images,
              bullets: result.bullets,
            }
          : { reason: result.reason }),
      }
    },
  }
}

export function createHistoryTool(suite, store) {
  return {
    name: 'ecom_suite_history',
    host: 'independent',
    description: [
      'List finished e-commerce suite runs from the local history, optionally filtered by platform, and package one run into a downloadable zip.',
      'action=list reads the history; action=download packages a run\'s images into ecom-suite/<taskId>.zip.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'download'], description: 'Operation to run.' },
        platform: { type: 'string', description: 'Optional exact platform filter for list.' },
        taskId: { type: 'string', description: 'download only: run id to package.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          runs: { type: 'array', items: { type: 'object' } },
          packaged: { type: 'object' },
        },
        required: ['runs'],
      },
      render(_args, value) {
        const lines = value.runs.map(
          (run) =>
            `${run.taskId} · ${run.platform} · ${run.type} · ${run.imageCount} image(s) · ${new Date(run.createdAt).toISOString().slice(0, 16).replace('T', ' ')}`,
        )
        const text = lines.length ? lines.join('\n') : 'no history yet'
        if (value.packaged) {
          return [{ type: 'text', text: `${text}\npackaged: ${value.packaged.path} (${value.packaged.count} files)` }]
        }
        return [{ type: 'text', text }]
      },
    },
    async execute(args, exec) {
      const cwd = await resolveWorkspace(suite, exec)
      if (args.action === 'download') {
        if (!args.taskId) throw new Error('taskId is required to package a run.')
        const task = await suite.taskStatus(args.taskId)
        if (!task) throw new Error(`Run not found: ${args.taskId}`)
        const packaged = await packageTask(task, cwd)
        return { runs: [], packaged }
      }
      const history = await store.listHistory()
      const runs = history
        .filter((run) => (args.platform ? run.platform === args.platform : true))
        .map((run) => ({
          taskId: run.taskId,
          platform: run.platform,
          type: run.type,
          language: run.language,
          imageCount: run.imageCount ?? 0,
          createdAt: run.createdAt,
        }))
      return { runs }
    },
  }
}

export function createDownloadTool(suite) {
  return {
    name: 'ecom_suite_download',
    host: 'independent',
    description: [
      'Package the images of one finished run into a zip file and report the platform upload notice that applies to those images.',
      'The notice follows the target platform of the run and mirrors the competitor\'s download dialog.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Run id returned by ecom_suite_generate, e.g. "suite-0001".' },
      },
      required: ['taskId'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          count: { type: 'number' },
          bytes: { type: 'number' },
          notice: { type: 'string' },
        },
        required: ['path', 'count'],
      },
      render(_args, value) {
        return [{
          type: 'text',
          text: `packaged ${value.count} file(s) → ${value.path}\nplatform notice: ${value.notice ?? 'n/a'}`,
        }]
      },
    },
    async execute(args, exec) {
      const cwd = await resolveWorkspace(suite, exec)
      const task = await suite.taskStatus(args.taskId)
      if (!task) throw new Error(`Run not found: ${args.taskId}`)
      const packaged = await packageTask(task, cwd)
      const platform = suite.platforms[task.platform] ?? suite.platforms.Other
      return { ...packaged, notice: platform.downloadNotice }
    },
  }
}

async function resolveWorkspace(suite, exec) {
  const ctx = suite.ctx
  const workingDirectory = ctx.get?.('workingDirectory') ?? ctx.workingDirectory
  if (workingDirectory?.ensure) return workingDirectory.ensure(exec.agent)
  return process.cwd()
}

function pathResolve(cwd, value) {
  return value.startsWith('/') ? value : `${cwd}/${value}`
}

function pathBasename(value) {
  const parts = value.split('/')
  return parts[parts.length - 1] ?? value
}

async function readFile(path) {
  const fs = await import('node:fs/promises')
  return fs.readFile(path)
}

export { MATERIAL_KINDS, SYSTEM_LAYOUTS }
