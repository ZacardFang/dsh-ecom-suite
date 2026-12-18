# @zacardfang/ecom-suite-platform-kit

独立的电商平台规范库、视觉风格预设与校验器。**零运行时依赖、纯数据 + 纯函数**，已从 DSH 插件业务代码中解耦，可整体迁移到云端函数/HTTP 服务，供 DSH 插件、工作台、其他端共同消费。

## 目录

```
platform-kit/
├─ data/platforms.json          # 唯一数据源：15 个平台的官方规范、风格预设、来源
├─ schema/platform.schema.json  # 数据结构 JSON Schema（供云端校验/发布）
├─ index.js                     # 查询 / 校验 / 风格提示词生成
├─ tests/platform-kit.test.mjs  # 零依赖单测（109 项断言）
├─ package.json                 # 可独立发布为 npm 包
└─ README.md
```

## 包含平台（15）

Amazon、TikTok Shop、Mercado Libre、Temu、Shopee、Lazada、Ozon、Wildberries、AliExpress、Walmart、eBay、**拼多多（Pinduoduo）**、**抖音电商（Douyin）**、**淘宝（Taobao）**、Other（自定义）。

每个平台包含三层数据：

1. **规范库 `mainImage`**：比例（含 `ratioSpecs` 多比例扩展，如抖音 1:1 与 3:4）、最小/推荐宽高、最大文件字节、格式、背景色、主体占比下限、主图是否允许文字、`confidence` 来源等级、`manualChecks` 人工/内容核查项、`notes` 类目差异说明、`sources` 官方/参考来源及核对日期。
2. **风格预设 `style`**：`name` 风格名、`keywords`、`palette`、`typography`、`background`、`copyTone`、`sceneIdeas`、`avoid`、`promptModifiers`（注入 L2 生图提示词）。
3. **类型与参数联动**：`allowedTypes`、`allowedRatios`、`maxCounts`、`aPlus`、`defaultLanguage`、`mainRatio`，用于后端校验与前端过滤。

## 来源与置信度（重要）

`catalog.disclaimer` 与每个平台 `sources`/`mainImage.confidence` 字段记录来源等级：

| 置信度 | 含义 | 本次示例 |
|---|---|---|
| `verified-official` / `verified-official-forum` | 本次整理检索到官方帮助/开发文档/官方论坛 | Amazon、TikTok Shop、Mercado、Shopee、Lazada、Ozon、AliExpress、Walmart、eBay、抖音 |
| `reference` | 公开二手资料或行业整理，需商家后台复核 | Temu、Wildberries、拼多多、淘宝 |
| `generic` | 通用默认规范 | Other |

**规范会随平台后台更新、类目差异明显**：云端部署时建议把本包作为初始 `catalogVersion: 2026.12.18`，定期人工复核并把更新的 `platforms.json` 作为新版本发布。本工具不替代平台商家后台审核。

## API（SDK）

```js
import {
  catalog, PLATFORMS, PLATFORM_KEYS, CATALOG_VERSION,
  resolvePlatform, getPlatformProfile, listPlatformProfiles,
  validateGenerationConfig, validateOutput,
  buildStylePrompt, downloadNotice, exportCatalog,
} from '@zacardfang/ecom-suite-platform-kit'

// 1. 平台档案（插件/前端消费）
getPlatformProfile('Douyin')
// → { key, label, labelZh, defaultLanguage:'简体中文', mainRatio:'1:1',
//     allowedRatios:['1:1','3:4'], ratioSpecs, aPlus:false, types:[...],
//     rules/mainImage, style, notes, manualChecks, sources, downloadNotice }

// 2. 生成前校验（插件后端强制调用）
validateGenerationConfig({
  platform: 'Ozon', type: 'whiteBg', count: 1, size: '1200x1600',
}) // → { ok:true, errors:[], warnings:[] }

// 3. 下载前成品校验（尺寸/比例/文件大小）
validateOutput({ platform:'Aliexpress', type:'whiteBg', width:1200, height:1200, bytes: 6e6 })
// → { ok:false, errors:['AliExpress 图片需 ≤ 5MB…'], warnings, manualChecks }

// 4. 平台风格提示词
buildStylePrompt('Douyin', 'sellPoint')
// → "\n\n平台 抖音电商…视觉风格：年轻种草生活风。…"
```

## 云端化路线（已预留）

本包无 DSH / sharp / 网络依赖，直接可迁移：

- **部署形态 A**：`GET /platform-kit/catalog` 返回 `exportCatalog()`（带 `ETag: catalogVersion`、可缓存 JSON）；插件启动时拉取并按同一 schema 校验。
- **部署形态 B**：云函数暴露 `POST /platform-kit/validate-config`、`POST /platform-kit/validate-output`、`GET /platform-kit/style-prompt?platform=&type=`，复用本包纯函数。
- **发布**：`cd platform-kit && npm publish --registry https://npm.pkg.github.com`（GitHub Packages `@zacardfang/ecom-suite-platform-kit`），插件改为依赖该 npm 包即可。
- 插件侧当前通过 `src/platforms.js` 薄适配层引用 `../platform-kit/index.js`；未来只需把适配层改为远程拉取/HTTP 调用，`suite/workbench/tools` 业务代码不变。
- 数据更新发布时递增 `catalogVersion` / `updatedAt`，云端返回给各端；插件 `/state` 的平台档案带 `catalogVersion` 便于追踪。
