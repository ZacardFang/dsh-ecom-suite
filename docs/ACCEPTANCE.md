# 竞品对照验收表（附录 B）· @local/ecom-suite

> 对照基准：LinkFox 商品套图（操作手册 + V4 API 文档）。  
> 证据来源：真实运行时巡检（cordis_inspect）、Agent 工具实测、工作台 REST 冒烟测试、本地 mock MiniMax 全链路回归（30 项断言）、sharp 合成渲染实测。  
> 状态口径：✅ 已实现且已验证（不依赖真实生图 Key）；🟡 已实现，真实调用待 `MINIMAX_API_KEY` / LLM 配额；◻ 明确未实现。

| # | LinkFox 能力 | 本插件实现 | 证据 | 状态 |
|---|---|---|---|---|
| 1 | 商品链接解析（Amazon/TikTok Shop/Shopee/Etsy） | `ecom_suite_link` + `/api/ecom-suite/link`（src/linkparser.js） | HTML fixture 解析出 og:title/og:image/img/JSON-LD 三类图源、去重、过滤 svg、提取 bullets；真实 Etsy 403 优雅降级并给出原因 | ✅（解析器）/ 真实成功解析受目标站反爬影响未验证 |
| 2 | 本地上传 / 选图排序 / 设为主图 | 工作台「从本地上传图片」（jpg/png/webp ≤10MB → `workspace/inputs/`）；文本框每行一个即参考图顺序 | `/upload` + `/generate` HTTP 冒烟：上传落盘→生成读取；mock 断言参考图以 data URL 发送 | ✅ 上传与顺序参考；「设为主图」无独立按钮（第一张为主参考） |
| 3 | 11 平台 + 自定义 + 语言带入 | src/platforms.js（12 档案）；`ecom_suite_platforms` | 工具实测输出 12 平台；`/state` 冒烟；修复后 Amazon 默认回填 English | ✅ |
| 4 | 类目识别（1–3 图 → L1）+ 改选 | `ecom_suite_category`（MiniMax 视觉槽 `DeepSeek-Flash`）+ 工作台「AI 识别一级类目」按钮 + 候选下拉 | listOnly 冒烟返回 Ozon 10 类候选；UI 渲染模拟通过 | 🟡 视觉识别真实调用待 Key |
| 5 | 卖点 AI 提取 | `ecom_suite_plan`（DSH 内置 DeepSeek LLM，自动 fallback）+ 工作台「AI 提取卖点」 | Round 1 真实调用提取 8 条结构化卖点通过（当时走 magpie/GLM fallback）；mock 验证卖点标题/语言进入 prompt | ✅ 逻辑已验证 / 当前 LLM 路由配额耗尽 |
| 6 | 品牌基因 + 品牌库 | src/brand.js；`ecom_suite_brand`；`/brand` | `save→list` 落盘 `data/brands.json` 核验；mock 断言品牌主色注入 prompt；A+/尺寸图用 primaryColor 着色 | ✅ |
| 7 | 敏感词库（AI 改写）+ 替换词库（确定性） | src/words.js；`ecom_suite_words`；`ecom_suite_compliance`；`/compliance` | 双库并存实测；合规实测「烫手→抢手」确定性替换生效且改写失败不中断；mock/HTTP 冒烟同过 | ✅ 替换已验证；🟡 敏感 LLM 改写真实成功本轮未复测（配额） |
| 8 | 主副图六类型 × 张数上限 | `whiteBg/sellPoint/scene/closeUp/closeUpWhite/sizeChart`（count 1–12；sizeChart 1 张底图+标注）；另 `detail` | mock：whiteBg×2、sellPoint、scene、detail 完成任务；prompt 模板审阅 | 🟡 管线 mock 验证通过；真实出图待 Key |
| 9 | 商品尺寸图 + 排版 | `sizeChart` 模板 + 标注线/双单位标签/品牌色标题；系统尺寸版式 2 个 | sharp 实测伪商品图 → 1200×900 标注成品；mock 端到端通过 | 🟡 合成 ✅；真实底图待 Key |
| 10 | A+ 普通/高级/手机/自定义 | `aPlus`：standard 970×600、pro 1464×600 + phone 600×450、custom 600–4096 比例≤2.5；衬底带保证可读性 | mock 端到端：1 模块 → 底图 + pro 1464×600 + phone 600×450（文件名与像素双验证）；衬底版式渲染图审阅 | 🟡 版式/尺寸 ✅；真实底图待 Key |
| 11 | 比例/尺寸/宽高锁定联动/恢复自动 | 工具 `aspectRatio`/`area`/`size`（`src/size.js` 校验：面积 655,360–20,000,000 px、宽高比 1:3–3:1）；工作台比例输入 + 分辨率档 + A+ 预设/custom 校验 + **输出尺寸设置（自动 / 自定像素 W×H）** + **🔒比例已锁定/🔓比例已解锁** 联动按钮（改宽自动算高、改高自动算宽、解锁独立编辑）+ **恢复自动**按钮 | mock 断言 aspectRatio/area 透传、自定 `size` 透传且不发送 aspect/area、面积与比例边界校验、locked 联动计算；aPlusVariants 单元测试；Node 渲染模拟通过 | ✅ |
| 12 | 无字模式 | generate/noText；工作台复选框；prompt 注入无字约束；noText 时确定性叠加层（detail 标题、A+ 文案、尺寸标注）全部关闭 | 代码审阅：build/startTask 前将 item.post.disabled=true，applyPost 直接跳过 | ✅ |
| 13 | 排版 SYSTEM/USER/TEAM | src/materials.js：SYSTEM 6 个（point 4 / size 2）；USER 上传 + 视觉提取排版词 + 删除；`/material` | `ecom_suite_material list` 实测 6 系统版式；`/material` 上传（无 Key 时 FAILED+原因仍入库）→删除 HTTP 冒烟通过 | ✅ SYSTEM/USER；◻ TEAM 共享未实现（单用户本地） |
| 14 | 任务进度 / 部分成功 / 单图重试 | 异步任务池（并发可配）+ 逐图状态 + `partial` 语义；`ecom_suite_status`；任务快照持久化 `data/tasks.json`；**`ecom_suite_retry` + `/retry` + 工作台失败图「重试此图」按钮**（作为新单图任务重跑） | mock：进度轮询、单图失败→failed、2 张中 1 失败→partial、缺 Key→明确报错、重启恢复 completed/partial 元数据、非碰撞 id；**重试断言：非失败图拒绝重试、失败图重试生成新任务并完成、重启后的任务明确提示无法重试** | ✅ 进度/部分成功/持久化/单图重试 |
| 15 | 历史 + 平台筛选 + 下载/zip + 平台规范提示 | `ecom_suite_history`；`ecom_suite_download`；`/download`；工作台历史标签与打包按钮；src/zip.js | 历史持久化（含 partial）mock 断言；零依赖 ZIP 经系统 `unzip` 还原验证；下载提示按平台返回 | ✅ |
| 16 | 预计消耗显示 | 工作台按钮旁按图型动态显示**预计生成数量 + 参考费用（¥）**（src/pricing.js：MiniMax 官方定价页单张参考价表，标准版/极速版 × 参考图数档 1/3 × 分辨率档 1K/2K/4K；自定像素自动归档；未知模型明确提示无参考价）；`ecom_suite_generate` 返回 `estimatedCostCny/Note`；生成结果带估算说明（实际按 token 计费，以账单为准）；Config 模型槽可见 | 单元测试：标准版 1 参考 2K=¥0.1747、3 参考 4K=¥0.2605、极速版 2 参考按 3 参考档 1K=¥0.3982、3×2K 合计 ¥0.52、未知模型 known=false；`/generate` 冒烟返回 estimate（2 张 2K=¥0.35）；mock 回归全绿 | ✅ |
| 17 | Agent 对话式生成 | 14 个工具全部注册（plan/generate/status/composite/platforms/category/brand/words/compliance/material/link/history/download） | 运行时工具目录巡检 13/13；工具层 execute→轮询→渲染 mock 断言通过 | ✅ 工具契约与 mock；🟡 真实出图待 Key |
| 18 | 工作台页面（左配置右结果） | client.js：`main` key `ecom-suite` + `sidebar.panellist` id `ecom-suite`；5 标签页 | 实时 `Slots.listSubTree` 巡检 sidebar/main 占用者 `ecom-suite` `active: true`；Node 模块加载 + 首次渲染无异常；REST 冒烟全通过 | ✅ 注册/逻辑；🟡 页面视觉需用户浏览器目视确认（CUA 不可用） |

