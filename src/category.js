// Suite category recognition (LinkFox suiteCategory parity):
// recognize the platform's level-1 category from 1-3 product images, with a
// text fallback and manual override. Categories differ per platform, matching
// the competitor's behavior (an office chair is Home & Living on Shopee and
// Furniture on Ozon).
import { minimaxChat, resolveVisionKey } from './minimax-chat.js'

/** Seed level-1 categories per platform (subset; users can override). */
export const CATEGORY_SEEDS = {
  Amazon: [
    'Cell Phones & Accessories', 'Electronics', 'Computers', 'Home & Kitchen',
    'Tools & Home Improvement', 'Sports & Outdoors', 'Automotive', 'Beauty & Personal Care',
    'Health & Household', 'Pet Supplies', 'Toys & Games', 'Baby', 'Office Products',
    'Arts, Crafts & Sewing', 'Books', 'Clothing, Shoes & Jewelry', 'Industrial & Scientific',
  ],
  Ozon: [
    'Электроника', 'Дом и сад', 'Красота и здоровье', 'Одежда, обувь и аксессуары',
    'Детские товары', 'Спорт и отдых', 'Автотовары', 'Товары для животных',
    'Для ремонта и дачи', 'Продукты',
  ],
  Shopee: [
    'Home & Living', 'Electronics', 'Fashion', 'Beauty & Personal Care', 'Sports & Outdoors',
    'Baby & Maternity', 'Automotive', 'Mobile & Gadgets', "Men's Wear", "Women's Wear",
  ],
  TikTokShop: ['Electronics', 'Home Supplies', 'Beauty & Personal Care', 'Sports & Outdoors', 'Apparel & Accessories', 'Mother & Baby'],
  Temu: ['Home Improvement', 'Electronics', 'Fashion', 'Beauty & Health', 'Sports & Outdoors', 'Office & School'],
  Walmart: ['Home & Kitchen', 'Electronics', 'Automotive', 'Sports & Outdoors', 'Beauty', 'Health & Wellness', 'Toys', 'Baby'],
  Mercado: ['Electrónica', 'Hogar', 'Moda', 'Belleza', 'Deportes', 'Mascotas', 'Bebé', 'Herramientas'],
  Aliexpress: ['Home Improvement', 'Electronics', 'Fashion', 'Beauty & Health', 'Sports', 'Automotive'],
  Lazada: ['Home & Living', 'Electronics', 'Fashion', 'Beauty', 'Sports & Outdoors', 'Mobiles & Gadgets'],
  Wildberries: ['Электроника', 'Дом', 'Одежда', 'Обувь', 'Косметика', 'Спорт', 'Детские товары'],
  eBay: ['Home & Garden', 'Electronics', 'Clothing', 'Health & Beauty', 'Sports', 'Collectibles'],
  Other: ['Home & Living', 'Electronics', 'Fashion', 'Beauty', 'Sports', 'Automotive'],
}

const RECOGNIZE_SYSTEM = [
  '你是跨境电商类目识别助手。根据商品图片判断它在目标平台的一级类目。',
  '只能从给定的候选类目列表中选择一个，输出最贴切的一项。',
  '输出严格 JSON：{"categoryId":string,"name":string,"confidence":number,"reason":string}。',
  'categoryId 使用候选列表里的名称本身作为稳定标识；confidence 为 0-1；reason 不超过 30 字。',
  '若无法判断，输出 {"categoryId":"","name":"","confidence":0,"reason":"..."}。纯 JSON，不要多余文本。',
].join('\n')

export function candidatesFor(platform) {
  return CATEGORY_SEEDS[platform] ?? CATEGORY_SEEDS.Other
}

export async function recognizeCategory({
  credentials,
  env,
  baseUrl,
  model,
  platform,
  images = [],
  productInfo = '',
  signal,
}) {
  const candidates = candidatesFor(platform)
  const apiKey = await resolveVisionKey({ credentials, env })
  if (!apiKey) {
    return {
      ok: false,
      reason: 'MiniMax API key is missing; set MINIMAX_API_KEY to enable vision-based category recognition.',
      candidates,
    }
  }
  if (!images.length) {
    return { ok: false, reason: 'No product image available for recognition.', candidates }
  }
  const prompt = [
    `目标平台：${platform}`,
    `候选一级类目：${candidates.join(' | ')}`,
    productInfo ? `商品信息：${productInfo.slice(0, 600)}` : '',
    '请从候选类目中选择最贴切的一项。',
  ]
    .filter(Boolean)
    .join('\n')
  const result = await minimaxChat({
    baseUrl,
    apiKey,
    model,
    prompt,
    images,
    maxTokens: 500,
    signal,
  })
  const parsed = parseCategory(result.text)
  if (!parsed?.categoryId || !candidates.includes(parsed.categoryId)) {
    return {
      ok: false,
      reason: parsed?.reason ?? 'Model did not return a listed category.',
      candidates,
      raw: result.text.slice(0, 200),
    }
  }
  return {
    ok: true,
    categoryId: parsed.categoryId,
    name: parsed.name || parsed.categoryId,
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
    reason: parsed.reason ?? '',
    candidates,
  }
}

function parseCategory(text) {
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
