# E-commerce suite (电商套图)

Generates cross-border e-commerce product image suites from product photos, benchmarked against LinkFox's product image suite.

## Workbench page (M5)

- Sidebar entry 「电商套图」 opens the workbench page (registered in `main` slot key `ecom-suite`, sidebar entry `sidebar.panellist` id `ecom-suite`).
- Tabs: 套图制作 / 品牌库 / 合规词库 / 排版素材 / 历史记录 / 模型设置.
- 组合套图: set counts for multiple image types (whiteBg/sellPoint/scene/closeUp/closeUpWhite/sizeChart/detail/aPlus) and generate the whole suite in one task; sellPoint/detail headlines are auto-extracted (detail degrades to clean base modules when the planning route is unavailable).
- 套图制作: link parsing, local file upload (jpg/png/webp ≤10MB saved under the plugin `workspace/inputs/`), path/URL list, product info, platform (with default language & canvas), AI category recognition with candidate override, image type (whiteBg/sellPoint/scene/closeUp/closeUpWhite/sizeChart/aPlus/detail), count, aspect ratio dropdown (platform default, common presets, custom), resolution bucket, output size mode (auto ratio/area or custom pixel W×H with ratio lock toggle and restore-auto), no-text mode, brand gene (color/font style/region/preset), sensitive/replace word libraries, layout material selection, A+ preset/size, size-chart labels, start generation with estimated output count and reference cost in CNY, live task progress with per-item outputs and failed-image retry, and zip download with platform notice.
- 品牌库 / 合规词库 / 排版素材 / 历史记录 tabs manage the persisted stores.
- The Client talks to the Host over same-origin authenticated routes under `/api/ecom-suite/*` (state, models, generate, task, link, category, compliance, brand, words, download, image, upload), so the page and the agent tools share one domain.
- 模型设置 tab: choose one available model for each capability (text = planning + compliance rewrite, vision = category/layout analysis, image = generation/editing). DSH models are discovered from the configured providers; vision only lists models declaring image input. Image generation lists only models declared by the plugin's image adapters (MiniMax, Alibaba Bailian Wan, Volcengine Ark Seedream, Tencent Hunyuan). No free-form model ID input.

## Agent tools (14)

- `ecom_suite_plan` — structured selling-point extraction via the built-in DeepSeek LLM (auto fallback).
- `ecom_suite_generate` — background generation of whiteBg / scene / closeUp / closeUpWhite / sellPoint / sizeChart / aPlus / detail; poll `ecom_suite_status`.
  - Per task: one platform (11 platforms + Other), a brand gene, a layout material, a no-text mode, and optional compliance word libraries.
- `ecom_suite_status` — per-image task status, saved paths, and preview attachments.
- `ecom_suite_retry` — retry one failed image of an in-memory task as a fresh single-image task (after a restart re-submit generation).
- `ecom_suite_composite` — deterministic overlay compositor (text, measurement lines, embedded images, legibility bands; exact pixels; no image-model cost).
- `ecom_suite_platforms` — platform profiles: default language, canvas ratio, image groups, download notice.
- `ecom_suite_category` — level-1 category recognition from 1-3 product images plus the platform candidate list.
- `ecom_suite_brand` — brand gene and the saved brand library (persisted).
- `ecom_suite_words` — sensitive and replace word libraries (persisted).
- `ecom_suite_compliance` — sensitive rewrite first, then deterministic replacement (replacement runs even when the rewrite is unavailable).
- `ecom_suite_material` — layout materials: system library (6 built-in layouts in the point and size pools), personal uploads with layout-term extraction, deletion.
- `ecom_suite_link` — parse a marketplace product link (Amazon, TikTok Shop, Shopee, Etsy) into title, images, and bullets; degrades gracefully when a marketplace blocks the request.
- `ecom_suite_history` — list finished runs (filter by platform) or package one into a zip.
- `ecom_suite_download` — package a run's images into a zip and report the platform upload notice.

## Configuration

Capability model selection lives in plugin Config `models.{text,vision,image}` (each `{ provider, model }`), written by the workbench 模型设置 page through DSH's configEditor. The field is volatile: a saved selection applies to new tasks without remounting the plugin. Each task snapshots its effective models (and retries keep that snapshot); task/history snapshots include `models`.

- Text planning and sensitive-word compliance rewriting share the `text` capability; no separate compliance slot.
- Vision understanding (category recognition, layout-term extraction) runs through DSH's `llm` service with image attachments and only offers DSH models declaring image input.
- Image generation is dispatched through plugin image adapters: MiniMax (existing), DashScope Wan 2.7 (`wan2.7-image`, `wan2.7-image-pro`), Volcengine Ark Seedream 5.5 / 5.0 Pro / 4.0, and Tencent TokenHub `hy-image-v3.5` / `hy-image-v3.5-preview`.
- Credentials: `MINIMAX_API_KEY`, `DASHSCOPE_API_KEY`, `ARK_API_KEY`, `HUNYUAN_API_KEY` via DSH credentials or environment; never stored in Config or returned to the browser. Optional endpoint overrides: `DASHSCOPE_IMAGE_URL`, `ARK_IMAGE_BASE_URL`, `HUNYUAN_IMAGE_BASE_URL`.
- Legacy flat fields (`imageModel`, `planningProvider/Model`, `planningFallback*`) remain honoured only while the corresponding `models.*` value is absent. `visionModel` and `imageFastModel` are deprecated; vision no longer calls MiniMax directly.

Other plugin config: `concurrency`, `minimaxBaseUrl`, `dataDir`.

## How to use

1. Open the workbench from the sidebar 「电商套图」, upload product photos (or use image URLs / the link parser), then configure platform, image type and options and click 开始生成.
2. In a chat, ask: "用这张商品图生成白底主图 / 卖点图" with the photo path, or call the tools directly.
3. Generated images are saved under `ecom-suite/<task id>/` in the session workspace (or the workbench `workspace/` dir) and attached to results.

## Notes and limits

- Generation is billed per successful image by the account of the selected image provider and can take up to 10 minutes per image.
- Image vendors have per-model reference-image and output-area limits; the adapter rejects an unsupported size or too many references before calling the vendor. New vendor models have no reliable reference price yet and show cost as unknown.
- A single image failing does not fail the batch; failures are reported per image.
- sellPoint images render in-image text through the model (interim); A+, size-chart and detail text is deterministic composited.
- Brand presets, word libraries, layout materials, run history, and task snapshots (`data/tasks.json`) are stored under the plugin's `data/` directory and survive restarts; after a restart `ecom_suite_status` / the workbench task view restore the last known state and outputs (preview attachments are re-derived from saved files where available).
- Visual verification of the workbench page requires a running browser session. Real calls to the new image vendors require their own API keys and enabled models; adapter contracts are covered by local HTTP-mock tests.
