// Platform profiles: default language, canvas ratios, available image groups,
// and the download notice shown before exporting. One task targets exactly one
// platform (LinkFox parity). "Other" is the custom platform slot.
export const PLATFORMS = {
  Amazon: {
    label: 'Amazon',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: true,
    detailGroup: false,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'sizeChart', 'aPlus'],
    downloadNotice: 'Amazon main image: pure white background, product ≥85% of frame; 1:1 recommended, ≥1600px for zoom.',
  },
  TikTokShop: {
    label: 'TikTok Shop',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'TikTok Shop: 1:1 ≥800px; keep text minimal on the first five gallery images.',
  },
  Mercado: {
    label: 'Mercado (美客多)',
    defaultLanguage: 'Español',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Mercado Libre: white-background main image required; listings follow MX/BR pixel specs.',
  },
  Temu: {
    label: 'Temu',
    defaultLanguage: 'English',
    mainRatio: '3:4',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Temu: 3:4 gallery (800×1066 min, 1350×1800 recommended); avoid borders and watermarks.',
  },
  Shopee: {
    label: 'Shopee',
    defaultLanguage: 'Bahasa Indonesia',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Shopee: 1:1 ≥1024px; localized-language selling-point images perform best.',
  },
  Lazada: {
    label: 'Lazada',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Lazada: 1:1 ≥500px; main image white background.',
  },
  Ozon: {
    label: 'Ozon',
    defaultLanguage: 'Русский',
    mainRatio: '3:4',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Ozon: 3:4 canvas (700×933 min, 1200×1600 recommended); Russian-language卖点图 shown in this layout.',
  },
  Wildberries: {
    label: 'Wildberries',
    defaultLanguage: 'Русский',
    mainRatio: '3:4',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Wildberries: strict 3:4 (900×1200 standard); Russian text overlays common.',
  },
  Aliexpress: {
    label: 'AliExpress',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'AliExpress: 1:1 ≥800px; white-background main image.',
  },
  Walmart: {
    label: 'Walmart (沃尔玛)',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Walmart: 1:1 2000×2000 recommended; white background #FFFFFF mandatory for main image.',
  },
  eBay: {
    label: 'eBay',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'eBay: images ≥1600px on the long side for zoom; no borders or placeholder art.',
  },
  Other: {
    label: '其他自定义',
    defaultLanguage: 'English',
    mainRatio: '1:1',
    aPlus: false,
    detailGroup: true,
    types: ['whiteBg', 'sellPoint', 'scene', 'closeUp', 'closeUpWhite', 'detail'],
    downloadNotice: 'Custom platform: configure language and sizes per the target marketplace.',
  },
}

export const PLATFORM_KEYS = Object.keys(PLATFORMS)

/** 'detail' maps to the scene/sell-point family on non-Amazon detail groups. */
export function resolveTypeForPlatform(type, platformKey) {
  const platform = PLATFORMS[platformKey] ?? PLATFORMS.Other
  if (type === 'detail') return platform.aPlus ? 'aPlus' : 'sellPoint'
  return type
}
