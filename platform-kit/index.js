// @zacardfang/ecom-suite-platform-kit
// Independent platform rules + visual style presets + validators.
// Zero runtime dependencies; pure data + functions so it can be served from a
// cloud function/API later without changing plugin business logic.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DATA_PATH = path.join(HERE, 'data', 'platforms.json')
export const catalog = JSON.parse(readFileSync(DATA_PATH, 'utf8'))

/** Map keyed by platform key with legacy-compatible fields + full rules/style. */
export const PLATFORMS = Object.fromEntries(catalog.platforms.map((platform) => [platform.key, normalize(platform)]))
export const PLATFORM_KEYS = catalog.platforms.map((platform) => platform.key)
export const CATALOG_VERSION = catalog.catalogVersion
export const CATALOG_UPDATED_AT = catalog.updatedAt

function normalize(platform) {
  return {
    ...platform,
    // legacy aliases consumed by the plugin and its tools
    types: platform.allowedTypes,
    sources: platform.sources ?? [],
    notes: platform.notes ?? [],
    manualChecks: platform.manualChecks ?? [],
    allowedRatios: platform.allowedRatios ?? [platform.mainRatio],
    maxCounts: { ...(platform.maxCounts ?? {}) },
    catalogVersion: catalog.catalogVersion,
  }
}

export function resolvePlatform(key) {
  return PLATFORMS[key] ?? PLATFORMS.Other
}

export function getPlatformProfile(key) {
  const platform = resolvePlatform(key)
  return {
    key: platform.key,
    label: platform.label,
    labelZh: platform.labelZh ?? platform.label,
    region: platform.region ?? '',
    defaultLanguage: platform.defaultLanguage,
    mainRatio: platform.mainRatio,
    allowedRatios: [...platform.allowedRatios],
    aPlus: Boolean(platform.aPlus),
    detailGroup: Boolean(platform.detailGroup),
    types: [...platform.types],
    downloadNotice: platform.downloadNotice,
    rules: platform.mainImage,
    ratioSpecs: platform.ratioSpecs ?? {},
    style: platform.style,
    notes: [...platform.notes],
    manualChecks: [...platform.manualChecks],
    sources: platform.sources.map((source) => ({ ...source })),
    catalogVersion: catalog.catalogVersion,
  }
}

export function listPlatformProfiles() {
  return PLATFORM_KEYS.map((key) => getPlatformProfile(key))
}

/** Accepts "WxH" (or null) and returns dimensions or null. */
export function parseSize(sizeText) {
  const match = /^(\d{2,5})x(\d{2,5})$/i.exec(String(sizeText ?? '').trim())
  if (!match) return null
  return { width: Number(match[1]), height: Number(match[2]) }
}

export function ratioText(width, height) {
  if (!width || !height) return ''
  const gcd = (a, b) => (b ? gcd(b, a % b) : a)
  const divisor = gcd(width, height)
  return `${width / divisor}:${height / divisor}`
}

function specForRatio(platform, ratio) {
  const alt = platform.ratioSpecs?.[ratio]
  if (alt) return { ...platform.mainImage, ...alt }
  return platform.mainImage
}

const MAIN_IMAGE_TYPES = new Set(['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite'])

/**
 * Validate a generation request against platform rules.
 * @param {object} input {platform, type?, count?, types?, aspectRatio?, size?}
 * @returns {{ok:boolean, errors:string[], warnings:string[], normalized?:object}}
 */
