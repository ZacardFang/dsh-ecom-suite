# 电商套图 DSH 插件 · 完整开发方案

> 版本 v1.0 ｜ 2026-12-17 ｜ 竞品基准：LinkFox「商品套图」(ai.linkfox.com/draw/product-image-suite)
> 本文档为需求梳理 + 架构设计 + 实施计划，评审通过后进入实现。

---

## 0. 已确认决策记录

| 决策项 | 结论 | 说明 |
|---|---|---|
| 生成后端 | **自建 pipeline + 通用生图模型** | 插件内置套图提示词工程与合成管线，接入用户自己的生图模型 Key（Gemini Image / Seedream / GPT-Image 等），不依赖 LinkFox 账号 |
| 功能范围 | **仅商品套图** | 服装套图、套图换色、爆款复刻、批量生图不在 V1；架构预留扩展位 |
| UI 形态 | **工作台页面 + Agent 工具** | 复刻 LinkFox「左配置右结果」整页工作台；同时在对话中提供 Agent 工具 |
| 交付节奏 | **直接全量** | 一次对齐 LinkFox 商品套图页全部能力（A+ 三型、排版素材、词库合规、历史记录），内部分 5 个可验证里程碑推进 |

---

## 1. 竞品拆解：LinkFox 商品套图

依据：官方操作手册（wiki.linkfox.com/creative/product-image-suite，含嵌入全文）+ 开放平台 V4 API 文档（product-suite-v4、suite-category-recognize、materials、layout-material、task-result）逆向。

### 1.1 功能全景

**定位**：解析商品链接或上传参考图，按目标平台配置语言、图片类型、尺寸与版式，一次生成整套 Listing 图片（主副图、详情图或 Amazon A+ 图）。

**适用场景（官方话术）**：测款神器（工厂白底图低成本出全套图）、爆款维护（老品换新装）、本土化运营（按销售国家自动匹配审美场景与构图）。

**使用流程（8 步）**：

1. 入口：顶部导航「电商套图」→ 左侧「商品套图」；左配置、右结果。
2. 输入商品：粘贴商品链接（Amazon / TikTok Shop / Shopee / Etsy）点「分析」自动带入图片与商品信息；或本地/作品库/商品库上传。选图窗口可勾选、拖动排序、设为主图。单张 ≤10MB，384×384～4096×4096，最大宽高比 5。
3. 平台与语言类目：一次任务只选一个平台。支持 Amazon、TikTok Shop、Mercado(美客多)、Temu、Shopee、Lazada、Ozon、Wildberries、Aliexpress、Walmart、eBay + 「其他」自定义。切换平台自动带入语言（如 Shopee→印尼语、Ozon→俄语）与类目、图片组配置；上传后系统按平台识别一级类目，可手动改选；商品信息 ≤2500 字，可「AI 分析」辅助整理。
4. 品牌与合规：「品牌基因」设置品牌主色（多色）、字体风格、自定义视觉要求；可从品牌库选择/存入；「发布设置」核对销售国家与语言；「智能合规检查」可选敏感词库 + 替换词库。
5. 模型与质量：模型卡片选择（如 LF G-2.5 Sunburst），设置该模型支持的分辨率（1K/2K/4K）与品质（低/中/高/超高/最大）；卡片显示每张图消耗。
6. 生成内容配置：按平台给「主副图 + A+ 图」（Amazon）或「主副图 + 详情图」（其他平台）。Amazon 主副图可多选：卖点图、白底图、场景图、商品尺寸图、特写图、特写白底图，分别设张数；卖点图可选排版与「无字模式」；尺寸图可选排版（单商品/多规格/多 SKU 对比等，≤8 个）；A+ 图可勾选普通 A+、高级 A+、手机 A+、自定比例，设张数/排版/文字模式/「标准尺寸输出」开关。
7. 比例与尺寸：图片组卡片内设置比例（可用预设或自定比例、直接改宽高像素、锁定比例联动、「恢复自动」）；不同平台画布不同（Ozon 3:4 竖版、Amazon 1:1）；A+ 有独立规格。
8. 生成与下载：底部汇总预计算力，点「开始生成」；右侧结果区显示任务信息与进度；完成后预览、下载；下载弹窗含该平台的图片上传规范提示。历史记录 + 结果区顶部「平台」筛选。

**图片类型矩阵**（V4 API `extendField.type` 与请求参数对照）：

| 类型 | 参数 | 数量上限 | 输出规格 |
|---|---|---|---|
| 卖点图 sellPoint | sellerTypeNum | 12 | 比例/分辨率可配 |
| 场景图 scene | sceneTypeNum | 12 | 比例/分辨率可配 |
| 特写图 closeUp | closeUpTypeNum | 12 | 比例/分辨率可配 |
| 白底特写图 closeUpWhite | closeUpWhiteTypeNum | 12 | 比例/分辨率可配 |
| 白底图 whiteBg | whiteBgTypeNum | 12 | 比例/分辨率可配 |
| 商品尺寸图 size_chart | productSizeNum | 8 | targetWidth/Height 600–4096 |
| 普通 A+ | aPlusNum | 12 | 970×600（标准尺寸输出时） |
| 高级 A+ Pro | aPlusProNum | 12 | 1464×600 |
| 自定义 A+ | aPlusCustomNum | 12 | 比例 ≤2.5（16:9、9:16、1:1、4:3…），600–4096 可配 |
| 手机版 A+ | aPlusHasPhone | =高级 A+ 数量 | 600×450 |
| （非 Amazon）详情图/平台化主副图类型 | 平台专属参数 | 12 | Ozon 卖点图、场景图、白底图、尺寸图等按平台命名 |

