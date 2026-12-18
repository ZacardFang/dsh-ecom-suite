import { IMAGES_SCHEMA, SIZE_SCHEMA, ASPECT_SCHEMA, AREA_SCHEMA } from './schemas.js'
import { composite } from './compositor.js'
import { APLUS_PRESETS } from './suite.js'
import { PLATFORM_KEYS } from './platforms.js'
import { normalizeBrandGene } from './brand.js'
import { layoutPromptSection } from './materials.js'
import { validateAspectRatio, validatePixelSize } from './size.js'
import { estimateTaskCost } from './pricing.js'
import { validateGenerationConfig } from '../platform-kit/index.js'

const TYPES = ['whiteBg', 'scene', 'closeUp', 'closeUpWhite', 'sellPoint', 'sizeChart', 'aPlus', 'detail']

export function createCompositeTool(suite) {
  return {
    name: 'ecom_suite_composite',
    host: 'independent',
    description: [
      'Deterministic L3 compositor (local sharp, no image-model cost): resize/re-canvas an existing image and overlay real text (brand color, any language) at percentage positions.',
      'Use after generation to guarantee in-image text accuracy, or to produce annotated images such as size charts.',
      'The source image is a workspace-relative or absolute file path, or an http(s) URL is NOT accepted here (local files only).',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        source: { type: 'string', description: 'Local image file path (workspace-relative or absolute). Omit to start from a blank canvas.' },
        width: { type: 'number', description: 'Output width in pixels (≥16).' },
        height: { type: 'number', description: 'Output height in pixels (≥16).' },
        fit: { type: 'string', enum: ['cover', 'contain', 'fill'], description: 'Resize mode for the source; default cover.' },
        background: { type: 'string', description: 'Blank-canvas fill as "#RRGGBB" (default white).' },
        outName: { type: 'string', description: 'Output file name under ecom-suite/ in the workspace; default composite-<n>.jpg.' },
        texts: {
          type: 'array',
          description: 'Text overlays positioned in percentages of width/height.',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string', description: 'Text; use \n for multiple lines.' },
              xPct: { type: 'number', description: 'Horizontal anchor, 0-100.' },
              yPct: { type: 'number', description: 'Vertical anchor, 0-100.' },
              size: { type: 'number', description: 'Font size in px; default 32.' },
              color: { type: 'string', description: 'Fill color "#RRGGBB"; default #111111.' },
              weight: { type: 'string', enum: ['normal', 'bold'], description: 'Font weight.' },
              align: { type: 'string', enum: ['left', 'center', 'right'], description: 'Horizontal anchoring; default left.' },
            },
            required: ['text', 'xPct', 'yPct'],
          },
        },
        lines: {
          type: 'array',
          description: 'Measurement/annotation lines; use for size charts (pair with texts or line labels).',
          items: {
            type: 'object',
            properties: {
              x1Pct: { type: 'number', description: 'Start X, 0-100.' },
              y1Pct: { type: 'number', description: 'Start Y, 0-100.' },
              x2Pct: { type: 'number', description: 'End X, 0-100.' },
              y2Pct: { type: 'number', description: 'End Y, 0-100.' },
              color: { type: 'string', description: 'Stroke color "#RRGGBB"; default #111111.' },
              strokeWidth: { type: 'number', description: 'Stroke width px; default 3.' },
              dashed: { type: 'boolean', description: 'Dashed stroke.' },
              label: { type: 'string', description: 'Label drawn beside the line midpoint (e.g. "23.4 in / 59.5 cm").' },
              labelSize: { type: 'number', description: 'Label font size px; default width/40.' },
            },
            required: ['x1Pct', 'y1Pct', 'x2Pct', 'y2Pct'],
          },
        },
        images: {
          type: 'array',
          description: 'Embedded image elements (for A+ module layouts); each is placed by percentage box.',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Local image file path (workspace-relative or absolute).' },
              xPct: { type: 'number', description: 'Box left X, 0-100.' },
              yPct: { type: 'number', description: 'Box top Y, 0-100.' },
              wPct: { type: 'number', description: 'Box width, 0-100.' },
              hPct: { type: 'number', description: 'Box height, 0-100.' },
              fit: { type: 'string', description: 'preserveAspectRatio value; default xMidYMid meet.' },
            },
            required: ['path', 'xPct', 'yPct', 'wPct', 'hPct'],
          },
        },
      },
      required: ['width', 'height'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          width: { type: 'number' },
          height: { type: 'number' },
        },
        required: ['path'],
      },
      render(_args, value) {
        return [{ type: 'text', text: `composite saved: ${value.path} (${value.width}x${value.height})` }]
      },
    },
    async execute(args, exec) {
      const cwd = await resolveWorkspace(suite, exec)
      const outDir = path.join(cwd, 'ecom-suite')
      await fs.mkdir(outDir, { recursive: true })
      const outName = (args.outName ?? `composite-${Date.now()}.jpg`).replace(/[^\w.-]+/g, '-')
      const out = path.join(outDir, outName)
      const embedded = await Promise.all(
        (args.images ?? []).map(async (item) => {
          const resolved = path.resolve(cwd, item.path)
          const bytes = await fs.readFile(resolved)
          const mediaType = /\.(png)$/i.test(resolved) ? 'image/png' : 'image/jpeg'
          return {
            ...item,
            href: `data:${mediaType};base64,${bytes.toString('base64')}`,
          }
        }),
      )
      await composite({
        source: args.source ? path.resolve(cwd, args.source) : undefined,
        out,
        width: args.width,
        height: args.height,
        fit: args.fit,
        background: args.background,
        texts: args.texts,
        lines: args.lines,
        images: embedded,
      })
      return { path: path.relative(cwd, out), width: args.width, height: args.height }
    },
  }
}

