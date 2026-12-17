// Product link parsing: extracts the product title, images, and bullet text
// from a marketplace listing so the user does not have to download and upload
// every photo. Parsing is best-effort: a failure degrades to manual upload
// instead of blocking the workflow.
const PLATFORM_PATTERNS = [
  { key: 'Amazon', hosts: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.co.jp', 'amazon.com.au', 'amazon.ca', 'amazon.es', 'amazon.it', 'amazon.fr', 'amazon.in', 'amazon.sg', 'amazon.ae', 'amazon.sa', 'amazon.com.mx', 'amazon.com.br'] },
  { key: 'TikTokShop', hosts: ['tiktok.com', 'shop.tiktok.com'] },
  { key: 'Shopee', hosts: ['shopee.com', 'shopee.sg', 'shopee.my', 'shopee.ph', 'shopee.id', 'shopee.th', 'shopee.vn', 'shopee.tw', 'shopee.br', 'shopee.co.id'] },
  { key: 'Etsy', hosts: ['etsy.com'] },
]

export function detectPlatform(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
    for (const entry of PLATFORM_PATTERNS) {
      if (entry.hosts.some((candidate) => host === candidate || host.endsWith(`.${candidate}`))) {
        return entry.key
      }
    }
    return 'Other'
  } catch {
    return null
  }
}

export async function parseProductLink({ url, signal, fetchImpl = fetch }) {
  const platform = detectPlatform(url)
  if (!platform) {
    return { ok: false, reason: 'Unsupported or invalid product URL.', platform: null }
  }
  let response
  try {
    response = await fetchImpl(url, {
      signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    })
  } catch (error) {
    return { ok: false, reason: `Request failed: ${error?.message ?? error}`, platform }
  }
  if (!response.ok) {
    return { ok: false, reason: `HTTP ${response.status} while loading the listing`, platform }
  }
  const html = await response.text()
  const parsed = extractFromHtml(html, url)
  if (!parsed.title && !parsed.images.length) {
    return {
      ok: false,
      reason: 'The listing page did not expose a title or product images (the marketplace may require a sign-in).',
      platform,
    }
  }
  return { ok: true, platform, ...parsed }
}

function extractFromHtml(html, baseUrl) {
  const title =
    firstMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
    firstMatch(html, /<title[^>]*>([\s\S]{0,300}?)<\/title>/i) ??
    ''
  const description =
    firstMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ?? ''
  const images = []
  const seen = new Set()
  for (const match of html.matchAll(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi)) {
    pushImage(images, seen, match[1], baseUrl)
  }
  for (const match of html.matchAll(/"(?:hiRes|large|mainUrl|main_url|imgUrl|imageUrl)"\s*:\s*"(https?:[^"]+)"/g)) {
    pushImage(images, seen, match[1], baseUrl)
  }
  for (const match of html.matchAll(/\\"(?:hiRes|large|mainUrl|imgUrl)\\"\s*:\s*\\"(https?:[^\\"]+)\\"/g)) {
    pushImage(images, seen, match[1].replace(/\\\//g, '/'), baseUrl)
  }
  for (const match of html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)) {
    if (/sprite|icon|logo|avatar|placeholder/i.test(match[1])) continue
    pushImage(images, seen, match[1], baseUrl)
  }
  const bullets = []
  for (const match of html.matchAll(/<li[^>]*>([\s\S]{0,400}?)<\/li>/gi)) {
    const text = stripTags(match[1]).trim()
    if (text.length >= 20 && text.length <= 400) bullets.push(text)
    if (bullets.length >= 8) break
  }
  return {
    title: decodeEntities(title).trim(),
    description: decodeEntities(description).trim(),
    images: images.slice(0, 16),
    bullets: bullets.map((bullet) => decodeEntities(bullet)),
  }
}

function pushImage(list, seen, raw, baseUrl) {
  if (!raw) return
  let value = raw.trim()
  if (value.startsWith('//')) value = `https:${value}`
  if (!/^https?:\/\//i.test(value)) {
    try {
      value = new URL(value, baseUrl).toString()
    } catch {
      return
    }
  }
  value = value.split('?')[0]
  if (!/\.(jpe?g|png|webp)$/i.test(value)) return
  if (seen.has(value)) return
  seen.add(value)
  list.push(value)
}

function firstMatch(text, pattern) {
  const match = pattern.exec(text)
  return match ? match[1] : null
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

function decodeEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
}
