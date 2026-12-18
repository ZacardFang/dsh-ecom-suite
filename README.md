# @local/ecom-suite · 电商套图 DSH 插件

对标 LinkFox「商品套图」，在 DeepSeek Harness 中以 **DeepSeek + MiniMax** 生成电商主副图、尺寸图、详情图与 A+ 图。提供完整**工作台页面**与 **14 个 Agent 工具**，二者共用同一套 Host 领域服务。

## 功能概览

- **组合套图**：工作台可一次勾选多种图片类型与张数（白底/卖点/场景/特写/特写白底/尺寸图/详情/A+）一键生成整套图；单类型生成仍可单独使用
- **图片类型**：`whiteBg` 白底图、`sellPoint` 卖点图、`scene` 场景图、`closeUp` 特写图、`closeUpWhite` 白底特写图、`sizeChart` 商品尺寸图、`aPlus` A+ 模块图（标准 970×600 / 高级 1464×600 + 手机 600×450 / 自定义 600–4096）、`detail` 详情图
- **三层管线**：L1 规划（LLM 卖点提取 / A+ 分镜）→ L2 生图（MiniMax-H3-Image 多参考图编辑保主体）→ L3 确定性合成（sharp + SVG 叠字/尺寸标注/衬底/精确像素，文字零误差）
- **平台档案**：Amazon、TikTok Shop、Mercado、Temu、Shopee、Lazada、Ozon、Wildberries、AliExpress、Walmart、eBay、Other（默认语言/画布/图组/下载规范）
- **品牌基因**：主色（≤8）、字体风格、销售地区、语言、平台、自定义；品牌库持久化
- **智能合规**：敏感词库（LLM 改写）+ 替换词库（确定性替换，不受改写失败阻塞）
- **排版素材**：6 个系统版式（卖点/A+ 4 个 + 尺寸图 2 个）+ 上传参考图 → 视觉提取排版词 → 复用
- **任务系统**：异步并发池、逐图进度、部分成功语义、单图失败重试、快照持久化（重启可恢复）
- **素材与下载**：商品链接解析（Amazon/TikTok Shop/Shopee/Etsy）、本地上传、历史记录、零依赖 zip 打包、平台规范提示
- **费用估算**：基于 MiniMax 官方单张参考价，按模型档 × 参考图数 × 分辨率档估算人民币参考费用

## 安装与配置

bundle 位于 `ecom-suite-plugin/`，通过 DSH 插件管理器以本地目录安装后 `application: applied`；Client 页面由 `main` + `sidebar.panellist` 插槽注册。

- **API Key**：在 DSH 凭据中保存 `MINIMAX_API_KEY`（或启动环境变量）。凭据经 `ctx.credentials.resolve()` 异步解析并解包 `{value}`。
- **配置项**（schemastery `Config`，可在插件配置页编辑）：

| 配置 | 默认 | 说明 |
|---|---|---|
| `minimaxBaseUrl` | `https://api.minimax.cn` | MiniMax OpenAPI 地址 |
| `imageModel` | `MiniMax-H3-Image` | 生图模型槽 |
| `imageFastModel` | `MiniMax-H3-Image-Highspeed` | 草稿/预览模型槽 |
| `visionModel` | `DeepSeek-Flash` | 视觉理解槽（类目识别、排版词提取） |
| `planningProvider` / `planningModel` | `deepseek-account` / `deepseek-flash` | DSH 内置 LLM 文本规划主路由 |
| `planningFallbackProvider` / `planningFallbackModel` | `magpie` / `opencode-go/glm-5.3-flash` | 兜底路由（仅凭据/路由类错误触发） |
| `concurrency` | `3` | 单任务并发（1–8） |
| `dataDir` | 插件 `data/` | 品牌库/词库/排版/历史/任务快照目录 |

## 工作台

侧边栏「电商套图」→ 5 个标签页：套图制作 / 品牌库 / 合规词库 / 排版素材 / 历史记录。

套图制作页：商品链接解析、本地上传（jpg/png/webp ≤10MB）、商品信息、平台与语言（自动带入）、AI 识别类目+改选、8 种图型、张数、比例、分辨率档、**生成比例下拉**（跟随平台默认/1:1/3:4/4:3/4:5/5:4/2:3/3:2/9:16/16:9/2:1/1:2/自定比例）、**输出尺寸设置**（自动 / 自定像素 W×H、比例锁定/解锁联动、恢复自动）、无字模式、品牌基因/预设、双词库、排版选择、A+ 规格、尺寸标注、AI 提取卖点、预计张数+参考费用、开始生成 → 右侧实时进度、图片预览、失败图重试、打包下载 zip。

Host REST 路由（同源认证）`/api/ecom-suite/*`：`state`、`upload`、`generate`、`task`、`retry`、`plan`、`link`、`category`、`compliance`、`brand`、`words`、`material`、`download`、`image/<path>`。

## 持久化数据

插件 `data/` 目录（JSON，写入串行队列防竞态）：`brands.json`、`word-libraries.json`、`layout-materials.json`、`history.json`、`tasks.json`（最新 200 条任务快照）。工作台生成产物保存在插件 `workspace/ecom-suite/<taskId>/`；Agent 工具产物保存在会话工作区 `ecom-suite/<taskId>/`。

## Agent 工具（14）

