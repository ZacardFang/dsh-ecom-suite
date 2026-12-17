// Brand gene: the visual identity carried across a whole suite (LinkFox
// brandKey parity): up to 8 brand colors, font style, sales region, language,
// platform, and free-form custom settings.
export const BRAND_COLOR_MAX = 8

export function normalizeBrandGene(brand = {}) {
  const colors = Array.isArray(brand.brandColor) ? brand.brandColor : []
  const validColors = colors
    .filter((color) => typeof color === 'string')
    .map((color) => color.trim())
    .filter((color) => /^#[0-9a-fA-F]{6}$/.test(color))
    .slice(0, BRAND_COLOR_MAX)
  return {
    brandColor: validColors,
    fontStyle: typeof brand.fontStyle === 'string' ? brand.fontStyle.trim() : '',
    salesRegion: typeof brand.salesRegion === 'string' ? brand.salesRegion.trim() : '',
    language: typeof brand.language === 'string' ? brand.language.trim() : '',
    platform: typeof brand.platform === 'string' ? brand.platform.trim() : '',
    customSettings: typeof brand.customSettings === 'string' ? brand.customSettings.trim() : '',
  }
}

export function primaryColor(brand) {
  const colors = normalizeBrandGene(brand).brandColor
  return colors[0] ?? '#1F1F1F'
}

/** Brand guidance block injected into every generation prompt. */
export function brandPromptSection(brand) {
  const gene = normalizeBrandGene(brand)
  const parts = []
  if (gene.brandColor.length) {
    parts.push(`品牌主色（优先用于文字与点缀）：${gene.brandColor.join('、')}。`)
  }
  if (gene.fontStyle) parts.push(`字体风格：${gene.fontStyle}。`)
  if (gene.salesRegion) parts.push(`销售地区：${gene.salesRegion}（画面审美需符合该地区偏好）。`)
  if (gene.language) parts.push(`图内文字语言：${gene.language}。`)
  if (gene.platform) parts.push(`发布平台：${gene.platform}（遵守该平台的主图规范）。`)
  if (gene.customSettings) parts.push(`其他品牌要求：${gene.customSettings}。`)
  if (!parts.length) return ''
  return `\n\n品牌基因要求：\n- ${parts.join('\n- ')}`
}

/** Brand presets live in the profile-local store; this module only shapes them. */
export function brandPresetRecord(input) {
  const gene = normalizeBrandGene(input)
  return {
    name: String(input?.name ?? '').trim() || '未命名品牌',
    ...gene,
    updatedAt: Date.now(),
  }
}
