// M3 tools: platform profiles, brand genes and library, word libraries, and
// level-1 category recognition. Every operation is a Host service method so
// the workbench UI and the agent tools share one implementation.
import { normalizeBrandGene, brandPresetRecord } from './brand.js'
import { libraryWords } from './words.js'
import { PLATFORMS, PLATFORM_KEYS } from './platforms.js'

export function createPlatformTool(suite) {
  return {
    name: 'ecom_suite_platforms',
    host: 'independent',
    description: [
      'List the supported e-commerce platforms with their default language, canvas ratio, available image types, and the upload notice shown before download.',
      'One task targets exactly one platform; switching platforms changes language, canvas, and image groups.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: PLATFORM_KEYS,
          description: 'Optional exact platform key; omit to list every platform.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          platforms: { type: 'array', items: { type: 'object' } },
        },
        required: ['platforms'],
      },
      render(_args, value) {
        const lines = value.platforms.map(
          (platform) =>
            `${platform.key}: ${platform.label} — language ${platform.defaultLanguage}, ratio ${platform.mainRatio}, ` +
            `types ${platform.types.join('/')}${platform.aPlus ? ', A+ supported' : ''}`,
        )
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args) {
      const keys = args.platform ? [args.platform] : PLATFORM_KEYS
      const platforms = keys
        .filter((key) => PLATFORMS[key])
        .map((key) => {
          const platform = PLATFORMS[key]
          return {
            key,
            label: platform.label,
            labelZh: platform.labelZh,
            defaultLanguage: platform.defaultLanguage,
            mainRatio: platform.mainRatio,
            allowedRatios: platform.allowedRatios,
            aPlus: platform.aPlus,
            detailGroup: platform.detailGroup,
            types: platform.types,
            styleName: platform.style?.name,
            styleKeywords: platform.style?.keywords,
            mainImage: platform.mainImage,
            manualChecks: platform.manualChecks,
            notes: platform.notes,
            sources: platform.sources,
            catalogVersion: platform.catalogVersion,
            downloadNotice: platform.downloadNotice,
          }
        })
      return { platforms }
    },
  }
}

export function createCategoryTool(suite) {
  return {
    name: 'ecom_suite_category',
    host: 'independent',
    description: [
      'Recognize the platform level-1 category of a product from 1-3 product images with the configured DSH vision model, and list the platform candidate categories.',
      'Returns the matched category plus the candidate list so the user can pick another one.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        images: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 3,
          description: 'Product photo paths or http(s) URLs (1-3 images; front, side or detail raise accuracy).',
        },
        platform: {
          type: 'string',
          enum: PLATFORM_KEYS,
          description: 'Target platform whose category tree is used.',
        },
        productInfo: { type: 'string', description: 'Optional product info that helps the recognition.' },
        listOnly: {
          type: 'boolean',
          description: 'Return the candidate categories without calling the model.',
        },
      },
      required: ['platform'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          categoryId: { type: 'string' },
          name: { type: 'string' },
          confidence: { type: 'number' },
          reason: { type: 'string' },
          candidates: { type: 'array', items: { type: 'string' } },
        },
        required: ['ok', 'candidates'],
      },
      render(_args, value) {
        if (value.ok) {
          return [{
            type: 'text',
            text: `category: ${value.name} (${value.categoryId})${value.confidence ? `, confidence ${value.confidence}` : ''}\ncandidates: ${value.candidates.join(' | ')}`,
          }]
        }
        return [{ type: 'text', text: `category not recognized: ${value.reason ?? 'unknown'}\ncandidates: ${value.candidates.join(' | ')}` }]
      },
    },
    async execute(args, exec) {
      const cwd = await resolveWorkspace(suite, exec)
      if (args.listOnly) {
        return { ok: false, reason: 'list only', candidates: suite.categoryCandidates(args.platform) }
      }
      const result = await suite.recognize({
        platform: args.platform,
        images: args.images ?? [],
        productInfo: args.productInfo ?? '',
        signal: exec.signal,
        cwd,
      })
      return {
        ok: result.ok,
        ...(result.ok
          ? { categoryId: result.categoryId, name: result.name, confidence: result.confidence ?? 0, reason: result.reason }
          : { reason: result.reason }),
        candidates: result.candidates,
      }
    },
  }
}

export function createBrandTool(suite, store) {
  return {
    name: 'ecom_suite_brand',
    host: 'independent',
    description: [
      'Manage the brand gene (brand colors, font style, sales region, language, platform, custom settings) and the saved brand library.',
      'action=list reads the library; action=save stores a preset; action=delete removes one.',
      'The brand gene is injected into every generated image prompt and used as the text color in composited images.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'save', 'delete'],
          description: 'Operation to run.',
        },
        name: { type: 'string', description: 'Preset name (required for save and delete).' },
        brandColor: {
          type: 'array',
          items: { type: 'string' },
          description: 'Brand colors as #RRGGBB, up to 8 values.',
        },
        fontStyle: { type: 'string', description: 'Font style description, e.g. "elegant serif".' },
        salesRegion: { type: 'string', description: 'Sales region, e.g. "Middle East".' },
        language: { type: 'string', description: 'Language of in-image text, e.g. "English Spanish".' },
        platform: { type: 'string', description: 'Publishing platform, e.g. "Amazon".' },
        customSettings: { type: 'string', description: 'Free-form extra visual requirements.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          presets: { type: 'array', items: { type: 'object' } },
          saved: { type: 'boolean' },
          removed: { type: 'boolean' },
        },
        required: ['presets'],
      },
      render(_args, value) {
        const lines = value.presets.map(
          (preset) =>
            `${preset.name}: ${preset.brandColor.join('/') || 'no color'} · ${preset.fontStyle || '-'} · ${preset.language || '-'}`,
        )
        return [{ type: 'text', text: lines.length ? lines.join('\n') : 'brand library is empty' }]
      },
    },
    async execute(args) {
      if (args.action === 'list') {
        return { presets: await store.listBrands() }
      }
      if (args.action === 'save') {
        if (!args.name) throw new Error('name is required to save a brand preset.')
        const record = brandPresetRecord({
          name: args.name,
          brandColor: args.brandColor,
          fontStyle: args.fontStyle,
          salesRegion: args.salesRegion,
          language: args.language,
          platform: args.platform,
          customSettings: args.customSettings,
        })
        await store.saveBrand(record)
        return { presets: await store.listBrands(), saved: true }
      }
      if (!args.name) throw new Error('name is required to delete a brand preset.')
      await store.deleteBrand(args.name)
      return { presets: await store.listBrands(), removed: true }
    },
  }
}