**排版体系**：卖点图/A+ 排版（素材 type=10）、尺寸图排版（type=13）；来源 SYSTEM（官方推荐）/ USER（我的）/ TEAM（团队）；每类最多选 8 个，每种排版生成一张；未选择时系统随机/默认；「无字模式」输出不含文字。用户上传排版图后系统异步提取「排版词」复用。

**任务机制**：创建返回任务 id，轮询间隔 ≥10s；status 1 排队 / 2 生成中 / 3 成功 / 4 失败；支持部分成功（逐条 resultList 状态）；创建中/生成中任务上限 30；按实际生成张数计费。

**辅助 API**：套图类目识别（1–3 张图 → 平台 L1 类目，businessFuncId=71，异步扣 2 点）；作图素材列表（排版/敏感词库 type=11/替换词库 type=12）；排版素材创建（上传→异步提取排版词→READY 后可用）。

### 1.2 生成效果还原要点

从官方三个样例（取暖器/茶壶/键盘，各含 A+、手机 A+、卖点图、场景图、特写图）归纳的视觉规律，即我们「生成效果对标」的标准：

- **卖点图**：一个核心卖点一张图；场景化或质感化构图 + 品牌主色色块/描边 + 大号卖点标题 + 一行小字说明 + 适合目标市场的审美倾向。
- **场景图**：商品置于真实使用环境（客厅/桌面/厨房），光影与景深自然，商品主体保持与参考图一致。
- **特写图**：局部细节微距（材质纹理、按键、接口），常带指示性构图；白底特写为纯白背景。
- **白底图**：商品精修，纯白背景，无阴影或自然软阴影，平台主图规范。
- **商品尺寸图**：产品轮廓 + 尺寸标注线（宽/深/高，双单位 cm/inch），版式来自所选排版。
- **A+ 图**：模块化图文营销页；普通 A+ 970×600 单模块；高级 A+ 1464×600 更大画幅多区块；手机 A+ 600×450 竖向适配；图文内容围绕卖点序列展开。
- **语言**：图内文案语言跟随目标市场（英/俄/印尼/西/葡/日/韩…）。

---

## 2. 需求规格（本插件 V1 · 全量）

### 2.1 功能需求

| # | 需求 | 描述 | 对标 LinkFox |
|---|---|---|---|
| F1 | 商品素材输入 | 本地上传（≤10MB、384–4096px、宽高比≤5 校验）、商品链接解析（Amazon/Shopee/Etsy/TikTok Shop）、选图排序/设为主图、参考图数量按模型上限 | 8步-2 |
| F2 | 商品信息与卖点 | 手动填写 ≤2500 字（名称/卖点/材质/用法/人群/尺寸）；「AI 分析」自动提取结构化卖点 | 8步-3 |
| F3 | 平台·语言·类目 | 11 平台 + 自定义；平台带入默认语言与画布规格；L1 类目识别（1–3 图，视觉 LLM）+ 下拉改选（平台自有类目表） | 8步-3 |
| F4 | 品牌基因与品牌库 | 品牌主色 ≤8（#RRGGBB）、字体风格、自定义视觉要求、销售地区、语言、平台；品牌库保存/读取 | 8步-4 |
| F5 | 智能合规 | 敏感词库（命中→LLM 改写规避）+ 替换词库（确定性替换），可单用可同用，顺序执行 | 8步-4 |
| F6 | 生成内容配置 | 图片组开关（主副图组/详情图组/A+ 组）；类型 × 张数（上限同竞品）；每图比例/尺寸（预设比例 + 自定 + 像素直填 + 锁定联动 + 恢复自动）；无字模式；排版选择（系统/我的/团队 ≤8）与上传我的排版 | 8步-6/7 |
| F7 | A+ 全型 | 普通/高级/手机/自定义 A+；标准尺寸输出开关（970×600、1464×600、600×450）；自定比例 ≤2.5 校验 | V4 |
| F8 | 模型与质量 | Provider 抽象（多模型适配器）、分辨率（1K/2K/4K）、品质档位、并发与预估成本显示 | 8步-5 |
| F9 | 生成任务 | 任务创建→并发子任务→进度流式回传→部分成功语义→单图失败重试 | V4 |
| F10 | 结果管理 | 结果区按类型/平台筛选、历史记录（持久化）、单图与整包（zip）下载、平台上传规范提示 | 8步-8 |
| F11 | Agent 工具化 | 对话中一句话完成：解析→卖点→配置→生成→取结果；工具与页面共用同一服务方法 | — |
| F12 | 排版素材管理 | 上传排版图→异步提取「排版词」→列表（系统/我的/团队）→生成时引用 | layout-material |
| F13 | 词库管理 | 敏感词库/替换词库的增删改查与导入 | materials |

### 2.2 非功能需求

- **成本透明**：每次生成前展示预估消耗（按 provider 单价 × 张数），生成后记录实际消耗（按 API 返回 token/张数折算）。
- **可靠性**：任务状态持久化（storage 域），会话/页面刷新后可恢复进度；子图失败不影响其他子图。
- **隐私**：商品图仅传输给用户配置的生图/LLM 服务商；本地缓存可清理。
- **合规字体**：内置字体仅用可再分发授权（Noto Sans / Noto Serif 等 OFL 字体），文档注明。
- **并发**：默认单任务并发 3（可配置），全局任务队列上限 30（对齐竞品）。

---

## 3. 总体架构

### 3.1 插件包结构（单个 bundle：Host + Client）

