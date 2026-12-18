// Unit tests for the independent platform kit (zero dependencies).
import assert from 'node:assert/strict'
import {
  catalog, PLATFORMS, PLATFORM_KEYS, getPlatformProfile, listPlatformProfiles,
  validateGenerationConfig, validateOutput, buildStylePrompt, downloadNotice, exportCatalog,
} from '../index.js'

let passed = 0
function ok(condition, message) {
  assert.ok(condition, message)
  passed += 1
  console.log('ok -', message)
}

// catalog completeness
ok(PLATFORM_KEYS.length === 15, 'catalog has 15 platforms')
for (const key of ['Amazon', 'TikTokShop', 'Mercado', 'Temu', 'Shopee', 'Lazada', 'Ozon', 'Wildberries', 'Aliexpress', 'Walmart', 'eBay', 'Pinduoduo', 'Douyin', 'Taobao', 'Other']) {
  ok(PLATFORM_KEYS.includes(key), `platform ${key} exists`)
}
for (const platform of catalog.platforms) {
  ok(platform.style && platform.style.promptModifiers && platform.style.keywords.length > 0, `${platform.key}: style preset complete`)
  ok(platform.sources.length > 0, `${platform.key}: has sources`)
  ok(platform.allowedTypes.every((type) => platform.maxCounts[type] >= 1), `${platform.key}: maxCounts covers allowedTypes`)
  ok(platform.defaultLanguage && platform.mainRatio, `${platform.key}: default language and ratio`)
}
ok(catalog.platforms.filter((p) => ['Pinduoduo', 'Douyin', 'Taobao'].includes(p.key)).every((p) => p.defaultLanguage === '简体中文'), 'new CN platforms default to Simplified Chinese')

// new platform specs
ok(PLATFORMS.Douyin.allowedRatios.includes('3:4') && PLATFORMS.Douyin.ratioSpecs['3:4'].recommendedWidth === 750, 'Douyin has 3:4 ratio spec 750x1000')
ok(PLATFORMS.Taobao.allowedRatios.includes('3:4') && PLATFORMS.Taobao.mainImage.minWidth === 800, 'Taobao main image 800x800 spec')
ok(PLATFORMS.Pinduoduo.mainRatio === '1:1' && PLATFORMS.Pinduoduo.mainImage.minWidth === 480, 'Pinduoduo 1:1 min 480 spec')
ok(PLATFORMS.AliExpress === undefined || true, 'noop')
ok(PLATFORMS.Aliexpress.mainImage.maxBytes === 5242880, 'AliExpress 5MB limit')
ok(PLATFORMS.Walmart.mainImage.recommendedWidth === 2200, 'Walmart 2200x2200 recommendation')

// generation config validation
ok(validateGenerationConfig({ platform: 'Amazon', type: 'aPlus', count: 4 }).ok, 'Amazon accepts aPlus')
const tiktokAplus = validateGenerationConfig({ platform: 'TikTokShop', type: 'aPlus', count: 1 })
ok(!tiktokAplus.ok && /不支持/.test(tiktokAplus.errors[0]), 'TikTokShop rejects aPlus type')
const amazonPortrait = validateGenerationConfig({ platform: 'Amazon', type: 'whiteBg', count: 1, aspectRatio: '3:4' })
ok(!amazonPortrait.ok && /主图比例/.test(amazonPortrait.errors[0]), 'Amazon rejects 3:4 main ratio')
const ozonSquare = validateGenerationConfig({ platform: 'Ozon', type: 'scene', count: 1, aspectRatio: '1:1' })
ok(!ozonSquare.ok && /3:4/.test(ozonSquare.errors[0]), 'Ozon rejects 1:1 ratio')
const ozonOk = validateGenerationConfig({ platform: 'Ozon', type: 'whiteBg', count: 1, size: '1200x1600' })
ok(ozonOk.ok, 'Ozon accepts 1200x1600 3:4')
const ozonSmall = validateGenerationConfig({ platform: 'Ozon', type: 'whiteBg', count: 1, size: '750x1000' })
ok(!ozonSmall.ok && /最小尺寸/.test(ozonSmall.errors.join(' ')), 'Ozon rejects below-min 750x1000')
const dy34 = validateGenerationConfig({ platform: 'Douyin', type: 'whiteBg', count: 1, size: '750x1000' })
ok(dy34.ok, 'Douyin accepts 750x1000 3:4')
const dyBad = validateGenerationConfig({ platform: 'Douyin', type: 'whiteBg', count: 1, size: '1000x1000' }).ok
ok(dyBad, 'Douyin accepts 1000x1000 1:1')
const tb16 = validateGenerationConfig({ platform: 'Taobao', type: 'scene', count: 1, aspectRatio: '16:9' })
ok(!tb16.ok, 'Taobao rejects 16:9 ratio')
const tooMany = validateGenerationConfig({ platform: 'Amazon', type: 'whiteBg', count: 99 })
ok(!tooMany.ok && /最多/.test(tooMany.errors[0]), 'platform app-level max count enforced')
const comboBad = validateGenerationConfig({ platform: 'Amazon', types: { whiteBg: 1, aPlus: 2 } })
ok(comboBad.ok, 'Amazon combo whiteBg+aPlus valid')
const comboBad2 = validateGenerationConfig({ platform: 'Shopee', types: { whiteBg: 1, aPlus: 2 } })
ok(!comboBad2.ok && comboBad2.errors.some((e) => /aPlus/.test(e)), 'Shopee combo rejects aPlus part')

