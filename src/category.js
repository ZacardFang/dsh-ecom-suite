// Suite category recognition (LinkFox suiteCategory parity):
// recognize the platform's level-1 category from 1-3 product images, with a
// text fallback and manual override. Categories differ per platform, matching
// the competitor's behavior (an office chair is Home & Living on Shopee and
// Furniture on Ozon).
//
// Vision runs through DSH's llm service (an auxiliary model call, not an
// agent turn) so any DSH-configured model declaring image input can be used.
import { saveImageSourceAsAttachment, streamTextWithRoutes } from './llm-routes.js'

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
  Pinduoduo: ['家居日用', '服饰箱包', '食品生鲜', '美妆个护', '数码电器', '母婴玩具', '运动户外', '汽车用品', '家纺家装', '珠宝配饰'],
  Douyin: ['服饰内衣', '美妆护肤', '食品饮料', '家居日用', '数码家电', '母婴玩具', '运动户外', '汽车用品', '珠宝文玩', '生鲜'],
  Taobao: ['女装/男装', '鞋靴/箱包', '美妆/洗护', '家居/家装', '数码/家电', '食品/生鲜', '母婴/玩具', '运动/户外', '珠宝/配饰', '汽车/用品'],
  Other: ['Home & Living', 'Electronics', 'Fashion', 'Beauty', 'Sports', 'Automotive'],
}

/** Chinese display labels aligned index-by-index with CATEGORY_SEEDS. */
export const CATEGORY_ZH = {
  Amazon: ['手机及配件', '电子产品', '电脑', '家居与厨房', '工具与家装', '运动与户外', '汽车用品', '美妆与个护', '健康与家居', '宠物用品', '玩具与游戏', '母婴用品', '办公用品', '艺术手工艺与缝纫', '图书', '服饰鞋包与珠宝', '工业与科研'],
  Ozon: ['电子产品', '家居与花园', '美妆与健康', '服装鞋履与配饰', '儿童用品', '运动与休闲', '汽车用品', '宠物用品', '家装与园艺', '食品'],
  Shopee: ['家居生活', '电子产品', '时尚', '美妆与个护', '运动与户外', '母婴用品', '汽车用品', '手机与配件', '男装', '女装'],
  TikTokShop: ['电子产品', '家居用品', '美妆与个护', '运动与户外', '服饰与配饰', '母婴用品'],
  Temu: ['家居改造', '电子产品', '时尚', '美妆与健康', '运动与户外', '办公与学习'],
  Walmart: ['家居与厨房', '电子产品', '汽车用品', '运动与户外', '美妆', '健康与保健', '玩具', '母婴用品'],
  Mercado: ['电子产品', '家居', '时尚', '美妆', '运动', '宠物用品', '婴儿用品', '工具'],
  Aliexpress: ['家居改造', '电子产品', '时尚', '美妆与健康', '运动', '汽车用品'],
  Lazada: ['家居生活', '电子产品', '时尚', '美妆', '运动与户外', '手机与配件'],
  Wildberries: ['电子产品', '家居', '服装', '鞋类', '美妆个护', '运动', '儿童用品'],
  eBay: ['家居与园艺', '电子产品', '服装', '健康与美妆', '运动', '收藏品'],
  Pinduoduo: ['家居日用', '服饰箱包', '食品生鲜', '美妆个护', '数码电器', '母婴玩具', '运动户外', '汽车用品', '家纺家装', '珠宝配饰'],
  Douyin: ['服饰内衣', '美妆护肤', '食品饮料', '家居日用', '数码家电', '母婴玩具', '运动户外', '汽车用品', '珠宝文玩', '生鲜'],
  Taobao: ['女装/男装', '鞋靴/箱包', '美妆/洗护', '家居/家装', '数码/家电', '食品/生鲜', '母婴/玩具', '运动/户外', '珠宝/配饰', '汽车/用品'],
  Other: ['家居生活', '电子产品', '时尚', '美妆', '运动', '汽车用品'],
}

/** Platform level-1 categories with Chinese display labels for the workbench dropdown. */
export function categoryChoices(platform) {
  const names = candidatesFor(platform)
  const labels = CATEGORY_ZH[platform] ?? []
  return names.map((name, index) => ({ value: name, label: labels[index] ?? name }))
}

function candidatesForSafe(platform) {
  return CATEGORY_SEEDS[platform] ?? CATEGORY_SEEDS.Other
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
  llm,
  attachments,
  routes,
  platform,
  images = [],
  productInfo = '',
  signal,
}) {
  const candidates = candidatesFor(platform)
  if (!images.length) {
    return { ok: false, reason: 'No product image available for recognition.', candidates }
  }
  try {
    const refs = []
    for (let index = 0; index < images.length; index += 1) {
      refs.push(await saveImageSourceAsAttachment(attachments, images[index], `category-${index + 1}`))
    }
    const prompt = [
      `目标平台：${platform}`,
      `候选一级类目：${candidates.join(' | ')}`,
      productInfo ? `商品信息：${productInfo.slice(0, 600)}` : '',
      '请结合参考图，从候选类目中选择最贴切的一项。',
    ]
      .filter(Boolean)
      .join('\n')
    const result = await streamTextWithRoutes({
      llm,
      routes,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          ...refs.map((attachment) => ({ type: 'image', attachment })),
        ],
      }],
      system: RECOGNIZE_SYSTEM,
      temperature: 0.2,
      maxTokens: 500,
      signal,
      label: 'Category recognition',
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
  } catch (error) {
    return { ok: false, reason: String(error?.message ?? error), candidates }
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
