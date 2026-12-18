// Layout materials (LinkFox layout-material parity): a user uploads a layout
// reference image, the plugin extracts a reusable "layout term" (a text
// description of the composition), and later generations reuse that term.
// Materials are grouped by kind: 'point' (selling-point / A+ layouts) and
// 'size' (size-chart layouts), matching the competitor's separate pools.
import { saveImageSourceAsAttachment, streamTextWithRoutes } from './llm-routes.js'

export const MATERIAL_KINDS = {
  point: { type: 10, label: 'A+/卖点排版' },
  size: { type: 13, label: '尺寸图排版' },
}

const EXTRACT_SYSTEM = [
  '你是电商排版分析师。根据参考排版图，提取可复用的排版描述（排版词）。',
  '输出严格 JSON：{"layoutTerm":string,"orientation":string,"structure":string}。',
  'layoutTerm：用 1-2 句话描述该排版的构图与文字层级（如：标题居中偏上，副标题居中，底部留白）；',
  'orientation：横版/竖版/方形；structure：主要元素与相对位置。',
  '只描述排版，不描述商品；纯 JSON，不要多余文本。',
].join('\n')

/** Built-in system layouts, usable without any upload. */
export const SYSTEM_LAYOUTS = [
  {
    id: 'sys-point-centered',
    kind: 'point',
    name: '居中标题版',
    source: 'SYSTEM',
    layoutTerm: '商品居中，标题位于画面上方居中，副标题在下方，字号大、留白充足。',
    orientation: 'square',
    structure: '标题在上，商品居中，底部留白',
  },
  {
    id: 'sys-point-banner',
    kind: 'point',
    name: '色块横幅版',
    source: 'SYSTEM',
    layoutTerm: '顶部为品牌色横幅，标题置于横幅内居中，商品在下方偏右。',
    orientation: 'square',
    structure: '顶部色块横幅，商品居中偏下',
  },
  {
    id: 'sys-point-corner',
    kind: 'point',
    name: '角标标签版',
    source: 'SYSTEM',
    layoutTerm: '商品偏左放置，右侧为竖排文字块，标题与说明左对齐。',
    orientation: 'square',
    structure: '左侧商品，右侧文字块',
  },
  {
    id: 'sys-point-split',
    kind: 'point',
    name: '上下分割版',
    source: 'SYSTEM',
    layoutTerm: '画面上下分割，上半部为标题文案区，下半部为商品展示区。',
    orientation: 'square',
    structure: '上文案下商品',
  },
  {
    id: 'sys-size-simple',
    kind: 'size',
    name: '单品尺寸版',
    source: 'SYSTEM',
    layoutTerm: '单品居中，宽度标注线在下方，高度标注线在左侧，标题在顶部。',
    orientation: 'square',
    structure: '单品居中，宽标注在下，高标注在左',
  },
  {
    id: 'sys-size-multi',
    kind: 'size',
    name: '多规格对比版',
    source: 'SYSTEM',
    layoutTerm: '多个规格并排展示，每个规格下方标注各自尺寸，标题在顶部。',
    orientation: 'square',
    structure: '并排多商品，各自带标注',
  },
]

export function listSystemLayouts(kind) {
  return kind ? SYSTEM_LAYOUTS.filter((layout) => layout.kind === kind) : [...SYSTEM_LAYOUTS]
}

export function orientationOf(url) {
  // Layout orientation is decided from the image width/height by the caller.
  return url?.width >= url?.height ? 'landscape' : 'portrait'
}

/**
 * Extract a layout term from an uploaded reference image using the vision
 * slot. The analysis is asynchronous in the competitor; here it completes
 * before the material is usable so a later generation never waits on it.
 */
export async function extractLayoutTerm({ llm, attachments, routes, image, signal }) {
  try {
    const attachment = await saveImageSourceAsAttachment(attachments, image, 'layout-reference')
    const result = await streamTextWithRoutes({
      llm,
      routes,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: '请分析这张排版参考图，提取可复用的排版描述。' },
          { type: 'image', attachment },
        ],
      }],
      system: EXTRACT_SYSTEM,
      temperature: 0.2,
      maxTokens: 600,
      signal,
      label: 'Layout analysis',
    })
    const parsed = parseJson(result.text)
    if (!parsed?.layoutTerm) {
      return { ok: false, reason: 'Layout analysis returned no usable description.', raw: result.text.slice(0, 200) }
    }
    return {
      ok: true,
      layoutTerm: String(parsed.layoutTerm).trim(),
      orientation: typeof parsed.orientation === 'string' ? parsed.orientation.trim() : '',
      structure: typeof parsed.structure === 'string' ? parsed.structure.trim() : '',
    }
  } catch (error) {
    return { ok: false, reason: String(error?.message ?? error) }
  }
}

function parseJson(text) {
  const cleaned = String(text ?? '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return null
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    return null
  }
}

/** Layout guidance injected into a generation prompt. */
export function layoutPromptSection(layout) {
  if (!layout) return ''
  const term = layout.layoutTerm ?? ''
  if (!term) return ''
  return `\n\n排版要求（严格遵循）：\n- ${term}${layout.structure ? `\n- 元素结构：${layout.structure}` : ''}`
}
