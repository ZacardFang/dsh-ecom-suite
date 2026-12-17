# E-commerce suite (电商套图)

Generates cross-border e-commerce product image suites from product photos, benchmarked against LinkFox's product image suite.

## Workbench page (M5)

- Sidebar entry 「电商套图」 opens the workbench page (registered in `main` slot key `ecom-suite`, sidebar entry `sidebar.panellist` id `ecom-suite`).
- Tabs: 套图制作 / 品牌库 / 合规词库 / 排版素材 / 历史记录.
- 组合套图: set counts for multiple image types (whiteBg/sellPoint/scene/closeUp/closeUpWhite/sizeChart/detail/aPlus) and generate the whole suite in one task; sellPoint/detail headlines are auto-extracted (detail degrades to clean base modules when the planning route is unavailable).
- 套图制作: link parsing, local file upload (jpg/png/webp ≤10MB saved under the plugin `workspace/inputs/`), path/URL list, product info, platform (with default language & canvas), AI category recognition with candidate override, image type (whiteBg/sellPoint/scene/closeUp/closeUpWhite/sizeChart/aPlus/detail), count, aspect ratio dropdown (platform default, common presets, custom), resolution bucket, output size mode (auto ratio/area or custom pixel W×H with ratio lock toggle and restore-auto), no-text mode, brand gene (color/font style/region/preset), sensitive/replace word libraries, layout material selection, A+ preset/size, size-chart labels, start generation with estimated output count and reference cost in CNY, live task progress with per-item outputs and failed-image retry, and zip download with platform notice.
- 品牌库 / 合规词库 / 排版素材 / 历史记录 tabs manage the persisted stores.
- The Client talks to the Host over same-origin authenticated routes under `/api/ecom-suite/*` (state, generate, task, link, category, compliance, brand, words, download, image, upload), so the page and the agent tools share one domain.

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

Model slots are user-specifiable in the plugin configuration row: `imageModel`, `imageFastModel`, `visionModel`, `planningProvider` / `planningModel` (+ `planningFallbackProvider` / `planningFallbackModel`), `concurrency`, `minimaxBaseUrl`, `dataDir`.
The MiniMax API key is read from the `MINIMAX_API_KEY` credential or environment variable; it is never stored in configuration.

## How to use

1. Open the workbench from the sidebar 「电商套图」, upload product photos (or use image URLs / the link parser), then configure platform, image type and options and click 开始生成.
2. In a chat, ask: "用这张商品图生成白底主图 / 卖点图" with the photo path, or call the tools directly.
3. Generated images are saved under `ecom-suite/<task id>/` in the session workspace (or the workbench `workspace/` dir) and attached to results.

## Notes and limits

- Generation is billed per successful image by your MiniMax account and can take up to 10 minutes per image.
- A single image failing does not fail the batch; failures are reported per image.
- sellPoint images render in-image text through the model (interim); A+, size-chart and detail text is deterministic composited.
- Brand presets, word libraries, layout materials, run history, and task snapshots (`data/tasks.json`) are stored under the plugin's `data/` directory and survive restarts; after a restart `ecom_suite_status` / the workbench task view restore the last known state and outputs (preview attachments are re-derived from saved files where available).
- Visual verification of the workbench page and live image generation require a running browser session and a configured `MINIMAX_API_KEY`; they remain unverified in this environment.