```
@local/ecom-suite/
├─ package.json            # dsh.bundle.patch + dsh.client + exports(locale/icon/docs)
├─ cordis.patch.yml        # 插入 host 插件行
├─ index.js                # Host: export apply(ctx, config) + inject + Config
├─ src/
│  ├─ suite/               # 领域服务（UI 与工具共用）
│  │  ├─ service.js        # generate/analyzeLink/recognizeCategory/... 唯一实现
│  │  ├─ task.js           # 任务编排：子任务池、进度事件、持久化
│  │  ├─ planner.js        # L1 规划层：卖点提取、每图 composition brief（LLM）
│  │  ├─ prompts/          # 每图片类型 prompt 模板库（平台×语言×品牌基因变量化）
│  │  ├─ compositor/       # L3 确定性合成层：sharp + SVG 叠字/标注/品牌色
│  │  ├─ providers/        # L2 生图适配器：gemini-image / seedream / openai-image
│  │  ├─ platforms/        # 平台档案(语言/画布/类型命名/下载规范) + L1 类目种子表
│  │  ├─ linkparser/       # 商品链接解析器（4 平台，可降级）
│  │  └─ materials.js      # 排版素材、品牌库、词库的存取
│  └─ store.js             # storageDomain 域：任务/历史/素材/词库
├─ client.js               # Client 入口：slots.inject 注册
├─ client/                 # React 工作台（复刻左配置右结果）
├─ locale/en.json, zh.json # meta.title/description + UI 文案
├─ docs/DETAIL.md          # 插件详情页文档
└─ icon.svg
```

### 3.2 双入口、同一管线（核心设计原则）

```
┌──────────────┐   ┌───────────────┐
│ 工作台页面    │   │ Agent 工具     │
│ (Client/main)│   │ (ctx.tools)   │
└──────┬───────┘   └──────┬────────┘
       │  ctx.remote / Remote 服务方法     │ 工具执行
       ▼                  ▼
┌─────────────────────────────────────┐
│ suite.service（Host，唯一领域实现）   │
│  generate / analyzeLink / recognize │
│  Category / materials / history ... │
└──────┬──────────┬─────────┬─────────┘
       ▼          ▼         ▼
  planner(LLM) provider(生图) compositor(sharp)
       ▼          ▼         ▼
  storageDomain（任务/历史/品牌库/排版/词库）
  credentials（各 provider API Key）
```

- 按 `user-actions` 原则：操作只实现一次（Host 服务方法），UI 与工具都调用它；权限确认类操作保持 user-only。
- 工具调用与 UI 触发生成走同一任务模型，进度通过 Remote 流 / 事件回传 UI，通过工具结果回传 Agent。

### 3.3 UI 集成（DSH 插槽选型，已用 cordis_inspect 核实）

| 插槽 | 用途 |
|---|---|
| `main`（keyed，注册 key=`ecom-suite`） | 完整工作台页面（左配置右结果），与 conversation 页平级 |
| `sidebar.panellist.actions` | 面板列表加入口行，打开工作台 |
| `conversation.composer.dock` | 会话内常驻小入口（「打开商品套图」） |
| 工具结果图片 | 生成工具返回图片附件，经 `tool.call.images` 在对话流中原生渲染 |

- 全部使用 `--dsw-alias-*` 主题 token 与 Client locale 服务；不写 iframe、不 append 到 body、不复用宿主包模块（自写组件）。

### 3.4 数据与配置

- **storage 域（storageDomain.open(spec)）**：`tasks`（任务/子任务状态）、`history`（成品图元数据+文件）、`brandPresets`、`layoutMaterials`、`wordLibs`（敏感/替换词库）。
- **credentials 服务**：各平台 API Key（MiniMax / 可选 Seedream、海外渠道）。
- **Config（cordis.patch.yml 可改）**：默认平台/语言/尺寸、启用的 provider 与默认档位、并发数、全局任务上限、缓存目录。
- **用途级模型指定（已确认需求）**：Config 暴露按「用途」分槽的模型配置，用户可对每个槽位指定 provider/model，未指定时用默认推荐：

| 用途槽 | 默认 | 说明 |
|---|---|---|
| `models.planning` | DSH 内置 DeepSeek（llm 服务） | 卖点提取、A+ 分镜、合规改写等纯文本规划 |
| `models.vision` | MiniMax DeepSeek-Flash（图文输入） | 类目识别、带图卖点分析 |
| `models.image` | MiniMax-H3-Image | L2 生图（白底/场景/特写/A+ 底图） |
| `models.imageFast` | MiniMax-H3-Image-Highspeed | 草稿/快速预览档（可选） |

任一槽位允许换绑其他已接入 provider（如 planning 换 MiniMax-M4、image 换 Seedream 4.0），适配器注册表按 `{provider, model}` 解析。
- **生成图片文件**：落在会话工作区 `ecom-suite/` 下（可直接被 DSH 文件系统呈现），元数据入 storage 域。

---

## 4. 核心技术设计

### 4.1 三层生成管线（自建效果复刻的核心）

```
输入(商品图+信息+配置)
  │
  ▼ L1 规划层（LLM，DSH llm 服务，支持图片输入）
  │  · 卖点提取 → 结构化卖点数组（标题/说明/视觉建议）
  │  · 每张图 composition brief（JSON）：类型、构图、文字内容（目标语言）、品牌色用法
  │  · A+ 分镜 storyboard（模块序列：图+文案）
  ▼ L2 渲染层（生图模型 Provider）
  │  · 多参考图编辑保持商品主体一致
  │  · 按类型 prompt 模板生成"底图"（场景/质感/构图；不含文字或仅留文字安全区）
  ▼ L3 合成层（确定性 2D，sharp + SVG）
     · 叠加真实文字（目标语言、字体、品牌色）、尺寸标注线、品牌元素
     · 精确输出像素（970×600 / 1464×600 / 600×450 / targetW×H）
     · 打包 zip / 平台规范校验
```

