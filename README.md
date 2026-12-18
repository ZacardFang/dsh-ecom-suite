# @local/ecom-suite · 电商套图 DSH 插件

对标 LinkFox「商品套图」，在 DeepSeek Harness 中以 DSH 已配置的文本/视觉模型 + 多厂商图像模型（MiniMax、阿里云百炼通义万相、火山方舟豆包 Seedream、腾讯混元）生成电商主副图、尺寸图、详情图与 A+ 图。提供完整**工作台页面**与 **14 个 Agent 工具**，二者共用同一套 Host 领域服务。

## 功能概览

- **组合套图**：工作台可一次勾选多种图片类型与张数（白底/卖点/场景/特写/特写白底/尺寸图/详情/A+）一键生成整套图；单类型生成仍可单独使用
- **图片类型**：`whiteBg` 白底图、`sellPoint` 卖点图、`scene` 场景图、`closeUp` 特写图、`closeUpWhite` 白底特写图、`sizeChart` 商品尺寸图、`aPlus` A+ 模块图（标准 970×600 / 高级 1464×600 + 手机 600×450 / 自定义 600–4096）、`detail` 详情图
- **三层管线**：L1 规划（文本模型卖点提取 / A+ 分镜）→ L2 生图（按能力选择的图像模型，多参考图编辑保主体）→ L3 确定性合成（sharp + SVG 叠字/尺寸标注/衬底/精确像素，文字零误差）
- **按能力选择模型**：工作台「模型设置」页为文本模型、视觉理解、图像生成分别选择当前可用模型；文本规划与合规改写合并为同一能力。候选列表来自 DSH 已配置模型 / 插件图像模型目录，**不需要手填模型 ID**。
- **平台档案**：Amazon、TikTok Shop、Mercado、Temu、Shopee、Lazada、Ozon、Wildberries、AliExpress、Walmart、eBay、Other（默认语言/画布/图组/下载规范）
- **品牌基因**：主色（≤8）、字体风格、销售地区、语言、平台、自定义；品牌库持久化
- **智能合规**：敏感词库（LLM 改写）+ 替换词库（确定性替换，不受改写失败阻塞）
- **排版素材**：6 个系统版式（卖点/A+ 4 个 + 尺寸图 2 个）+ 上传参考图 → 视觉提取排版词 → 复用
- **任务系统**：异步并发池、逐图进度、部分成功语义、单图失败重试、快照持久化（重启可恢复）
- **素材与下载**：商品链接解析（Amazon/TikTok Shop/Shopee/Etsy）、本地上传、历史记录、零依赖 zip 打包、平台规范提示
- **费用估算**：对已收录的 MiniMax 图像模型按参考价估算；其他模型没有可靠价格时明确显示无法估算

## 安装与配置

bundle 位于 `ecom-suite-plugin/`，通过 DSH 插件管理器以本地目录安装后 `application: applied`；Client 页面由 `main` + `sidebar.panellist` 插槽注册。

- **模型设置（推荐）**：打开工作台「模型设置」页，按三个能力选择模型并保存：
  - **文本模型**：卖点提取、详情标题、A+ 分镜、敏感词合规改写（共用同一模型）。
  - **视觉理解**：类目识别、排版参考词提取。只列出在 DSH 模型页**声明支持图片输入**的已配置模型。
  - **图像生成**：从插件支持的图像模型列表选择（见下表）。
  - 候选来自 DSH 模型页 / 插件图像模型目录，页面不提供手填模型 ID。要使用新模型，请先在 DSH 设置 → 模型 添加或配置模型，再回「模型设置」刷新列表。
  - 保存写入插件 Config 的 `models.text / models.vision / models.image`（`provider` + `model`），字段为 volatile：保存后**新任务立即使用新模型，不重启插件、不打断运行中的任务**；运行中的任务和失败重试沿用任务启动时的模型快照，任务/历史记录会写入 `models`。
- **API Key / 凭据**：通过 DSH 凭据服务或环境变量提供；插件不把密钥写入配置或返回给前端。

| 图像厂商（适配器 id） | 模型 | 凭据 Key | 说明 / 限制 |
|---|---|---|---|
| MiniMax（`minimax-image`） | `MiniMax-H3-Image`、`MiniMax-H3-Image-Highspeed` | `MINIMAX_API_KEY` | 1K / 2K / 4K；沿用已有 `minimaxBaseUrl` |
| 阿里云百炼 · 通义万相（`dashscope`） | `wan2.7-image`、`wan2.7-image-pro` | `DASHSCOPE_API_KEY` | 多图参考编辑最高 2K；最多 9 张参考图；端点可用 `DASHSCOPE_IMAGE_URL` 覆盖 |
| 火山方舟 · 豆包 Seedream（`ark`） | `doubao-seedream-5-5-261028`、`doubao-seedream-5-0-pro-260628`、`doubao-seedream-4-0-260415` | `ARK_API_KEY` | 5.x 最高约 2K；4.0 支持 4K；5.x 最多 10 张参考图、4.0 最多 14 张；端点可用 `ARK_IMAGE_BASE_URL` 覆盖 |
| 腾讯混元 · TokenHub（`hunyuan`） | `hy-image-v3.5`（2K）、`hy-image-v3.5-preview`（4K） | `HUNYUAN_API_KEY` | 3.5 最多 5 张参考图、preview 最多 20 张；端点基础地址可用 `HUNYUAN_IMAGE_BASE_URL` 覆盖 |

  - 超过所选模型分辨率/参考图上限或选了已失效的模型会在发请求前报错；文字/模型 API Key 缺失会指明缺少的凭据名。
  - 新图像模型暂无可靠的官方参考价时，费用显示“无法估算/无官方参考价”，不会套用 MiniMax 的价格。
