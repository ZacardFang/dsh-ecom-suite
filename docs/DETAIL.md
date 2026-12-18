# E-commerce suite

Turn one product photo into a complete set of marketplace-ready images.

Upload product photos or paste a product link, add product details and choose a marketplace. E-commerce suite generates white-background, selling-point, lifestyle, close-up, close-up-on-white, size-chart, detail and A+ module images in one run. Use the visual workbench, or ask the agent in chat to generate them for you.

## What you can do

- **Generate the whole set**: pick several image types and counts, then generate a complete listing image set in one task. Watch per-image progress, retry individual failures, and download the finished set as a zip.
- **Match the marketplace**: supports Amazon, TikTok Shop, Shopee, Lazada, Ozon, Temu, AliExpress, Walmart, eBay, Mercado Libre, Wildberries, Pinduoduo, Douyin and Taobao, plus a custom platform. Default language, canvas ratios, available image types and style guidance are applied automatically.
- **Keep the brand consistent**: save brand colors, font style, sales region and language presets, then reuse them for every generation.
- **Let the agent help**: recognize the platform category, extract selling points, plan an A+ storyboard, rewrite sensitive wording with an AI word library, and auto-replace terms with a replacement library.
- **Reuse layouts**: use built-in templates for selling-point, A+ and size-chart images, or upload a layout reference image to apply a consistent composition.
- **Get precise text where it matters**: size-chart labels, detail headlines and A+ titles/body are composited locally for exact pixels and reliable text. Selling-point titles are rendered by the image model.

## Getting started

1. Open **电商套图 (E-commerce suite)** from the DSH sidebar.
2. Upload product photos, or paste an Amazon, TikTok Shop, Shopee or Etsy product link to import them.
3. Choose a marketplace, image types and counts, then add product information. Optionally apply a brand preset, compliance libraries and a layout material.
4. Open **Model settings**, choose a model for text, vision and image generation, then save.
5. Click **Start generation**, preview images on the right, and download the complete set when finished.

You can also say in chat: “Create an Amazon English image suite from this product photo: one white-background image, three selling-point images, and a size chart labeled W 5.5 in / H 23.4 in.”

## Model configuration

- **Text model**: shared by selling-point extraction, detail headlines, A+ storyboarding and sensitive-word rewriting. Options come from DSH models configured under Settings → Models.
- **Vision**: category recognition and layout-term extraction. Only DSH models that declare image input are listed.
- **Image generation**: supports MiniMax H3 Image, Alibaba Cloud Bailian Wan 2.7, Volcengine Ark Seedream 5.5 / 5.0 Pro / 4.0, and Tencent Hunyuan Image 3.5.

Each image provider needs its own API key: `MINIMAX_API_KEY`, `DASHSCOPE_API_KEY`, `ARK_API_KEY` or `HUNYUAN_API_KEY`, stored in DSH credentials or environment variables. A saved model selection applies to new tasks immediately; running tasks keep the model snapshot captured when they started.

## Good to know

- Image generation is billed by the selected provider's rules. Only some models have a reference price; others show "no official reference price".
- Platform rules are a maintained reference — verify the latest requirements in each marketplace's seller center before publishing.
- Text in selling-point images is rendered by the image model and should be reviewed before publishing. Size-chart, detail and A+ text are composited locally for better control.
- Marketplace link parsing can be blocked by anti-scraping measures; upload images manually as a fallback.
- Single-user local use only; no shared team asset library. Single-image retry works only while the plugin process is still running.
- Requires DSH `^0.3.0-rc.3` (compatible with 0.3.0-rc.3, 0.3.0-rc.4 and later 0.3.x).