**为什么文字用合成层而不是模型内渲染**：跨境电商图内文字必须 100% 准确可读（尺寸数字、卖点文案、多语言），模型内渲染文字不可控；确定性 SVG 合成保证真实、可编辑、可复用排版模板。模型只负责"画面"，合成层负责"信息"。这也是与 LinkFox 效果对齐的关键：其排版本质同样是模板词 + 固定版式。

### 4.2 每类图片的生成策略

| 类型 | L1 规划 | L2 模型任务 | L3 合成 |
|---|---|---|---|
| 白底图 | 无需规划 | 参考图 → 纯白背景商品精修（保主体） | 裁切/尺寸校准、可选软阴影 |
| 卖点图 | 每卖点一份 brief（含构图/文案） | 场景/质感底图 + 文字安全区 | 叠加卖点大标题+小字+品牌色块 |
| 场景图 | 场景选择与构图 brief | 使用场景合成图 | 可选角标/语言文案 |
| 特写图 | 细节部位选择 | 局部微距特写（参考图引导） | 白底特写补纯白背景 |
| 尺寸图 | 从商品信息解析真实尺寸 | 干净产品视图 | SVG 标注线 + cm/inch 双单位（模板） |
| 详情图 | 卖点序列 storyboard | 每模块底图 | 图文混排、长图规格 |
| A+ 普通/高级/手机 | A+ 分镜（模块×文案） | 每模块底图 | 按三型精确像素合成 |
| 自定义 A+ | 同上 | 同上 | 自定比例/像素合成 |

### 4.3 Provider 抽象与模型选型

统一接口：`generate({ prompt, referenceImages[], aspectRatio, resolution, quality }) → { image }`；适配器可注册多个，Config 选择默认。

**推荐（M0 实测定稿前）**：

- **首选：MiniMax 平台单 Key 组合**（国内直连、一个凭据全覆盖）：
  - **生图：MiniMax-H3-Image**（编辑接口 1–16 张参考图，比 Seedream 的 10 张更多；`size` 可直接指定宽高像素——面积 65.5 万～2000 万 px、宽高比 1:3–3:1，1K/2K/4K 面积档 + 任意 aspect_ratio；流式输出自带 `partial_failed/completed` 部分成功事件，与我们任务模型天然对齐）。价格按 token 计费（文本 15、图片输入 10、图片输出 25 元/M tokens 标准版），文生图 1K 约 ¥0.14/张，4K（≥1660 万像素）限时 5 折。注意：编辑接口不幂等（超时 600s、max_retries=0）、编辑始终开启 Prompt 增强（返回 revised_prompt 可审计）。
  - **视觉/规划：DeepSeek-Flash（MiniMax 三方模型，V4.1 Flash）**——支持图文输入，承担类目识别与带图卖点分析；MiniMax-M4（原生多模态）作备选。
  - **纯文本规划（卖点提取、A+ 分镜、合规改写）**：可直接复用 DSH 已内置的 DeepSeek LLM 服务（`llm` 服务），零额外 Key；也可统一走 MiniMax 一个 Key。
- **备选：火山 Seedream 4.0 编辑版**（¥0.2/张口径、10 参考图、4K）；**高价值 SKU 主图**可另配 nano-banana 系（一致性顶级，需海外 Key）。
- 保守兜底：GPT Image（最高 1536px、比例 3 档，仅兜底适配器）。
- A+ 标准尺寸 970×600（58.2 万 px）低于 H3-Image 最小面积（65.54 万 px）：统一策略为模型出大图、L3 合成层缩放至最终像素，规格精确不受影响。
- 文字叠加统一走 L3 确定性合成（见 4.1），模型内文字仅用于「场景融合型」标语。

### 4.4 平台档案与类目

- `platforms/*.json`：每平台档案——默认语言/地区、画布预设（如 Amazon 主图 1:1、Ozon 3:4）、图片类型命名（Ozon 卖点图…）、下载规范提示文案。
- L1 类目：种子类目表（每平台 JSON，首批覆盖主流类目）+ LLM 视觉识别（对齐竞品 suiteCategory：1–3 图 → L1 类目），识别失败/未命中时用户手选。

### 4.5 链接解析

- Amazon/Shopee/Etsy/TikTok Shop：Host 端 fetch 页面 → JSON-LD/og/DOM 提取 title、images、bullet points；失败时明确降级提示手动上传（不阻塞流程）。
- 解析结果进入 F1 选图窗口，与手动上传同池。

### 4.6 排版素材（F12）

- 上传 → storage 落库（横/竖/方标签自动判定）→ LLM 视觉生成「排版词」（版式描述，供 prompt 与合成层引用）→ 状态 ANALYZING→READY。
- 系统预置排版模板：首批卖点图 ×6、尺寸图 ×4、A+ ×4（自绘 SVG 模板，含无字模式变体）。

### 4.7 合规词库（F5/F13）

- 替换词库：确定性字符串替换（优先）。
- 敏感词库：命中后交给 LLM「改写规避」，保持语义与语言。
- 同用时序对齐竞品：先敏感词改写、后替换词替换。

### 4.8 Agent 工具设计（对齐 tool-design 规范）

| 工具 | 作用 | 要点 |
|---|---|---|
| `ecom_suite`（action 分发） | analyze_link / extract_points / recognize_category / generate / task_status / retry_image / list_history / materials | 单工具多 action，参数规则写在各参数 schema；返回 bounded 结果（任务 id、进度摘要、图片附件） |

- `generate` 提交后返回任务 id + 当前进度；Agent 可用 `task_status` 轮询（说明不要短间隔重复调用）；成品以图片附件返回，对话流原生渲染。
- 关键约束（生成点数/成本预估、平台单选）在工具描述与参数上可见。

---