export function createGenerateTool(suite) {
  return {
    name: 'ecom_suite_generate',
    host: 'independent',
    description: [
      'Generate e-commerce product images (商品套图) as a background task.',
      'Types: whiteBg (white-background main image), scene (usage scene), closeUp (detail close-up), closeUpWhite (white-background close-up), sellPoint (one selling-point hero image per point).',
      'sellPoint without explicit points first extracts selling points from productInfo with the built-in DeepSeek LLM.',
      'The task runs in the background; the result returns a taskId — poll ecom_suite_status at intervals of at least 10 seconds until status is completed/partial/failed.',
      'Images are saved under ecom-suite/<taskId>/ in the session workspace and attached for preview.',
      'Uses the configured image capability model; each image is billed per success and can take minutes. Configure providers in the plugin model settings page.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        images: IMAGES_SCHEMA,
        type: {
          type: 'string',
          enum: TYPES,
          description: 'Image type to generate.',
        },
        count: {
          type: 'number',
          description: 'How many images for non-sellPoint types, 1-12; default 1.',
        },
        points: {
          type: 'array',
          items: { type: 'string' },
          description: 'Selling-point titles for sellPoint type; omit to auto-extract from productInfo.',
        },
        language: {
          type: 'string',
          description: 'Language of in-image text for sellPoint type, e.g. "English", "Русский". Default "English".',
        },
        productInfo: {
          type: 'string',
          description: 'Product name, selling points, material, usage, audience, dimensions; also used to auto-extract points (≤2500 chars).',
        },
        aspectRatio: ASPECT_SCHEMA,
        area: AREA_SCHEMA,
        size: SIZE_SCHEMA,
        widthLabel: {
          type: 'string',
          description: 'sizeChart only: width annotation label, e.g. "W 5.5 in / 14 cm".',
        },
        heightLabel: {
          type: 'string',
          description: 'sizeChart only: height annotation label, e.g. "H 23.4 in / 59.5 cm".',
        },
        title: {
          type: 'string',
          description: 'sizeChart only: chart title text, e.g. "DIMENSIONS".',
        },
        moduleCount: {
          type: 'number',
          description: 'aPlus only: A+ modules to plan and generate, 1-8; default 4.',
        },
        aPlusPreset: {
          type: 'string',
          enum: ['standard', 'pro', 'phone', 'custom'],
          description: 'aPlus only: output sizes. standard=970x600, pro=1464x600 (also yields phone 600x450), phone=600x450, custom uses aPlusWidth/aPlusHeight. Default pro.',
        },
        aPlusWidth: {
          type: 'number',
          description: 'aPlus preset custom only: output width 600-4096, paired with aPlusHeight, ratio ≤2.5.',
        },
        aPlusHeight: {
          type: 'number',
          description: 'aPlus preset custom only: output height 600-4096, paired with aPlusWidth.',
        },
        brandColor: {
          type: 'string',
          description: 'sizeChart/aPlus only: brand color "#RRGGBB" for overlaid text and annotation lines.',
        },
        platform: {
          type: 'string',
          enum: PLATFORM_KEYS,
          description: 'Target platform (one per task). Its default language and canvas rules are applied; detail maps to aPlus on Amazon.',
        },
        platformName: {
          type: 'string',
          description: 'Custom platform name when platform is "Other".',
        },
        category: {
          type: 'string',
          description: 'Optional platform level-1 category name (e.g. "Home & Kitchen"); added to product info context for prompts.',
        },
        brand: {
          type: 'object',
          description: 'Brand gene applied to the whole suite: brandColor array (#RRGGBB, ≤8), fontStyle, salesRegion, language, platform, customSettings.',
        },
        brandPreset: {
          type: 'string',
          description: 'Saved brand preset name to apply (see ecom_suite_brand).',
        },
        sensitiveLibraryId: {
          type: 'string',
          description: 'Sensitive word library id; matched wording is rewritten by the LLM before generation.',
        },
        replaceLibraryId: {
          type: 'string',
          description: 'Replace word library id; matched wording is replaced deterministically.',
        },
        layoutMaterialId: {
          type: 'string',
          description: 'Layout material id (see ecom_suite_material) to apply to sellPoint/aPlus/detail images.',
        },
        noText: {
          type: 'boolean',
          description: 'No-text mode: the layout carries no words (competitor parity).',
        },
      },
      required: ['images', 'type'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          status: { type: 'string' },
          type: { type: 'string' },
          itemCount: { type: 'number' },
          points: { type: 'array', items: { type: 'string' } },
          estimatedCostCny: { type: 'number', description: 'Estimated cost in CNY when the selected image model has a known reference price.' },
          estimatedCostNote: { type: 'string' },
        },
        required: ['taskId', 'status', 'type', 'itemCount'],
      },
      render(_args, value) {
        const lines = [
          `ecom_suite_generate: task ${value.taskId} started (${value.type}, ${value.itemCount} image(s))`,
          'Poll ecom_suite_status with this taskId every ≥10s.',
        ]
        if (value.points?.length) lines.push(`extracted points: ${value.points.join(' | ')}`)
        if (typeof value.estimatedCostCny === 'number') lines.push(`estimated cost: ~¥${value.estimatedCostCny.toFixed(2)} (${value.estimatedCostNote ?? ''})`)
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      const cwd = await resolveWorkspace(suite, exec)
      const refs = await suite.resolveRefs(args.images, cwd)
      const platformKey = args.platform ?? 'Other'
      const platformProfile = suite.platforms[platformKey] ?? suite.platforms.Other

      // Brand gene: explicit object wins, then a saved preset, then platform defaults.
      let brand = normalizeBrandGene({
        ...(args.brand ?? {}),
        platform: args.brand?.platform ?? (platformKey === 'Other' ? args.platformName : platformProfile.label),
      })
      if (args.brandPreset && suite.store) {
        const presets = await suite.store.listBrands()
        const preset = presets.find((item) => item.name === args.brandPreset)
        if (!preset) throw new Error(`Brand preset not found: ${args.brandPreset}`)
        brand = normalizeBrandGene({ ...preset, ...(args.brand ?? {}) })
      }
      const language = args.language || brand.language || platformProfile.defaultLanguage

      // Compliance: sensitive rewrite first, then deterministic replacement.
      let productInfo = args.productInfo ?? ''
      if (args.category) productInfo = (productInfo ? productInfo + '\n' : '') + '所属类目：' + args.category
      let complianceReport = null
      if (args.sensitiveLibraryId || args.replaceLibraryId) {
        if (!suite.store) throw new Error('Word libraries are unavailable in this build.')
        const libraries = await suite.store.listLibraries()
        const sensitive = libraries.find((library) => library.id === args.sensitiveLibraryId)
        const replace = libraries.find((library) => library.id === args.replaceLibraryId)
        const result = await suite.applyCompliance({
          text: productInfo,
          sensitiveLibrary: sensitive,
          replaceLibrary: replace,
          signal: exec.signal,
        })
        productInfo = result.text
        complianceReport = result.report
      }

      let points = null
      if (args.type === 'sellPoint' && Array.isArray(args.points) && args.points.length > 0) {
        points = args.points.map((title) => ({ title: String(title), description: '', visual: '' }))
      }
      if (args.type === 'sellPoint' && !points) {
        if (!productInfo) {
          throw new Error('sellPoint requires points or productInfo to auto-extract selling points.')
        }
        points = await suite.planPoints({ productInfo, signal: exec.signal })
      }
      if (args.type === 'detail' && !points && productInfo) {
        try {
          points = await suite.planPoints({ productInfo, maxPoints: 4, signal: exec.signal })
        } catch {
          // Detail images still produce clean base modules when the text
          // planning route is unavailable; headlines are simply omitted.
          points = null
        }
      }

      // Layout material: system or personal, applied as prompt guidance.
      let layout = null
      if (args.layoutMaterialId) {
        layout = await suite.resolveLayout(args.layoutMaterialId)
        if (!layout) throw new Error(`Layout material not found: ${args.layoutMaterialId}`)
      }
      const customSize = args.size ? validatePixelSize(args.size) : null
      const validRatio = args.aspectRatio ? validateAspectRatio(args.aspectRatio) : null
      const selectedCount = args.type === 'aPlus' ? (args.moduleCount ?? 4) : args.type === 'sellPoint' ? (points?.length ?? 1) : (args.count ?? 1)
      const platformCheck = validateGenerationConfig({
        platform: platformKey,
        type: args.type,
        count: selectedCount,
        aspectRatio: validRatio ?? undefined,
        size: customSize ? `${customSize.width}x${customSize.height}` : undefined,
      })
      if (!platformCheck.ok) throw new Error(platformCheck.errors.join('；'))
      const layoutBlock = layoutPromptSection(layout)
      const noTextBlock = args.noText ? '\n\n无字模式：画面中不得出现任何文字、字母或数字。' : ''

      let items
      if (args.type === 'sizeChart') {
        items = [
          suite.buildSizeChartItem({
            widthLabel: args.widthLabel,
            heightLabel: args.heightLabel,
            title: args.title,
            brandColor: args.brandColor,
            brand,
            platform: platformKey,
          }),
        ]
      } else if (args.type === 'aPlus') {
        if (!productInfo) throw new Error('aPlus requires productInfo to plan the module storyboard.')
        const modules = await suite.planAPlusModules({
          productInfo,
          moduleCount: Math.min(8, Math.max(1, Number(args.moduleCount) || 4)),
          signal: exec.signal,
        })
        items = suite.buildAPlusItems({ modules, variants: aPlusVariants(args), brandColor: args.brandColor, brand, platform: platformKey })
      } else {
        items = suite.buildItems({
          type: args.type,
          count: args.count,
          points,
          language,
          productInfo,
          brand,
          platform: platformKey,
          layoutBlock,
          noText: Boolean(args.noText),
        }).map((item) => ({
          ...item,
          ...(customSize
            ? { size: `${customSize.width}x${customSize.height}` }
            : {
                aspectRatio: validRatio ?? (args.type === 'detail' ? '3:4' : platformProfile.mainRatio),
                area: args.area,
              }),
        }))
      }
      // Layout and no-text guidance also apply to the templated types.
      if (layoutBlock || noTextBlock) {
        for (const item of items) {
          if (item.prompt) item.prompt = item.prompt + layoutBlock + noTextBlock
        }
      }
      if (args.noText) {
        for (const item of items) {
          if (item.post) item.post = { ...item.post, disabled: true }
        }
      }
      const task = suite.startTask({
        type: args.type,
        refs,
        items,
        cwd,
        platform: platformKey,
        language,
        brand,
      })
      const estimate = estimateTaskCost({ model: task.model, refCount: refs.length, items })
      return {
        taskId: task.id,
        status: 'started',
        type: args.type,
        itemCount: items.length,
        platform: platformKey,
        language,
        estimatedCostCny: estimate.cny,
        estimatedCostNote: estimate.note,
        ...(points ? { points: points.map((point) => point.title) } : {}),
        ...(complianceReport
          ? {
              compliance: {
                sensitiveMatched: complianceReport.sensitiveMatched,
                rewritten: complianceReport.rewritten,
                replaced: complianceReport.replaced,
              },
            }
          : {}),
      }
    },
  }
}