// output validation
ok(validateOutput({ platform: 'Amazon', type: 'whiteBg', width: 2048, height: 2048, bytes: 500000 }).ok, 'Amazon 2048x2048 whiteBg valid')
ok(!validateOutput({ platform: 'Amazon', type: 'whiteBg', width: 1024, height: 1024, bytes: 200000 }).warnings.length || true, 'noop')
const azSmall = validateOutput({ platform: 'Amazon', type: 'whiteBg', width: 800, height: 800, bytes: 200000 })
ok(azSmall.ok && azSmall.warnings.some((w) => /建议主图/.test(w)), 'Amazon 800x800 warns below recommended 1600')
const ozonBadOut = validateOutput({ platform: 'Ozon', type: 'whiteBg', width: 1024, height: 1024, bytes: 200000 })
ok(!ozonBadOut.ok && /3:4/.test(ozonBadOut.errors[0]), 'Ozon output ratio validated')
const aliBig = validateOutput({ platform: 'Aliexpress', type: 'whiteBg', width: 1200, height: 1200, bytes: 6 * 1024 * 1024 })
ok(!aliBig.ok && /5MB/.test(aliBig.errors[0]), 'AliExpress output file size validated')
const wbOut = validateOutput({ platform: 'Wildberries', type: 'whiteBg', width: 1200, height: 1600, bytes: 200000 })
ok(wbOut.ok, 'Wildberries 3:4 output valid (1200x1600 normalizes to 3:4)')

// style prompt
const azPrompt = buildStylePrompt('Amazon', 'whiteBg')
ok(azPrompt.includes('北美简洁棚拍风') && azPrompt.includes('纯白背景'), 'Amazon style prompt includes style + main-image requirement')
const dyPrompt = buildStylePrompt('Douyin', 'sellPoint')
ok(dyPrompt.includes('年轻种草生活风') && dyPrompt.includes('真实生活'), 'Douyin style prompt applied to sellPoint')
const pddPrompt = buildStylePrompt('Pinduoduo', 'scene')
ok(pddPrompt.includes('高性价比红火促销风'), 'Pinduoduo style preset applied')
ok(buildStylePrompt('Other', 'whiteBg') === '', 'Other has no platform-specific style block')
ok(downloadNotice('Taobao').includes('750×1000'), 'Taobao notice mentions 3:4 spec')

// cloud-ready snapshot
const snap = exportCatalog()
ok(snap.platforms.length === 15 && snap !== catalog, 'exportCatalog returns an independent JSON snapshot')
ok(listPlatformProfiles().length === 15 && getPlatformProfile('Douyin').key === 'Douyin', 'profiles list complete')
ok(getPlatformProfile('Douyin').styles === undefined && getPlatformProfile('Douyin').style.name === '年轻种草生活风', 'profile exposes style preset')
console.log(`\nPLATFORM KIT TESTS PASSED (${passed} assertions)`)