## 5. 里程碑计划（全量 · 5 个可验证里程碑）

| 里程碑 | 内容 | 验收标准 |
|---|---|---|
| **M0 骨架与管线打通** | bundle 安装生效；Provider 适配器 ×1；白底图单图闭环（上传→生成→下载）；Config/凭据/storage 域就绪 | 会话上传一张商品图 → 生成合规白底主图；插件面板显示标题/图标/详情 |
| **M1 主副图组** | 卖点提取（LLM 规划层）；卖点/场景/特写/特写白底四类；任务编排与进度流 | 一次任务产出 ≥6 张、部分成功语义正确、进度可见 |
| **M2 尺寸图 + 详情图 + A+ 三型** | 合成层完整（SVG 文字/标注/三型 A+ 像素规格）；无字模式 | 970×600/1464×600/600×450 精确输出；尺寸图双单位标注正确 |
| **M3 平台·类目·品牌·合规** | 平台档案 ×11+1；类目识别；品牌基因/品牌库；词库两套与执行时序 | 切平台换语言/画布正确；敏感词改写生效；品牌色贯穿整套图 |
| **M4 素材·历史·链接·下载** | 排版素材上传与排版词提取；系统模板库；历史记录/平台筛选；链接解析；zip 打包下载 | 断网刷新后任务可恢复；历史可回溯；四平台链接可解析（失败优雅降级） |
| **M5 工作台 UI 与 Agent 打磨** | main 页面完整复刻竞品布局；composer.dock 入口；工具全链路对话式验收；竞品 checklist 逐项核对 | 附录 B 验收对照表全绿 |

---

## 6. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 模型内文字渲染不可靠 | 图内卖点文案错字 | 已规避：文字全部走 L3 确定性合成 |
| 多参考图主体一致性不足 | 商品外观漂移 | M0 模型实测筛选（附录 A）；prompt 强约束 + 参考图权重；必要时两段式（先抠图标准化再生成） |
| 链接解析反爬/结构变化 | 解析失败 | 优雅降级手动上传；解析器独立可热修 |
| 平台类目表维护成本 | 类目不准 | 种子表 + LLM 兜底 + 用户手选；表格独立 JSON 可增量维护 |
| sharp/canvas 原生依赖安装 | bundle 安装失败 | 优先 sharp（预编译二进制，macOS/Win/Linux 全覆盖）；安装脚本需用户批准后 approvedBuilds |
| 内置字体版权 | 分发合规 | 仅 OFL 字体（Noto 系列），DETAIL 注明 |
| 生图成本失控 | 用户账单 | 生成前预估确认 + Config 并发/单任务上限 |
| A+ 手机版依赖高级版结果 | 逻辑耦合 | 手机版基于高级 A+ 底图重排版，与竞品一致 |

---

## 附录 A：候选生图模型对比（2026-12 官方文档口径）

| 模型 | 多参考图 | 最高分辨率 | 宽高比控制 | 文字渲染 | 单价/张 | 国内直连 |
|---|---|---|---|---|---|---|
| **MiniMax-H3-Image** | **1–16 张**（128–8192px，比例≤4:1，请求体≤64MiB） | 4K（面积档 1K/2K/4K；或 size 直定宽高，65.5万–2000万 px） | 任意（X:Y，1:3–3:1）或直定像素 | 强（Prompt 增强始终开启） | 按 token 计费：文生图 1K≈¥0.14/张；4K 限时 5 折 | ✓ |
| Seedream 4.0 编辑版（火山） | ≤10 张（输入+输出≤15） | 4K | 任意/预设 | 强（中文尤佳） | 官方约 ¥0.2；fal 渠道 $0.03 | ✓ 方舟 API |
| Gemini 3 Pro Image（nano-banana-pro） | 多图对话式编辑 | 4K | 任意 aspect_ratio | 顶级 | $0.134（≤2K）/ $0.24（4K），参考图 $0.0011/张 | ✗ 需海外 Key |
| Nano Banana 2.1（2.5 Flash Image 后继） | 多图编辑 | 1K–4K | 支持 | 良好 | $0.034–0.113 | ✗ |
| Gemini 2.5 Flash Image（nano-banana） | 多图编辑 | 1K | 支持 | 良好 | $0.039；2027-03-15 停服，勿选 | ✗ |
| OpenAI GPT Image | 编辑端点多图合成 | 1536px（无 2K） | 仅 3 档 | 好 | ≈$0.011–0.167（按品质） | ✗ |
| Recraft V3 | 单图 i2i + 风格参考 | 1K（upscale 另付费） | 任意 | 排版强 | $0.04 | △ |
| Ideogram 3 | 风格参考 ≤10 / Character 1–5 张 | 1K 为主 | 任意 | 顶级 | $0.03–0.09 | △ |

结论（详见 4.3）：**首选「DeepSeek + MiniMax」组合**——生图 MiniMax-H3-Image（参考图上限 16 张最高、size 直定像素与 A+/主副图规格天然匹配、流式部分成功语义现成），视觉理解用 MiniMax 平台 DeepSeek-Flash（图文输入，官方 DeepSeek API 不收图），文本规划复用 DSH 内置 DeepSeek LLM 零成本；备选 Seedream 4.0，高价值主图可加 nano-banana 系。Recraft/Ideogram 偏 1K 设计场景，GPT Image 分辨率不足，仅兜底。