export function aPlusVariants(args) {
  const preset = args.aPlusPreset ?? 'pro'
  if (preset === 'custom') {
    const w = Number(args.aPlusWidth)
    const h = Number(args.aPlusHeight)
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 600 || h < 600 || w > 4096 || h > 4096) {
      throw new Error('custom aPlus requires aPlusWidth/aPlusHeight within 600-4096.')
    }
    if (Math.max(w, h) / Math.min(w, h) > 2.5) {
      throw new Error('custom aPlus aspect ratio must be within 2.5 (long side / short side).')
    }
    return [{ label: 'custom', w, h }]
  }
  if (preset === 'standard') return [{ label: 'standard', ...APLUS_PRESETS.standard }]
  if (preset === 'phone') return [{ label: 'phone', ...APLUS_PRESETS.phone }]
  return [
    { label: 'pro', ...APLUS_PRESETS.pro },
    { label: 'phone', ...APLUS_PRESETS.phone },
  ]
}

export function createPlanTool(suite) {
  return {
    name: 'ecom_suite_plan',
    host: 'independent',
    description: [
      'Extract structured selling points from product info with the configured text model (no image generation cost).',
      'Returns up to 8 points with title, description and visual suggestion; pass them to ecom_suite_generate (type sellPoint) or edit them first.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        productInfo: {
          type: 'string',
          description: 'Product name, selling points, material, usage, audience (≤2500 chars).',
        },
        maxPoints: { type: 'number', description: 'Maximum points to extract, 1-8; default 8.' },
      },
      required: ['productInfo'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          points: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                visual: { type: 'string' },
              },
              required: ['title'],
            },
          },
        },
        required: ['points'],
      },
      render(_args, value) {
        const lines = value.points.map(
          (point, index) => `${index + 1}. ${point.title}${point.description ? ` — ${point.description}` : ''}`,
        )
        return [{ type: 'text', text: `selling points:\n${lines.join('\n')}` }]
      },
    },
    async execute(args, exec) {
      const points = await suite.planPoints({
        productInfo: args.productInfo,
        maxPoints: args.maxPoints,
        signal: exec.signal,
      })
      return { points }
    },
  }
}

