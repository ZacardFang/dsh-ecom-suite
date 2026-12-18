import { createSuite } from './src/suite.js'
import { createCompositeTool, createGenerateTool, createPlanTool, createRetryTool, createStatusTool } from './src/tools.js'
import {
  createBrandTool,
  createCategoryTool,
  createComplianceTool,
  createPlatformTool,
  createWordLibraryTool,
} from './src/tools-m3.js'
import {
  createDownloadTool,
  createHistoryTool,
  createLinkTool,
  createMaterialTool,
} from './src/tools-m4.js'
import { createStore } from './src/store.js'
import { createWorkbench } from './src/workbench.js'
import z from '@deepseek-ai/schemastery'

export const inject = ['tools', 'attachments', 'webServer']

function modelRoute(description) {
  return z.object({
    provider: z.string().required().description('Provider id: a DSH provider id for text/vision, or a plugin image adapter id such as minimax-image.'),
    model: z.string().required().description('Model id from that provider.'),
  }).description(description)
}

/** User-editable per-capability model routes and runtime limits. */
export const Config = z.object({
  models: z.object({
    text: modelRoute('Text capability: selling-point extraction, A+ storyboard, detail titles, sensitive-word rewrite (DSH provider/model).'),
    vision: modelRoute('Vision capability: category recognition and layout-term extraction (DSH provider/model declaring image input).'),
    image: modelRoute('Image capability: suite image generation/editing (plugin image adapter/model).'),
  })
    .default(undefined)
    .volatile()
    .description('Capability model selection maintained by the workbench Model settings page. Applies to new tasks immediately without remounting the plugin.'),
  minimaxBaseUrl: z.string().default('https://api.minimax.cn').description('MiniMax OpenAPI base URL.'),
  imageModel: z.string().default('MiniMax-H3-Image').description('Deprecated legacy MiniMax image model. Used only when models.image is absent.'),
  imageFastModel: z.string().default('MiniMax-H3-Image-Highspeed').description('Deprecated legacy field; not used by generation.'),
  visionModel: z.string().default('DeepSeek-Flash').description('Deprecated legacy field. Vision now uses models.vision through the DSH LLM service.'),
  planningProvider: z.string().default('deepseek-account').description('Deprecated legacy text provider. Used only when models.text is absent.'),
  planningModel: z.string().default('deepseek-flash').description('Deprecated legacy text model. Used only when models.text is absent.'),
  planningFallbackProvider: z.string().default('magpie').description('Deprecated legacy fallback text provider (legacy text config only).'),
  planningFallbackModel: z.string().default('opencode-go/glm-5.3-flash').description('Deprecated legacy fallback text model (legacy text config only).'),
  concurrency: z.number().min(1).max(8).default(3).description('Per-task image concurrency (1-8).'),
  dataDir: z.string().description('Optional data directory for brand/word/material/history persistence.').required(false),
})
export function apply(ctx, config) {
  const store = createStore({ dataDir: config?.dataDir })
  const suite = createSuite(ctx, config, store)
  ctx.effect(() => ctx.tools.register(createGenerateTool(suite)), 'ecom-suite.generate')
  ctx.effect(() => ctx.tools.register(createPlanTool(suite)), 'ecom-suite.plan')
  ctx.effect(() => ctx.tools.register(createStatusTool(suite)), 'ecom-suite.status')
  ctx.effect(() => ctx.tools.register(createRetryTool(suite)), 'ecom-suite.retry')
  ctx.effect(() => ctx.tools.register(createCompositeTool(suite)), 'ecom-suite.composite')
  ctx.effect(() => ctx.tools.register(createPlatformTool(suite)), 'ecom-suite.platforms')
  ctx.effect(() => ctx.tools.register(createCategoryTool(suite)), 'ecom-suite.category')
  ctx.effect(() => ctx.tools.register(createBrandTool(suite, store)), 'ecom-suite.brand')
  ctx.effect(() => ctx.tools.register(createWordLibraryTool(suite, store)), 'ecom-suite.words')
  ctx.effect(() => ctx.tools.register(createComplianceTool(suite, store)), 'ecom-suite.compliance')
  ctx.effect(() => ctx.tools.register(createMaterialTool(suite, store)), 'ecom-suite.material')
  ctx.effect(() => ctx.tools.register(createLinkTool(suite)), 'ecom-suite.link')
  ctx.effect(() => ctx.tools.register(createHistoryTool(suite, store)), 'ecom-suite.history')
  ctx.effect(() => ctx.tools.register(createDownloadTool(suite)), 'ecom-suite.download')
  const workbench = createWorkbench(ctx, suite, store)
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: workbench.routePrefix,
        handler: workbench.handle,
      }),
    'ecom-suite.workbench',
  )
  ctx.effect(() => () => suite.dispose(), 'ecom-suite.dispose')
}