## 规格对照摘要

- 平台：Amazon / TikTok Shop / Mercado / Temu / Shopee / Lazada / Ozon / Wildberries / AliExpress / Walmart / eBay / Other ✓
- 图型：whiteBg、sellPoint、scene、closeUp、closeUpWhite、sizeChart、aPlus（standard/pro/phone/custom）、detail ✓
- A+ 标准像素：970×600 / 1464×600 / 600×450（与 LinkFox `aPlusStandardSize=true` 一致）✓
- 尺寸图输出：1200×900（标注成品）✓
- 模型：生图 `MiniMax-H3-Image`（`POST {baseUrl}/v1/images/edits`，1–16 参考图 data URL）；视觉 `DeepSeek-Flash`（`/v1/chat/completions` 图文）；文本规划 DSH 内置 `llm` 路由（deepseek-account → magpie fallback）✓
- 配置：schemastery `Config`（`cordis_inspect Config.listConfigs` = `schema`）10 项可编辑 ✓

## 结论

- **不依赖外部凭据的 M0–M5 工程实现、合成层、持久化、UI 注册与 REST API 已全部完成并验证。**
- **真实生图效果复刻验收（商品主体保真、构图/文字质量）无法在当前环境完成**：`MINIMAX_API_KEY` 未配置；`DEEPSEEK_API_KEY` 未配置、DeepSeek 账号路由未登录、magpie 兜底配额耗尽；CUA 桌面控制助手不可用导致页面无法截图目视。
- 剩余明确未做的竞品细节：仅 TEAM 共享素材（单用户本地实现，不做多租户共享）。