`ecom_suite_plan`、`ecom_suite_generate`、`ecom_suite_status`、`ecom_suite_retry`、`ecom_suite_composite`、`ecom_suite_platforms`、`ecom_suite_category`、`ecom_suite_brand`、`ecom_suite_words`、`ecom_suite_compliance`、`ecom_suite_material`、`ecom_suite_link`、`ecom_suite_history`、`ecom_suite_download`。

典型对话：
> 用这张商品图做 Amazon 英文套图：白底图 1 张、卖点图按提取的卖点，尺寸图标注 W 5.5 in / 14 cm、H 23.4 in / 59.5 cm，品牌主色 #E4581B。

## 测试

```bash
cd ecom-suite-plugin
pnpm test:pipeline   # node tests/mock-pipeline-test.mjs
```

本地 mock MiniMax HTTP 服务端到端验证（当前 43 项断言）：请求契约、参考图 data URL、结果保存、附件、sizeChart 标注 1200×900、aPlus pro/phone 真实像素、sellPoint/detail、部分成功、缺 Key、重试、任务持久化重启恢复、credentials Promise 解包、自定像素 `size`、历史持久化、定价单元。

## 已知限制

- 真实出图质量验证需要配置 `MINIMAX_API_KEY`（本环境未配置，仅以 mock 验证管线逻辑）。
- 规划类 LLM 依赖 DSH 内置路由登录或配额。
- 单用户本地实现：无 TEAM 多租户共享素材；费用为官方参考价估算，实际按 token 计费。
- 链接解析受目标站反爬影响（失败时提示手动上传，不阻塞流程）。
- `ecom_suite_retry` 仅对仍在内存中的任务有效；重启后请重新提交生成。

详细方案见上级目录 `电商套图DSH插件-完整方案.md`，逐项验收证据见 `docs/ACCEPTANCE.md`。

## GitHub Packages 发布与同事安装

包名：`@zacardfang/dsh-ecom-suite`（GitHub Packages registry：`https://npm.pkg.github.com`）。

### 首次发布

1. 在 GitHub 创建仓库 `ZacardFang/dsh-ecom-suite`（私有或公开均可），推送 `main` 分支和标签即可自动发布：
   ```bash
   git push -u origin main
   git tag v0.1.0 && git push origin v0.1.0
   ```
   `.github/workflows/publish.yml` 会在 tag `v*` 或手动触发时用 `GITHUB_TOKEN` 执行 `npm publish`（需要仓库 Settings → Actions → General 的 Workflow permissions 允许读写，或默认 Read and write）。
2. 也可以在本地手动发布（PAT 需要 `write:packages`，私有仓库还需要 `repo`）：
   ```bash
   export NODE_AUTH_TOKEN=ghp_xxx
   npm publish
   ```

### 同事安装

1. 在 `~/.npmrc` 增加（PAT 勾选 `read:packages`，私有仓库再勾 `repo`）：
   ```ini
   @zacardfang:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
   ```
   并设置环境变量 `GITHUB_TOKEN=ghp_xxx`（或在 `.npmrc` 中直接写 token，注意不要提交到 git）。
2. 在 DSH **插件 → 添加插件** 输入 `@zacardfang/dsh-ecom-suite@0.2.0` 安装；或在会话中调用插件管理工具 `install_bundle`，target 传该包名/版本。
3. 安装后到 DSH 凭据中配置自己的 `MINIMAX_API_KEY`。

> 说明：从 GitHub Packages 安装的包由 pnpm 自动安装 `sharp` 等平台相关依赖；插件数据默认写入包目录 `data/`，建议在插件配置里设置 `dataDir` 为固定可写目录（如 `~/.dsh/ecom-suite-data`）。

## 平台规范与风格库（独立 platform-kit）

15 个平台（含新增的 **拼多多 Pinduoduo、抖音电商 Douyin、淘宝 Taobao**）的图片规范、视觉风格预设、类型/比例联动校验与下载前成品校验，全部独立在 [`platform-kit/`](./platform-kit/README.md)（零依赖、纯数据 + 纯函数、自带 JSON Schema 与 109 项单测），已从插件业务中解耦，未来可整体迁移云端或独立发 npm 包。

- 生成前：工作台与 Agent 工具调用 `validateGenerationConfig`，平台不支持的类型/比例/超限张数/低于最小尺寸会被阻止；如 Amazon 仅支持 1:1 主图与 A+、Ozon 强制 3:4 且主图 ≥900×1200、抖音支持 1:1 与 3:4（750×1000 最佳）等。
- 提示词：每个平台注入专属视觉风格（配色/字体/场景/文案语气/避免项）与主图硬性要求。
- 切换平台：工作台自动过滤类型下拉与组合套图类型、重置比例/语言/类目，并展示当前平台的「规范与风格」卡片（主图规范、风格关键词、来源等级、说明）。
- 下载时：`/zip` 下载后前端调用 `/validate` 显示成品尺寸/比例/文件大小校验结果与人工核查项（如主图纯白无字）。
- 规范来源与置信度：每个平台带 `sources`（官方链接/核对日期）与 `confidence`（verified/reference/generic）；详见 platform-kit README 的说明与云端化路线。

测试：`pnpm test:pipeline`（管线）+ `pnpm test:platform-kit`（规范库）。
