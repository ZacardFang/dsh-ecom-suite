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

/** User-editable per-purpose model slots and runtime limits. */
export const Config = z.object({
  minimaxBaseUrl: z.string().default('https://api.minimax.cn').description('MiniMax OpenAPI base URL.'),
  imageModel: z.string().default('MiniMax-H3-Image').description('Image slot: suite generation model.'),
  imageFastModel: z.string().default('MiniMax-H3-Image-Highspeed').description('Image slot: draft/preview model.'),
  visionModel: z.string().default('DeepSeek-Flash').description('Vision slot: category recognition and layout-term extraction.'),
  planningProvider: z.string().default('deepseek-account').description('Text planning LLM provider route (DSH built-in).'),
  planningModel: z.string().default('deepseek-flash').description('Text planning model.'),
  planningFallbackProvider: z.string().default('magpie').description('Fallback text planning provider route.'),
  planningFallbackModel: z.string().default('opencode-go/glm-5.3-flash').description('Fallback text planning model.'),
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