export function createStatusTool(suite) {
  return {
    name: 'ecom_suite_status',
    host: 'independent',
    description: 'Look up an e-commerce suite generation task by id and return per-image status and outputs.',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task id returned by ecom_suite_generate, e.g. "suite-0001".' },
      },
      required: ['taskId'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          found: { type: 'boolean' },
          task: { type: 'object' },
        },
        required: ['found'],
      },
      render(_args, value) {
        if (!value.found) return [{ type: 'text', text: 'Task not found.' }]
        const task = value.task
        const lines = [
          `task ${task.id}: ${task.type} on ${task.model} — ${task.status}`,
          ...task.items.map(
            (item) =>
              `- #${item.index} ${item.kind}${item.title ? `「${item.title}」` : ''}: ${item.status}` +
              item.outputs.map((output) => ` ${output.width ?? '?'}x${output.height ?? '?'} ${output.path}`).join(';') +
              (item.error ? ` (${item.error})` : ''),
          ),
        ]
        const blocks = [{ type: 'text', text: lines.join('\n') }]
        for (const item of task.items) {
          for (const output of item.outputs) {
            if (output.attachment) blocks.push({ type: 'image', attachment: output.attachment })
          }
        }
        return blocks
      },
    },
    async execute(args) {
      const task = await suite.taskStatus(args.taskId)
      if (!task) return { found: false }
      return { found: true, task }
    },
  }
}

