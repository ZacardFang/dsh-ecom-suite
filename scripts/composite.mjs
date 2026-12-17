// Deterministic L3 compositor: rasterize layout overlays (real text, brand
// colors, dimension annotations) onto generated images with sharp.
// Runs as a subprocess: `node composite.mjs` with stdin carrying one JSON job:
//   { source?: string, out: string, width: number, height: number,
//     fit?: 'cover'|'contain'|'fill',
//     background?: string, texts?: [{text, xPct, yPct, size, color, weight,
//       align?, baseline?, lineHeight?}], rounded?: number }
// Responds with `ok {json}` on success or `err {message}` on failure.
import { createRequire } from 'node:module'
import { stdin } from 'node:process'
import { promises as fs } from 'node:fs'

const require = createRequire(import.meta.url)

function fail(message) {
  process.stdout.write(`err ${JSON.stringify({ message: String(message) })}\n`)
  process.exit(1)
}

let raw = ''
stdin.setEncoding('utf8')
stdin.on('data', (chunk) => {
  raw += chunk
})
stdin.on('end', () => {
  let job
  try {
    job = JSON.parse(raw)
  } catch (error) {
    return fail(`invalid job JSON: ${error.message}`)
  }
  run(job).then(
    () => process.stdout.write(`ok ${JSON.stringify({ out: job.out })}\n`),
    (error) => fail(error?.message ?? error),
  )
})

function esc(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function bandsSvg(items, width, height) {
  const parts = []
  for (const item of items ?? []) {
    const w = (Number(item.wPct) / 100) * width
    const h = (Number(item.hPct) / 100) * height
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 2 || h < 2) continue
    const x = (Number(item.xPct) / 100) * width
    const y = (Number(item.yPct) / 100) * height
    const fill = esc(item.fill ?? '#FFFFFF')
    const opacity = Math.max(0, Math.min(1, Number(item.opacity ?? 0.72)))
    const radius = Math.min(w, h) * (Number(item.radiusPct ?? 8) / 100)
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ` +
        `rx="${radius.toFixed(1)}" fill="${fill}" fill-opacity="${opacity}"/>`,
    )
  }
  return parts.join('\n')
}

function imagesSvg(items, width, height) {
  const parts = []
  for (const item of items ?? []) {
    const w = (Number(item.wPct) / 100) * width
    const h = (Number(item.hPct) / 100) * height
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 2 || h < 2) continue
    parts.push(
      `<image x="${((Number(item.xPct) / 100) * width).toFixed(1)}" ` +
        `y="${((Number(item.yPct) / 100) * height).toFixed(1)}" ` +
        `width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="${item.fit ?? 'xMidYMid meet'}" ` +
        `href="${esc(item.href ?? '')}"/>`,
    )
  }
  return parts.join('\n')
}

function linesSvg(items, width, height) {
  const parts = []
  for (const item of items ?? []) {
    const x1 = (Number(item.x1Pct) / 100) * width
    const y1 = (Number(item.y1Pct) / 100) * height
    const x2 = (Number(item.x2Pct) / 100) * width
    const y2 = (Number(item.y2Pct) / 100) * height
    const color = esc(item.color ?? '#111111')
    const strokeWidth = Math.max(1, Number(item.strokeWidth) || 3)
    const dash = item.dashed ? ` stroke-dasharray="${strokeWidth * 3} ${strokeWidth * 2}"` : ''
    parts.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" ` +
        `stroke="${color}" stroke-width="${strokeWidth}"${dash} stroke-linecap="round"/>`,
    )
    if (item.label) {
      const size = Math.max(10, Number(item.labelSize) || Math.round(width / 40))
      const midX = (x1 + x2) / 2
      const midY = (y1 + y2) / 2
      const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1)
      const offset = size * 0.85
      const labelY = horizontal ? midY - offset : midY
      const labelAnchor = horizontal ? 'middle' : midX <= width / 2 ? 'end' : 'start'
      const labelX = horizontal ? midX : midX + (midX <= width / 2 ? -offset : offset)
      parts.push(
        `<text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" font-size="${size}" fill="${color}" ` +
          `text-anchor="${labelAnchor}" dominant-baseline="middle" ` +
          `font-family="${esc(item.fontFamily ?? 'PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, sans-serif')}">${esc(item.label)}</text>`,
      )
    }
  }
  return parts.join('\n')
}

function textSvg(items, width, height) {
  const parts = []
  for (const item of items ?? []) {
    const x = (Number(item.xPct) / 100) * width
    const y = (Number(item.yPct) / 100) * height
    const size = Math.max(8, Number(item.size) || 32)
    const weight = item.weight === 'bold' ? '700' : '400'
    const align = item.align === 'center' ? 'middle' : item.align === 'right' ? 'end' : 'start'
    const baseline = item.baseline ?? 'middle'
    const family = esc(item.fontFamily ?? 'PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, sans-serif')
    const color = esc(item.color ?? '#111111')
    const lh = Number(item.lineHeight) || Math.round(size * 1.25)
    const lines = String(item.text ?? '').split('\n')
    lines.forEach((line, index) => {
      const offset = lines.length > 1 ? (index - (lines.length - 1) / 2) * lh : 0
      parts.push(
        `<text x="${x.toFixed(1)}" y="${(y + offset).toFixed(1)}" font-size="${size}" ` +
          `font-weight="${weight}" fill="${color}" text-anchor="${align}" dominant-baseline="${baseline}" ` +
          `font-family="${family}">${esc(line)}</text>`,
      )
    })
  }
  return parts.join('\n')
}

async function run(job) {
  const sharp = require('sharp')
  for (const item of job.images ?? []) {
    if (!item.href && item.path) {
      const bytes = await fs.readFile(item.path)
      const mediaType = /\.(png)$/i.test(item.path) ? 'image/png' : 'image/jpeg'
      item.href = `data:${mediaType};base64,${bytes.toString('base64')}`
    }
  }
  const width = Math.round(Number(job.width))
  const height = Math.round(Number(job.height))
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 16 || height < 16) {
    throw new Error('width/height must be at least 16 px')
  }
  const fit = job.fit ?? 'cover'
  let pipeline = job.source
    ? sharp(job.source).resize(width, height, { fit, withoutEnlargement: false })
    : sharp({
        create: {
          width,
          height,
          channels: 3,
          background: job.background ?? { r: 255, g: 255, b: 255 },
        },
      })
  const overlayParts = [
    bandsSvg(job.bands, width, height),
    imagesSvg(job.images, width, height),
    linesSvg(job.lines, width, height),
    textSvg(job.texts, width, height),
  ].filter(Boolean).join('\n')
  if (overlayParts) {
    pipeline = pipeline.composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${overlayParts}</svg>`,
        ),
        top: 0,
        left: 0,
      },
    ])
  }
  await pipeline.jpeg({ quality: 92 }).toFile(job.out)
}
