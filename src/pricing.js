// Estimated generation cost in CNY using MiniMax's official per-image
// reference table (pricing/overview: 单张生成费用参考). Actual billing is by
// tokens (text input / image input / image output) and may differ; this is an
// estimate for the user's confirmation step only.
//
// Source values (standard MiniMax-H3-Image / Highspeed):
//   text-to-image (no reference): 1K / 2K / 4K
//   image edit with 1 reference : 1K / 2K / 4K
//   image edit with 3 references: 1K / 2K / 4K
// Our pipeline always sends at least one reference photo (image edit).
export const MINIMAX_PRICING = {
  'MiniMax-H3-Image': {
    label: '标准版',
    edit1: { '1K': 0.1744, '2K': 0.1747, '4K': 0.2404 },
    edit3: { '1K': 0.2346, '2K': 0.2746, '4K': 0.2605 },
    t2i: { '1K': 0.143, '2K': 0.1531, '4K': 0.2261 },
  },
  'MiniMax-H3-Image-Highspeed': {
    label: '极速版',
    edit1: { '1K': 0.2978, '2K': 0.3011, '4K': 0.4499 },
    edit3: { '1K': 0.3982, '2K': 0.4003, '4K': 0.5073 },
    t2i: { '1K': 0.2319, '2K': 0.238, '4K': 0.4275 },
  },
}

export const PRICING_NOTE =
  '参考价来自 MiniMax 官方定价页「单张生成费用参考」（标准版/极速版，含 4K 限时 5 折）；实际按 token 计费，以账单为准。'

/** Derive the 1K/2K/4K bucket from an explicit pixel size (area). */
export function bucketFromSize(sizeText) {
  const match = /^(\d{2,5})x(\d{2,5})$/i.exec(String(sizeText ?? '').trim())
  if (!match) return null
  const area = Number(match[1]) * Number(match[2])
  if (area <= 1500000) return '1K'
  if (area <= 4500000) return '2K'
  return '4K'
}

export function estimateUnitCost({ model, refCount = 1, area = '2K', size } = {}) {
  const table = MINIMAX_PRICING[model]
  if (!table) return null
  const bucket = size ? (bucketFromSize(size) ?? '2K') : (['1K', '2K', '4K'].includes(area) ? area : '2K')
  // Official reference rows exist for 1 and 3 reference images; with 2+ images
  // we conservatively use the 3-reference row.
  const tier = refCount >= 3 ? table.edit3 : refCount === 2 ? table.edit3 : table.edit1
  const cny = tier[bucket]
  return Number.isFinite(cny) ? cny : null
}

export function estimateTaskCost({ model, refCount, items }) {
  let total = 0
  let known = true
  const details = []
  for (const item of items ?? []) {
    const unit = estimateUnitCost({ model, refCount, area: item.area ?? '2K', size: item.size })
    if (unit === null) {
      known = false
      continue
    }
    total += unit
    details.push({ unit, area: item.area ?? '2K', size: item.size ?? null })
  }
  return {
    cny: Math.round(total * 100) / 100,
    images: items?.length ?? 0,
    known,
    note: known ? PRICING_NOTE : '当前模型未在参考价表中，无法估算；' + PRICING_NOTE,
  }
}