- **高级配置项**（schemastery `Config`，仍可在插件配置页编辑）：

| 配置 | 默认 | 说明 |
|---|---|---|
| `models` | 无（保存后出现） | 按能力的模型路由：`{ text:{provider,model}, vision:{provider,model}, image:{provider,model} }`；由模型设置页写入 |
| `minimaxBaseUrl` | `https://api.minimax.cn` | MiniMax OpenAPI 地址（其他厂商端点可用对应环境变量覆盖） |
| `concurrency` | `3` | 单任务并发（1–8） |
| `dataDir` | 插件 `data/` | 品牌库/词库/排版/历史/任务快照目录 |
| `imageModel`、`planningProvider` / `planningModel`、`planningFallback*` | 旧默认值 | **旧版兼容字段**：仅在对应 `models.*` 尚未保存时生效；文本规划旧备用路由仍只在旧文本配置下生效 |
| `visionModel`、`imageFastModel` | 旧默认值 | **已废弃**：视觉已改为 DSH 模型路由；`imageFastModel` 从未有调用点，不再使用 |

> 旧版 `visionModel` 的 MiniMax 直连视觉路径已退役：视觉理解现在通过 DSH `llm` 服务调用视觉能力，使用 `models.vision` 或在未保存时默认 `deepseek-account/deepseek-flash`。请先在 DSH 模型页确认该模型支持图片输入。

## 工作台

侧边栏「电商套图」→ 6 个标签页：套图制作 / 品牌库 / 合规词库 / 排版素材 / 历史记录 / 模型设置。

套图制作页：商品链接解析、本地上传（jpg/png/webp ≤10MB）、商品信息、平台与语言（自动带入）、AI 识别类目+改选、8 种图型、张数、比例、分辨率档、**生成比例下拉**（跟随平台默认/1:1/3:4/4:3/4:5/5:4/2:3/3:2/9:16/16:9/2:1/1:2/自定比例）、**输出尺寸设置**（自动 / 自定像素 W×H、比例锁定/解锁联动、恢复自动）、无字模式、品牌基因/预设、双词库、排版选择、A+ 规格、尺寸标注、AI 提取卖点、预计张数+参考费用、开始生成 → 右侧实时进度、图片预览、失败图重试、打包下载 zip。

Host REST 路由（同源认证）`/api/ecom-suite/*`：`state`、`models`（GET 候选/当前值，POST 校验并保存）、`upload`、`generate`、`task`、`retry`、`plan`、`link`、`category`、`compliance`、`brand`、`words`、`material`、`download`、`image/<path>`。

## 持久化数据

插件 `data/` 目录（JSON，写入串行队列防竞态）：`brands.json`、`word-libraries.json`、`layout-materials.json`、`history.json`、`tasks.json`（最新 200 条任务快照）。工作台生成产物保存在插件 `workspace/ecom-suite/<taskId>/`；Agent 工具产物保存在会话工作区 `ecom-suite/<taskId>/`。

## Agent 工具（14）

`ecom_suite_plan`、`ecom_suite_generate`、`ecom_suite_status`、`ecom_suite_retry`、`ecom_suite_composite`、`ecom_suite_platforms`、`ecom_suite_category`、`ecom_suite_brand`、`ecom_suite_words`、`ecom_suite_compliance`、`ecom_suite_material`、`ecom_suite_link`、`ecom_suite_history`、`ecom_suite_download`。

典型对话：
> 用这张商品图做 Amazon 英文套图：白底图 1 张、卖点图按提取的卖点，尺寸图标注 W 5.5 in / 14 cm、H 23.4 in / 59.5 cm，品牌主色 #E4581B。

## 测试

```bash
cd ecom-suite-plugin
pnpm test:pipeline   # node tests/mock-pipeline-test.mjs（原 MiniMax 端到端管线）
pnpm test:models     # node tests/model-config-test.mjs（能力路由 + 模型页 API + DSH 视觉 + 三家图像适配器 mock）
pnpm test            # 以上两项 + platform-kit 单测
```

- 本地 mock MiniMax HTTP 服务端到端验证（当前 43 项断言）：请求契约、参考图 data URL、结果保存、附件、sizeChart 标注 1200×900、aPlus pro/phone 真实像素、sellPoint/detail、部分成功、缺 Key、重试、任务持久化重启恢复、credentials Promise 解包、自定像素 `size`、历史持久化、定价单元。
- `test:models` 断言：能力槽只有文本/视觉/图像三个；文本规划与合规改写共用保存后的文本模型；视觉严格过滤声明支持图片输入的 DSH 模型并经附件调用；模型设置页拒绝无效选择、允许合法保存并即时生效；通义万相 / 豆包 Seedream / 腾讯混元请求契约、凭据名、像素换算、预览端点、任务快照和失败重试快照保持；未配置凭据/超分辨率上限在发请求前报错。

## 已知限制

- 真实出图质量验证需要配置对应厂商的凭据（MiniMax / 百炼 / 火山方舟 / 混元）。新增三家适配器按官方 API 文档契约编写并以本地 mock 验证；真实账号下的模型版本、额度和计费以厂商控制台为准。
- 规划/视觉类模型依赖 DSH 的模型配置、登录或配额。
- 视觉理解只展示已声明支持图片输入的 DSH 模型；若自定义提供商未声明输入模态，请先在 DSH 模型页为其勾选图片输入。
- 单用户本地实现：无 TEAM 多租户共享素材；费用为参考价估算，实际按 token/成功张数计费；新增图像厂商暂无参考价表。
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
2. 在 DSH **插件 → 添加插件** 输入 `@zacardfang/dsh-ecom-suite@0.3.0` 安装；或在会话中调用插件管理工具 `install_bundle`，target 传该包名/版本。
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