来源：[MiniMax 图片生成指南](https://platform.minimaxi.com/docs/guides/image-generation.md) ｜ [H3-Image 编辑 API](https://platform.minimaxi.com/docs/api-reference/image-generation-h3-edits.md) ｜ [MiniMax 定价](https://platform.minimaxi.com/docs/pricing/overview.md) ｜ [MiniMax 模型概览](https://platform.minimaxi.com/docs/guides/models-intro.md) ｜ [Gemini 定价](https://aistudio.google.com/docs/pricing) ｜ [Gemini 图像 API](https://ai.google.dev/gemini-api/docs/image-generation) ｜ [OpenAI 定价](https://developers.openai.com/api/docs/pricing) ｜ [Seedream 4.0 edit (fal)](https://fal.ai/models/fal-ai/bytedance/seedream/v4/edit/api) ｜ [火山方舟图像 API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh) ｜ [Recraft V3](https://www.recraft.ai/docs/api-reference/models/recraft-v3.md) ｜ [Ideogram 定价](https://ideogram.ai/pricing/api/)

## 附录 B：验收对照表（对竞品逐项核对）

| LinkFox 能力 | 本插件 | 状态 |
|---|---|---|
| 链接解析 4 平台 | F1 | M4 |
| 上传/选图/排序/设主图 | F1 | M0 |
| 11 平台 + 自定义 + 语言带入 | F3 | M3 |
| 类目识别 + 改选 | F3 | M3 |
| 卖点 AI 提取 | F2 | M1 |
| 品牌基因 + 品牌库 | F4 | M3 |
| 敏感词 + 替换词合规 | F5/F13 | M3 |
| 主副图六类型 × 张数 | F6 | M1/M2 |
| 尺寸图 + 排版 | F6/F12 | M2/M4 |
| A+ 普通/高级/手机/自定义 | F7 | M2 |
| 比例/尺寸/锁定联动/恢复自动 | F6 | M2 |
| 无字模式 | F6 | M2 |
| 排版 SYSTEM/USER/TEAM | F6/F12 | M4 |
| 任务进度/部分成功/重试 | F9 | M1 |
| 历史 + 平台筛选 + 下载/zip | F10 | M4 |
| 预计消耗显示 | 2.2 | M0 |
| Agent 对话式生成 | F11 | M5 |
| 工作台页面 | 3.3 | M5 |

---

## 实现状态（M0–M5 已落地）

> 代码位置：`ecom-suite-plugin/`（bundle `@local/ecom-suite`，已安装并激活 `application: applied`）。  
> UI：侧边栏「电商套图」入口 + `main` 插槽工作台页（`ecom-suite` key），实时槽位巡检确认 `active: true`。  
> Host API：`/api/ecom-suite/*` 同源认证路由（state/generate/task/link/category/compliance/brand/words/download/image/upload）。

| 里程碑 | 交付 | 验证情况 |
|---|---|---|
| M0 骨架 + 白底图 | bundle、工具注册、`MINIMAX_API_KEY` 凭据通道、白底图提示词 | 工具/安装已验证；**实图待 Key** |
| M1 规划 + 主副图组 | `ecom_suite_plan`（DeepSeek LLM + 自动 fallback）；generate 支持 whiteBg/scene/closeUp/closeUpWhite/sellPoint；异步任务池 + 部分成功 | 规划层真实调用通过；生成链路待 Key |
| M2 尺寸图 + A+ + 合成层 | `ecom_suite_composite`（文字/标注线/嵌入图/衬底）；sizeChart 双单位标注；aPlus 三型（970×600、1464×600+600×450、custom ≤2.5）；detail 详情图 | 合成层 sharp 真实渲染逐项通过；A+/尺寸图模型调用待 Key |
| M3 平台/类目/品牌/合规 | `ecom_suite_platforms`（12 档案，语言/画布/下载规范）；`ecom_suite_category`（视觉类目识别 + 平台候选表）；`ecom_suite_brand`（品牌库持久化）；`ecom_suite_words` + `ecom_suite_compliance`（敏感改写 + 无条件替换） | 平台/品牌/词库/替换实测通过；视觉类目与 LLM 敏感改写待 Key / 配额 |
| M4 素材/历史/链接/下载 | `ecom_suite_material`（6 系统排版 + 上传排版词提取）；`ecom_suite_link`（4 平台解析，失败降级）；`ecom_suite_history`（持久化 + 平台筛选）；`ecom_suite_download`（零依赖 zip + 规范提示） | 全部实测通过（zip 经系统 unzip 验证；解析经 fixture 与真实 403 降级验证） |
| M5 工作台 UI | Client `main` + `sidebar.panellist` 注册；套图制作/品牌库/合规词库/排版素材/历史记录 5 个标签；本地上传（≤10MB）→ 生成 → 进度 → 图片预览 → zip 下载；Host REST API 冒烟测试通过 | 槽位 `active: true` 确认；API 冒烟通过；**页面视觉待用户在浏览器确认** |

### 仍未验证 / 待用户配合

1. **MiniMax API Key**：`MINIMAX_API_KEY` 尚未配置——所有 L2 实图生成、视觉类目识别、排版词提取、4K 等真实调用未执行。
2. **降级路由配额**：当前配置下 `deepseek-account` 未登录、`magpie` 兜底配额用尽，LLM 规划类调用（卖点/分镜/敏感改写）暂不可用；配置 DeepSeek 凭据或待配额恢复即可。
3. **浏览器视觉验收**：本环境 CUA 助手不可用，工作台页面截图/交互未人工目视；实时槽位巡检显示注册成功且组件渲染函数在 Node 模拟环境中无异常。

### 管线端到端验证（本地 mock MiniMax 服务，Round 7）

无真实 Key 的情况下，用本地 mock HTTP 服务模拟 `POST /v1/images/edits` 响应，跑通 L2→L3→历史 全链路（26 项断言全部通过）：

- whiteBg ×2：请求契约正确（Bearer、`MiniMax-H3-Image`、参考图 data URL、aspectRatio/area）、结果字节保存到工作区、附件保存、品牌色注入 prompt ✓
- sizeChart：底图 + 确定性标注图 1200×900（sharp 读取元数据验证）✓
- aPlus：1 模块 → 底图 + pro 1464×600 + phone 600×450（文件名与真实像素均验证）✓
- sellPoint：标题与语言进入 prompt ✓
- detail：底图 + 标题衬底叠加图 ✓
- 失败语义：单图失败 → 任务 failed、错误信息透传；2 张中 1 张失败 → status `partial`（1 done + 1 failed）✓
- 缺 Key → 明确 `MINIMAX_API_KEY` 提示 ✓
- 历史持久化：6 次运行全部记录（含 partial），保留 platform ✓
- 工具层 `execute()` 启动任务 → 轮询完成 → 结果渲染可读 ✓

测试过程中修复了两个真实缺陷：`tools.js` 缺少 `layoutPromptSection` 导入（导致 generate 工具调用必崩）；`minimax.js` 字符串型 `item.error` 解析为 null（导致失败原因丢失）。

### 工作台能力补全（Round 8）

- Host 新增 `POST /api/ecom-suite/plan`（AI 提取卖点）与 `POST /api/ecom-suite/material`（排版参考图上传+排版词提取、删除）；冒烟测试：上传→保存（无 Key 时 `analysisStatus=FAILED` 并带明确原因）→删除 ✓
- Client 套图制作页新增：
  - 「AI 识别一级类目」按钮 → 展示识别结果/置信度/原因，并提供候选类目下拉供手动改选
  - 卖点图类型下「AI 提取卖点」按钮 → 将提取的卖点标题填入文本框可继续编辑
- Client 排版素材页新增「上传我的排版」文件选择（jpg/png/webp ≤10MB）与个人素材删除按钮
- 模拟渲染测试通过（`ecs-root` 4 子节点）；页面需用户在浏览器刷新后目视确认

### 配置 schema 与预计张数（Round 9）

- `Config` 升级为 schemastery schema（`@deepseek-ai/schemastery` 已装入 bundle 依赖），`cordis_inspect Config.listConfigs` 确认 `status: "schema"`：minimaxBaseUrl / imageModel / imageFastModel / visionModel / planningProvider / planningModel / planningFallbackProvider / planningFallbackModel / concurrency(1-8) / dataDir 十项均可校验、带说明与默认值，可在插件配置页编辑。
- 工作台生成按钮旁新增**预计生成数量**提示：卖点图按条数、A+ 按模块×(变体+底图)、尺寸图=底图+标注成品、详情图=底图+成品、其余按张数；并提示「按成功张数计费 · 需 MINIMAX_API_KEY」。
- 重载生效 `application: applied`；Node 模拟渲染通过。

### 任务状态持久化（Round 10）

- `src/store.js` 新增 `tasks.json` 存储（`listTasks` / `findTask` / `saveTask`，保留最新 200 条）；`writeCollection` 改为**串行写入队列 + 唯一临时文件名**，修复并发 persist 争抢同一 `.tmp` 导致最终状态丢失的竞态。
- `src/suite.js`：`startTask` / 逐图状态变化 / 最终状态 / `failAll` 均写入快照；`taskStatus` 改为 async，内存未命中时回退磁盘；重启后任务 id 从磁盘恢复的最大序号继续递增，避免碰撞。
- 调用方全部改为 `await suite.taskStatus(...)`（tools.js、tools-m4.js、workbench.js）。
- mock 回归新增断言全部通过：模拟重启后 `suite-0001` 恢复为 completed + outputs 元数据；`suite-0007` 恢复为 partial；`suite-0008` failed；新实例分配 `suite-0010` 并运行成功；`tasks.json` 共 10 条记录。

### 验收对照文档 + noText 修复（Round 11）

- 新增 `ecom-suite-plugin/docs/ACCEPTANCE.md`：附录 B 18 项逐条给出实现位置、验证证据、状态（✅/🟡/◻），并列出剩余未做细节（宽高联动锁定/恢复自动、单图重试、TEAM 共享素材、真实费用估算）。
- 修复 noText 已知限制：无字模式下 `detail` 标题衬底、A+ 文案带、`sizeChart` 标注等确定性叠加层全部关闭（`item.post.disabled = true` → `applyPost` 跳过）；mock 回归 11 次调用全绿；重载生效。
- 在线工具复测：`ecom_suite_status` 对未知 id 返回 "Task not found." 正常。

### 单图失败重试（Round 12）

- `src/suite.js` 新增 `retryItem(taskId, index)`：仅允许重试失败图；作为新单图任务重跑（返回 `retryTaskId`）；原任务仍在内存才可重试（重启后明确提示重新提交）。`startTask` 在内存任务上保留 `_run`（refs/items/cwd/model）供重试，快照不落盘这些字段。
- 新增 Agent 工具 `ecom_suite_retry`（第 14 个工具）；工作台新增 `POST /api/ecom-suite/retry` 与失败图上的「重试此图」按钮（点击后轮询新任务）。
- mock 回归新增 4 项断言全绿：非失败序号拒绝重试；失败图重试生成新任务并 completed；重启恢复的任务重试给出明确提示；新任务编号不碰撞。重载生效；在线调用 `ecom_suite_retry` 对未知任务返回明确中文提示。

### 宽高锁定联动 / 恢复自动 / 自定输出像素（Round 13）

- 新增 `src/size.js`：`validatePixelSize` 校验面积 655,360–20,000,000 px、宽高比 1:3–3:1；`linkedDimension` 计算联动维度。
- `suite.runTask` 支持 `item.size`：有 `size` 时只发送 `size`（不发送 aspectRatio/area）；无则保持原逻辑。`ecom_suite_generate` 的 `size` 参数与服务端校验接通；`workbench.generate` 同步校验。
- 工作台「输出尺寸设置」：自动（比例+分辨率档）/ 自定像素（宽、高输入）；**🔒比例已锁定 / 🔓比例已解锁** 按钮（锁定下改宽自动算高、改高自动算宽、解锁独立编辑）；**恢复自动**按钮重置为自动模式。
- mock 回归新增 5 项断言全绿（共 39 项）：面积下界、宽高比 1:3–3:1 拒绝；锁定联动高/宽计算正确；自定 `1200x1600` 仅以 `size` 发送；历史 8 条。重载生效；模拟渲染通过。

### 参考费用估算（Round 14）

- 新增 `src/pricing.js`：内置 MiniMax 官方定价页「单张生成费用参考」表（标准版/极速版；图片编辑 1 参考图 / 3 参考图两档 × 1K/2K/4K 三档；2 参考图保守按 3 参考图档计）。`estimateUnitCost` / `estimateTaskCost` / `bucketFromSize`。
- `ecom_suite_generate` 返回 `estimatedCostCny` + `estimatedCostNote` 并在文本结果中显示；工作台 `/state` 下发定价表，`/generate` 响应带 `estimate`；工作台生成按钮旁实时显示「参考费用约 ¥x.xx（模型 · N 张 × 单价 · 官方参考价，实际按 token 计费）」；任务创建提示附带参考费用。
- 验证：单元测试（¥0.1747 / ¥0.2605 / ¥0.3982 / 3×2K=¥0.52 / 未知模型 known=false）；HTTP 冒烟 `/generate` 2 张 2K → estimate.cny 0.35；修复一处误替换导致的 TDZ 错误后 mock 回归 13 次调用全绿；重载生效。
- 验收表第 16 项升级 ✅，仅剩 TEAM 共享素材一项明确不做（单用户本地实现）。

### 真实运行时调用抓到并修复凭据解析致命 bug（Round 15）

在线调用 `ecom_suite_generate` → `ecom_suite_status` 后发现：任务报 MiniMax API `login fail (1004)`。根因：DSH `ctx.credentials.resolve('MINIMAX_API_KEY')` 是 **async 返回 `{value, source}`**，原 `resolveApiKey()` 同步返回 Promise 对象并直接拼入 `Authorization: Bearer [object Promise]` —— 即使配置真实 Key 也会认证失败。

修复：
- `src/minimax.js`：`resolveApiKey` 改为 async，`await credentials.resolve(...)` 后取 `hit.value`（兼容字符串），非空才用；否则回退 `process.env.MINIMAX_API_KEY`（trim 判空）。
- `src/minimax-chat.js` `resolveVisionKey` 改 async；`src/suite.js` runTask、`src/category.js` recognizeCategory、`src/materials.js` extractLayoutTerm 调用点全部 `await`。
- mock 回归新增 2 项断言（共 41 项全绿）：credentials service 返回 `{value:'cred-key-xyz'}` → 请求头确为 `Bearer cred-key-xyz`；credentials 返回空串 → 视为缺失并给出 MINIMAX_API_KEY 提示。
- 重载后在线复测：`ecom_suite_generate` 正常启动任务 suite-0002；状态显示明确缺 Key 提示（不再发错误 Authorization）。

### 交付整理（Round 16）

- mock 全链路回归测试固化进 bundle：`ecom-suite-plugin/tests/mock-pipeline-test.mjs`（路径改为相对 bundle 根 + `os.tmpdir()`），`package.json` 增加 `"test:pipeline": "node tests/mock-pipeline-test.mjs"`；从新路径复跑 **43 项断言全绿**（14 次 provider 调用）。
- 新增 bundle `README.md`：功能概览、安装与凭据（强调 `credentials.resolve()` 异步 `{value}` 解包）、配置项表、工作台与 REST 路由、持久化数据位置、14 个 Agent 工具、测试命令、已知限制。
- 清理插件 `data/` 中的测试遗留（品牌/词库/失败任务快照 → 空数组），重载后运行态为干净初始状态。

### 用户反馈修复（Round 22）

1. **图标重设计**：`icon.svg` 从 64×64 实色底砖改为 **36×36 / viewBox 0 0 36 36、透明背景、无底砖**（与已安装 dsh-cua、plugin-recommendations 等插件图标规范一致）；主体为层叠商品图片卡片 + 白色太阳/山形图景，蓝色渐变与相邻插件协调；已用 sharp 渲染 220/36/24/16px 深浅底确认可辨。侧边栏 `SuiteIcon` 同步改为线描层叠图片卡片。
2. **生成比例**：标签删去括号说明改为「生成比例」，由文本框改为下拉选择：跟随平台默认（动态显示当前平台默认比例）、1:1、3:4、4:3、4:5、5:4、2:3、3:2、9:16、16:9、2:1、1:2、自定比例…（自定比例显示输入框）；前后端均新增 `validateAspectRatio`（格式「宽:高」、比例 1:3–3:1）。
3. **功能完整性补充**：
   - 工作台新增**组合套图（多类型一次生成）**：8 种类型张数一次配置，生成单个混合任务；卖点图自动提取对应条数卖点（显式标题优先），A+ 规划失败/卖点提取失败以 `notes` 提示并继续其余类型，详情图在 LLM 不可用时降级为干净底图；组合参考费用按各类型张数估算。
   - 修复详情图无标题时仍生成空白叠加副本的浪费（仅在有标题时添加 overlay）。
   - 新增 Other 自定义平台名称输入（随生成传入）；品牌基因新增「自定义视觉要求」输入并随生成/品牌库存取。
   - 测试扩至 **50+ 断言全绿**（新增组合套图端到端、比例校验、空组合拒绝等）。