export function createWordLibraryTool(suite, store) {
  return {
    name: 'ecom_suite_words',
    host: 'independent',
    description: [
      'Manage compliance word libraries: a sensitive library (matched wording is rewritten by the LLM) and a replace library (matched wording is replaced deterministically).',
      'action=list reads the libraries; action=save stores one; action=delete removes it.',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'save', 'delete'], description: 'Operation to run.' },
        id: { type: 'string', description: 'Library id (required for save and delete).' },
        name: { type: 'string', description: 'Library name.' },
        type: {
          type: 'string',
          enum: ['sensitive', 'replace'],
          description: 'Library kind: sensitive (LLM rewrite) or replace (deterministic).',
        },
        words: {
          type: 'array',
          items: { type: 'string' },
          description: 'Words to match.',
        },
        replacements: {
          type: 'array',
          items: { type: 'object' },
          description: 'Replace-library mapping entries as {from, to}.',
        },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          libraries: { type: 'array', items: { type: 'object' } },
          saved: { type: 'boolean' },
          removed: { type: 'boolean' },
        },
        required: ['libraries'],
      },
      render(_args, value) {
        const lines = value.libraries.map(
          (library) => `${library.id} (${library.type}): ${library.words.length} word(s) — ${library.name}`,
        )
        return [{ type: 'text', text: lines.length ? lines.join('\n') : 'no word libraries' }]
      },
    },
    async execute(args) {
      if (args.action === 'list') {
        return { libraries: await store.listLibraries() }
      }
      if (args.action === 'save') {
        if (!args.id) throw new Error('id is required to save a word library.')
        if (!args.type) throw new Error('type is required (sensitive or replace).')
        const record = {
          id: args.id,
          name: args.name ?? args.id,
          type: args.type,
          words: Array.isArray(args.words) ? args.words.map((word) => String(word).trim()).filter(Boolean) : [],
          ...(Array.isArray(args.replacements) ? { pairs: args.replacements } : {}),
          updatedAt: Date.now(),
        }
        await store.saveLibrary(record)
        return { libraries: await store.listLibraries(), saved: true }
      }
      if (!args.id) throw new Error('id is required to delete a word library.')
      await store.deleteLibrary(args.id)
      return { libraries: await store.listLibraries(), removed: true }
    },
  }
}

export function createComplianceTool(suite, store) {
  return {
    name: 'ecom_suite_compliance',
    host: 'independent',
    description: [
      'Run the compliance pass over product info or selling-point text using the stored sensitive and replace libraries.',
      'Order matches the competitor: sensitive detection with AI rewrite first, then deterministic replacement (replacement runs even when no sensitive word matched).',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text to check and rewrite.' },
        sensitiveLibraryId: { type: 'string', description: 'Sensitive library id; omit to skip the rewrite step.' },
        replaceLibraryId: { type: 'string', description: 'Replace library id; omit to skip the replacement step.' },
      },
      required: ['text'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          sensitiveMatched: { type: 'array', items: { type: 'string' } },
          rewritten: { type: 'boolean' },
          replaced: { type: 'array', items: { type: 'string' } },
        },
        required: ['text'],
      },
      render(_args, value) {
        const notes = []
        if (value.sensitiveMatched?.length) notes.push(`sensitive: ${value.sensitiveMatched.join(', ')}`)
        if (value.rewritten) notes.push('rewritten by LLM')
        if (value.rewriteError) notes.push(`rewrite skipped: ${value.rewriteError}`)
        if (value.replaced?.length) notes.push(`replaced: ${value.replaced.join(', ')}`)
        return [{ type: 'text', text: `${value.text}\n${notes.join(' | ')}` }]
      },
    },
    async execute(args, exec) {
      const libraries = await store.listLibraries()
      const sensitive = libraries.find((library) => library.id === args.sensitiveLibraryId)
      const replace = libraries.find((library) => library.id === args.replaceLibraryId)
      const result = await suite.applyCompliance({
        text: args.text,
        sensitiveLibrary: sensitive,
        replaceLibrary: replace,
        signal: exec.signal,
      })
      return {
        text: result.text,
        sensitiveMatched: result.report.sensitiveMatched,
        rewritten: result.report.rewritten,
        ...(result.report.rewriteError ? { rewriteError: result.report.rewriteError } : {}),
        replaced: result.report.replaced,
      }
    },
  }
}

export function normalizeLibrarySummary(library) {
  return {
    id: library.id,
    name: library.name,
    type: library.type,
    words: libraryWords(library).length,
  }
}

export { normalizeBrandGene }

async function resolveWorkspace(suite, exec) {
  const ctx = suite.ctx
  const workingDirectory = ctx.get?.('workingDirectory') ?? ctx.workingDirectory
  if (workingDirectory?.ensure) return workingDirectory.ensure(exec.agent)
  return process.cwd()
}