export function createRetryTool(suite) {
  return {
    name: 'ecom_suite_retry',
    host: 'independent',
    description: [
      'Retry one failed image of an e-commerce suite task as a fresh single-image task.',
      'Only failed images can be retried, and only while the original task is still in memory (after a restart re-submit the generation instead).',
      'Returns the new retryTaskId; poll ecom_suite_status with it.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Original task id, e.g. "suite-0001".' },
        index: { type: 'number', description: '1-based image index inside the task (the # number shown in status).' },
      },
      required: ['taskId', 'index'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          retryTaskId: { type: 'string' },
          originalTaskId: { type: 'string' },
          index: { type: 'number' },
          status: { type: 'string' },
        },
        required: ['retryTaskId', 'originalTaskId', 'index'],
      },
      render(_args, value) {
        return [{ type: 'text', text: `retry of ${value.originalTaskId} #${value.index} started as new task ${value.retryTaskId}; poll ecom_suite_status every ≥10s.` }]
      },
    },
    async execute(args) {
      return suite.retryItem(args.taskId, args.index)
    },
  }
}

async function resolveWorkspace(suite, exec) {
  const ctx = suite.ctx
  const workingDirectory = ctx.get?.('workingDirectory') ?? ctx.workingDirectory
  if (workingDirectory?.ensure) return workingDirectory.ensure(exec.agent)
  return process.cwd()
}