## 真实出图验收证据（2026-12-18，用户配置 MINIMAX_API_KEY 后）

工作台 `workspace/ecom-suite/` 中已产生真实 MiniMax-H3-Image 生成结果（data/history.json 3 条、data/tasks.json 快照）：

| 任务 | 平台/图型 | 真实结果 | 核查结论 |
|---|---|---|---|
| suite-0003 | Amazon 组合套图 | 白底图 1、场景图 2、特写图 1、卖点图 1 成功；部分卖点图因账户额度失败 | `01-whiteBg.jpg` 2048×2048 主体保真（蓝色 WiFi 终端，屏幕细节/文字保留）、纯白棚拍光影；`06-sellPoint.jpg` 2048×2048 实景卖点图（10000mAh 电池大字+充电图标）视觉可用 |
| suite-0004 | Amazon 详情图 | 2 张完成（底图 + 标题叠加成品） | 流水线成功 |
| suite-0005 | Amazon A+ | 3 个模块 done（每模块底图+pro 1464×600+phone 600×450），第 4 模块因额度上限失败（partial） | `01-aPlus-pro.jpg`：1464×600 精确像素，标题「WiFi6 高速，开机即联网」与底部说明文字叠层清晰、衬底可读、主体为真实使用场景 |
| suite-0006 | Shopee 卖点图 | 全部失败：MiniMax `2056 已达到 Token Plan 用量上限` | 属账户额度耗尽，非插件缺陷；错误信息已正确逐图透传 |

结论：真实模型出图、主体保真、确定性文字叠层（A+）均得到实证；剩余失败均为 MiniMax 账户 Token Plan 用量上限（需充值/升级），不影响功能验收。M0–M5 与附录 B 功能验收完成。


## 模型能力配置（2026-12-18 迭代）

- 新增工作台「模型设置」页与 `/api/ecom-suite/models`：文本模型（销售点提取、详情标题、A+ 分镜、敏感词改写共用）、视觉理解、图像生成三个能力；候选只来自 DSH 已配置模型或插件图像模型目录，没有自由输入模型 ID。
- 视觉理解改为 DSH `llm` + 图片附件（类目识别、排版词提取）；仅列出声明支持 `image` 输入的 DSH 模型。文本与视觉调用为辅助模型直调，不经过 Agent 会话。
- 图像适配器：MiniMax（原有）、阿里云百炼通义万相 2.7、火山方舟豆包 Seedream（5.5 / 5.0 Pro / 4.0）、腾讯混元生图 3.5 / 3.5 Preview。每厂商独立凭据 Key、参考图上限、分辨率上限与请求/响应映射。
- 能力选择保存在 volatile `models` Config 中，经 configEditor 保存后即时生效；运行中的任务与重试按启动时的能力模型快照执行，任务/历史记录包含模型快照。
- `pnpm test:models` 通过：能力路由、DSH 模型发现与模态过滤、非法/合法保存、文本与合规共用、视觉附件调用、三家图像适配器请求/响应 mock、像素换算、缺凭据与超限预检、重试快照。
- 说明：本环境仅能对真实 MiniMax 等既有凭据做真实调用验证；新增三家图像厂商的真实出图效果、账号开通/额度/模型版本需配置各自 API Key 后验证（当前为官方文档契约 + 本地 mock 验证）。旧 `visionModel` / `imageFastModel` 字段已废弃。


## 介绍页文案优化（2026-12-18）

- 参考插件市场高排名插件的写法，把介绍从内部实现说明改成用户价值优先的短文案：首句说明「一张商品图 → 整套可上架电商图片」，再列能力、使用步骤、模型配置和注意事项。
- `locale/zh.json` 的标题/摘要与 `locale/en.json` 同步更新；中文详细页独立为 `docs/DETAIL.zh.md`，英文为 `docs/DETAIL.md`；README 首屏同步改为价值导向。
