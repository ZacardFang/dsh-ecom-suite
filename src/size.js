// Output pixel size validation shared by the workbench API and agent tools.
// Mirrors the MiniMax-H3-Image size contract: "WxH", area 655,360–20,000,000
// pixels, aspect ratio within 1:3–3:1.
export function parsePixelSize(text) {
  const match = /^(\d{2,5})x(\d{2,5})$/i.exec(String(text ?? '').trim())
  if (!match) throw new Error('输出尺寸需形如 "1600x1600"（宽x高，单位为像素）。')
  const width = Number(match[1])
  const height = Number(match[2])
  if (width < 16 || height < 16) throw new Error('输出宽高像素过小（最小 16）。')
  return { width, height }
}

export function validatePixelSize(text) {
  const { width, height } = parsePixelSize(text)
  const area = width * height
  if (area < 655360 || area > 20000000) {
    throw new Error('输出尺寸面积需在 655,360–20,000,000 像素之间（当前 ' + area.toLocaleString() + '）。')
  }
  const ratio = Math.max(width, height) / Math.min(width, height)
  if (ratio > 3) throw new Error('输出宽高比需在 1:3–3:1 之间（当前 ' + ratio.toFixed(2) + ':1）。')
  return { width, height, area, ratio }
}

/** Compute the paired dimension when the ratio lock is on. */
export function linkedDimension(value, ratioText, lockWidth) {
  const match = /^(\d+)\s*:\s*(\d+)$/.exec(String(ratioText ?? '').trim())
  const rw = match ? Number(match[1]) : 1
  const rh = match ? Number(match[2]) : 1
  if (!Number.isFinite(Number(value)) || Number(value) <= 0) return ''
  const n = Number(value)
  if (lockWidth) return String(Math.max(1, Math.round((n * rh) / rw)))
  return String(Math.max(1, Math.round((n * rw) / rh)))
}

/** Validate an "X:Y" generation aspect ratio (allowed span 1:3–3:1). */
export function validateAspectRatio(text) {
  const match = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(String(text ?? ''))
  if (!match) throw new Error('生成比例格式需为「宽:高」，例如 1:1 或 5:7。')
  const a = Number(match[1])
  const b = Number(match[2])
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1) throw new Error('生成比例数值必须为正整数。')
  const ratio = Math.max(a, b) / Math.min(a, b)
  if (ratio > 3) throw new Error('生成比例需在 1:3–3:1 之间（当前 ' + a + ':' + b + '）。')
  return `${a}:${b}`
}