export function validateGenerationConfig(input = {}) {
  const platform = resolvePlatform(input.platform)
  const errors = []
  const warnings = []

  // 1) types + counts
  const selection = input.types && typeof input.types === 'object'
    ? input.types
    : { [input.type ?? 'whiteBg']: Number(input.count ?? 1) || 1 }
  let total = 0
  for (const [kind, rawCount] of Object.entries(selection)) {
    const count = Math.max(0, Math.floor(Number(rawCount) || 0))
    if (count <= 0) continue
    total += count
    if (!platform.types.includes(kind)) {
      errors.push(`${platform.label} 不支持图片类型「${kind}」（可选：${platform.types.join('、')}）。`)
      continue
    }
    const max = platform.maxCounts[kind]
    if (max !== undefined && count > max) errors.push(`${platform.label} 的「${kind}」张数最多 ${max}，当前 ${count}。`)
  }
  if (total === 0) errors.push('至少需要选择一种图片类型并设置张数。')

  // 2) ratio / pixel size for image types whose canvas follows platform main-image rules
  const mainKinds = Object.keys(selection).filter((kind) => (Number(selection[kind]) || 0) > 0 && MAIN_IMAGE_TYPES.has(kind))
  if (mainKinds.length > 0) {
    const explicitSize = input.size ? parseSize(input.size) : null
    if (input.size && !explicitSize) {
      errors.push('输出尺寸需形如 "1600x1600"。')
    } else if (explicitSize) {
      const ratio = ratioText(explicitSize.width, explicitSize.height)
      if (!ratioAllowed(platform, ratio)) {
        errors.push(`${platform.label} 主图比例要求 ${platform.allowedRatios.join(' / ')}，当前自定尺寸比例为 ${ratio}。`)
      } else {
        const spec = specForRatio(platform, ratio)
        if (spec.minWidth && spec.minHeight && (explicitSize.width < spec.minWidth || explicitSize.height < spec.minHeight)) {
          errors.push(`${platform.label} 主图最小尺寸 ${spec.minWidth}×${spec.minHeight}px，当前 ${explicitSize.width}×${explicitSize.height}。`)
        }
        if (spec.recommendedWidth && spec.recommendedHeight && (explicitSize.width < spec.recommendedWidth || explicitSize.height < spec.recommendedHeight)) {
          warnings.push(`${platform.label} 建议主图尺寸 ${spec.recommendedWidth}×${spec.recommendedHeight}px，当前偏小。`)
        }
      }
    } else if (input.aspectRatio) {
      const ratio = String(input.aspectRatio).trim()
      if (!ratioAllowed(platform, ratio)) {
        errors.push(`${platform.label} 主图比例要求 ${platform.allowedRatios.join(' / ')}，当前选择 ${ratio}。`)
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings }
}

function ratioAllowed(platform, ratio) {
  if (platform.key === 'Other') return true
  if (platform.allowedRatios.includes(ratio)) return true
  // a ratio such as 8:10 is equivalent to 4:5 — normalize simple fractions
  const [a, b] = ratio.split(':').map(Number)
  if (!a || !b) return false
  return platform.allowedRatios.some((allowed) => {
    const [x, y] = allowed.split(':').map(Number)
    return x && y && Math.abs(a / b - x / y) < 1e-6
  })
}

/**
 * Validate a finished image against the platform's measurable rules.
 * Image-content checks (white background, text/watermark) are listed in
 * manualChecks for human/AI review; this function checks dimensions/ratio/bytes.
 * @param {object} input {platform, type, width, height, bytes?}
 */
export function validateOutput(input = {}) {
  const platform = resolvePlatform(input.platform)
  const errors = []
  const warnings = []
  if (!input.width || !input.height) {
    warnings.push('缺少输出宽高信息，跳过平台尺寸校验。')
    return { ok: true, errors, warnings, manualChecks: [...platform.manualChecks] }
  }
  if (input.bytes && platform.mainImage.maxBytes && input.bytes > platform.mainImage.maxBytes && MAIN_IMAGE_TYPES.has(input.type)) {
    errors.push(`${platform.label} 图片需 ≤ ${(platform.mainImage.maxBytes / 1048576).toFixed(0)}MB，当前 ${(input.bytes / 1048576).toFixed(1)}MB。`)
  }
  const ratio = ratioText(input.width, input.height)
  if (MAIN_IMAGE_TYPES.has(input.type) && !ratioAllowed(platform, ratio)) {
    errors.push(`${platform.label} 要求比例 ${platform.allowedRatios.join(' / ')}，当前输出为 ${ratio}（${input.width}×${input.height}）。`)
  }
  if (input.type === 'whiteBg') {
    const spec = specForRatio(platform, ratio)
    if (spec.minWidth && spec.minHeight && (input.width < spec.minWidth || input.height < spec.minHeight)) {
      errors.push(`${platform.label} 主图最小 ${spec.minWidth}×${spec.minHeight}px，当前 ${input.width}×${input.height}。`)
    } else if (spec.recommendedWidth && spec.recommendedHeight && (input.width < spec.recommendedWidth || input.height < spec.recommendedHeight)) {
      warnings.push(`${platform.label} 建议主图 ≥ ${spec.recommendedWidth}×${spec.recommendedHeight}px，当前 ${input.width}×${input.height}。`)
    }
  }
  if (input.type === 'aPlus' && ['970x600', '1464x600', '600x450'].includes(`${input.width}x${input.height}`) === false) {
    // custom A+ sizes are allowed; only warn for non standard presets
  }
  return { ok: errors.length === 0, errors, warnings, manualChecks: [...platform.manualChecks] }
}

/**
 * Platform visual style + hard-requirement prompt block.
 * @param {string} platformKey
 * @param {string} [type]
 */
export function buildStylePrompt(platformKey, type = 'whiteBg') {
  const platform = resolvePlatform(platformKey)
  const style = platform.style ?? {}
  const parts = []
  if (platform.key === 'Other') return ''
  parts.push(`平台 ${platform.labelZh ?? platform.label}（${platform.label}）视觉风格：${style.name ?? ''}。${style.promptModifiers ?? ''}`)
  if (style.keywords?.length) parts.push(`风格关键词：${style.keywords.join('、')}。`)
  if (style.palette?.length) parts.push(`配色倾向：${style.palette.join('、')}。`)
  if (style.typography) parts.push(`字体与排版：${style.typography}。`)
  if (style.background) parts.push(`画面/背景：${style.background}。`)
  if (style.copyTone) parts.push(`文案语气：${style.copyTone}。`)
  if (style.avoid?.length) parts.push(`避免：${style.avoid.join('、')}。`)
  const spec = platform.mainImage
  if (type === 'whiteBg' && platform.key !== 'Other') {
    const bits = [`平台主图硬性要求：比例 ${platform.allowedRatios.join('/')}`]
    if (spec.background) bits.push(`纯白背景 ${spec.background}`)
    if (spec.textAllowed === false) bits.push('不得出现任何文字、水印、促销角标或边框')
    if (spec.subjectFillMin) bits.push(`商品主体占画面 ${Math.round(spec.subjectFillMin * 100)}%–100%`)
    if (spec.recommendedWidth) bits.push(`推荐 ${spec.recommendedWidth}×${spec.recommendedHeight}px`)
    parts.push(bits.join('，') + '。')
  }
  if (type === 'aPlus') parts.push('A+ 模块构图：上方约 22% 与下方约 18% 保持干净，为标题与说明留出区域。')
  if (type === 'sizeChart') parts.push('尺寸图风格需与平台主图视觉一致，标注清晰易读、尊重平台语言与字体习惯。')
  return `\n\n${parts.join(' ')}`
}

export function downloadNotice(platformKey) {
  return resolvePlatform(platformKey).downloadNotice
}

/** HTTP-friendly catalog snapshot for a future cloud rules service. */
export function exportCatalog() {
  return JSON.parse(JSON.stringify(catalog))
}
