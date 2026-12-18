// Capability routing, model settings API, DSH text/vision calls and the new
// domestic image adapters. No real vendor credentials are needed: DSH LLM
// streaming is faked and every image vendor is a local HTTP mock.
import http from 'node:http'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { createSuite } = await import(ROOT + '/src/suite.js')
const { createStore } = await import(ROOT + '/src/store.js')
const { createWorkbench } = await import(ROOT + '/src/workbench.js')
const { resolveModelRoutes } = await import(ROOT + '/src/models.js')
const { resolveImagePixelSize, IMAGE_PROVIDERS, findImageModel } = await import(ROOT + '/src/image-catalog.js')
const { Config } = await import(ROOT + '/index.js')

const TMP = path.join(os.tmpdir(), 'ecom-suite-models-test')
await fs.rm(TMP, { recursive: true, force: true })
await fs.mkdir(TMP, { recursive: true })
const wsDir = path.join(TMP, 'ws')
await fs.mkdir(wsDir, { recursive: true })
await fs.writeFile(path.join(wsDir, 'product.jpg'), Buffer.from('fake-jpeg-product'))
const pngBytes = Buffer.from('fake-png-output')
const dataUrl = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-product').toString('base64')

function assert(cond, msg) {
  if (!cond) {
    console.error('ASSERT FAIL:', msg)
    process.exitCode = 1
  } else console.log('ok -', msg)
}

// ---------------------------------------------------------------------------
// 1. Pure capability-routing and pixel-size behavior
// ---------------------------------------------------------------------------
const explicit = resolveModelRoutes({
  models: {
    text: { provider: 'p-text', model: 'm-text' },
    vision: { provider: 'p-vision', model: 'm-vision' },
    image: { provider: 'dashscope', model: 'wan2.7-image' },
  },
  legacy: { planningProvider: 'legacy-p', planningModel: 'legacy-m', imageModel: 'MiniMax-H3-Image' },
})
assert(explicit.text.length === 1 && explicit.text[0].provider === 'p-text', 'new text capability overrides legacy primary and drops legacy fallback')
assert(explicit.vision[0].model === 'm-vision' && explicit.image[0].provider === 'dashscope', 'new vision/image selections resolve by capability')

const legacy = resolveModelRoutes({
  legacy: {
    planningProvider: 'legacy-p', planningModel: 'legacy-m',
    planningFallbackProvider: 'legacy-fp', planningFallbackModel: 'legacy-fm',
    imageModel: 'MiniMax-H3-Image-Highspeed', visionModel: 'DeepSeek-Flash',
  },
})
assert(legacy.text.length === 2 && legacy.text[1].provider === 'legacy-fp', 'legacy text config keeps its fallback route')
assert(legacy.vision[0].provider === 'deepseek-account' && legacy.vision[0].model === 'deepseek-flash', 'vision defaults to a DSH vision route, not the retired MiniMax direct vision path')
assert(legacy.image[0].model === 'MiniMax-H3-Image-Highspeed', 'legacy image model remains the default until the model page is saved')

const routeModel = findImageModel('dashscope', 'wan2.7-image')
assert(resolveImagePixelSize({ model: routeModel, aspectRatio: '16:9', area: '2K' }).size === '2720x1536', 'area/aspect ratio converts to a provider pixel size')
let sizeErr = null
try { resolveImagePixelSize({ model: routeModel, aspectRatio: '1:1', area: '4K' }) } catch (e) { sizeErr = e.message }
assert(sizeErr && /最高支持/.test(sizeErr), 'a model area cap rejects an unsupported resolution bucket with a clear message')

// Config schema: models is optional for legacy rows, but complete if written.
const rawConfig = Config({})
assert(typeof rawConfig.models?.get === 'function' && rawConfig.models.get() === undefined, 'models is a volatile optional config field')
let schemaErr = null
try { Config({ models: { text: { provider: 'p', model: 'm' } } }) } catch (e) { schemaErr = e.message }
assert(schemaErr && /vision/.test(schemaErr), 'a partial capability selection is rejected by the Config schema')

// ---------------------------------------------------------------------------
// 2. Local mock vendors and fake DSH services
// ---------------------------------------------------------------------------
let vendorCalls = []
let serverPort = 0
const base = () => `http://127.0.0.1:${serverPort}`
const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/out.png') {
    res.writeHead(200, { 'content-type': 'image/png', 'content-length': pngBytes.length })
    res.end(pngBytes)
    return
  }
  if (req.method === 'POST') {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    if (req.url === '/dashscope') {
      vendorCalls.push({ kind: 'dashscope', auth: req.headers.authorization, body })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        request_id: 'req-dash',
        output: {
          choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: [{ type: 'image', image: base() + '/out.png' }] } }],
          finished: true,
        },
        usage: { image_count: 1, size: '2048*2048', total_tokens: 12 },
      }))
      return
    }
    if (req.url === '/ark/api/v3/images/generations') {
      vendorCalls.push({ kind: 'ark', auth: req.headers.authorization, body })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        model: body.model,
        created: 123,
        data: [{ url: base() + '/out.png', size: body.size }],
        usage: { generated_images: 1 },
      }))
      return
    }
    if (req.url === '/hunyuan/generation' || req.url === '/hunyuan/v35-generation') {
      vendorCalls.push({ kind: 'hunyuan', path: req.url, auth: req.headers.authorization, body })
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id: 'trace-1',
        created: 123,
        model: body.model,
        choices: [{
          index: 0,
          delta: { type: 'image', image: { url: base() + '/out.png', width: 2048, height: 2048, source: 'generate', tool_call_id: 'generate@call_0' } },
          finish_reason: null,
        }],
        tokenhub_usage: { total_tokens: 99 },
        request_id: 'req-hy',
      }))
      return
    }
  }
  res.writeHead(404)
  res.end()
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
serverPort = server.address().port

process.env.DASHSCOPE_IMAGE_URL = base() + '/dashscope'
process.env.ARK_IMAGE_BASE_URL = base() + '/ark/api/v3'
process.env.HUNYUAN_IMAGE_BASE_URL = base() + '/hunyuan'
delete process.env.MINIMAX_API_KEY

const credentials = {
  MINIMAX_API_KEY: 'mini-key',
  DASHSCOPE_API_KEY: 'dash-key',
  ARK_API_KEY: 'ark-key',
  HUNYUAN_API_KEY: 'hy-key',
}
const savedAttachments = []
const attachments = {
  async saveImage(input) {
    savedAttachments.push({ name: input.name, mediaType: input.mediaType, bytes: input.data.length })
    return { attachmentId: 'att-' + savedAttachments.length, mediaType: input.mediaType, bytes: input.data.length, width: 100, height: 100 }
  },
}

const llmCalls = []
const llm = {
  listProviders() {
    return [
      { id: 'deepseek-account', name: 'DeepSeek' },
      { id: 'minimax', name: 'MiniMax' },
      { id: 'text-only', name: 'Text Only' },
      { id: 'broken', name: 'Broken Provider' },
    ]
  },
  async listModels(provider) {
    if (provider === 'deepseek-account') {
      return [
        { provider, id: 'deepseek-flash', name: 'DeepSeek Flash', inputModalities: ['text', 'image'] },
        { provider, id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', inputModalities: ['text'] },
      ]
    }
    if (provider === 'minimax') {
      return [
        { provider, id: 'MiniMax-M3', name: 'MiniMax M3', inputModalities: ['text', 'image'] },
        { provider, id: 'MiniMax-M2.7', name: 'MiniMax M2.7', inputModalities: ['text'] },
      ]
    }
    if (provider === 'text-only') return [{ provider, id: 'chat-only', name: 'Chat Only', inputModalities: ['text'] }]
    if (provider === 'broken') throw new Error('catalog offline')
    return []
  },
  async *stream(options) {
    llmCalls.push(options)
    if (options.provider === 'legacy-fail') {
      const error = new Error('missing credential for legacy-fail')
      error.code = 'MISSING_CREDENTIAL'
      throw error
    }
    const system = String(options.system ?? '')
    let text = '{}'
    if (system.includes('类目识别助手')) {
      text = '```json\n{"categoryId":"Home & Kitchen","name":"Home & Kitchen","confidence":0.93,"reason":"chair"}\n```'
    } else if (system.includes('排版分析师')) {
      text = '{"layoutTerm":"标题居中偏上，商品居中，底部留白","orientation":"square","structure":"标题-商品-留白"}'
    } else if (system.includes('Listing 顾问')) {
      text = '{"points":[{"title":"Fast Heating","description":"heats in seconds","visual":"warm room"}]}'
    } else if (system.includes('A+ 页面策划')) {
      text = '{"modules":[{"headline":"Fast Heat","body":"warm quickly","visual":"warm room"}]}'
    } else if (system.includes('合规改写助手')) {
      text = '{"text":"更合规的表述"}'
    }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'finish', reason: { kind: 'stop' } }
  },
}

const stored = {
  minimaxBaseUrl: base(),
  concurrency: 2,
  // Legacy defaults the plugin would receive from the Config schema.
  imageModel: 'MiniMax-H3-Image',
  planningProvider: 'deepseek-account',
  planningModel: 'deepseek-flash',
  planningFallbackProvider: 'magpie',
  planningFallbackModel: 'opencode-go/glm-5.3-flash',
  models: undefined,
}
const config = {
  minimaxBaseUrl: stored.minimaxBaseUrl,
  concurrency: 2,
  get models() { return { get: () => stored.models } },
  get planningProvider() { return stored.planningProvider },
  get planningModel() { return stored.planningModel },
  get planningFallbackProvider() { return stored.planningFallbackProvider },
  get planningFallbackModel() { return stored.planningFallbackModel },
  get imageModel() { return stored.imageModel },
}
const entry = { id: 'include:ecom-suite' }
const configEditor = {
  async edit(targetEntry, change) {
    if (targetEntry !== entry) throw new Error('unexpected config entry')
    const next = change(JSON.parse(JSON.stringify(stored)))
    Object.assign(stored, next)
  },
}
const ctx = {
  fiber: { entry },
  get(name) {
    if (name === 'llm') return llm
    if (name === 'attachments') return attachments
    if (name === 'credentials') return { resolve: async (key) => credentials[key] ? { value: credentials[key], source: 'store' } : undefined }
    if (name === 'configEditor') return configEditor
    return undefined
  },
}

const suite = createSuite(ctx, config, createStore({ dataDir: path.join(TMP, 'data') }))
const workspaceDir = path.join(TMP, 'workbench-ws')
await fs.mkdir(workspaceDir, { recursive: true })
await fs.copyFile(path.join(wsDir, 'product.jpg'), path.join(workspaceDir, 'product.jpg'))
const workbench = createWorkbench(ctx, suite, createStore({ dataDir: path.join(TMP, 'wbdata') }), { workspaceDir })
const wbServer = http.createServer((req, res) => workbench.handle(req, res))
await new Promise((resolve) => wbServer.listen(0, '127.0.0.1', resolve))
const wbBase = `http://127.0.0.1:${wbServer.address().port}/api/ecom-suite`
const getJson = async (pathname) => { const r = await fetch(wbBase + pathname); return [r.status, await r.json()] }
const postJson = async (pathname, payload) => { const r = await fetch(wbBase + pathname, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }); return [r.status, await r.json()] }

async function wait(id) {
  for (let i = 0; i < 200; i++) {
    const task = await suite.taskStatus(id)
    if (task && ['completed', 'partial', 'failed'].includes(task.status)) return task
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
  throw new Error('timeout waiting for ' + id)
}

// ---------------------------------------------------------------------------
// 3. Model settings discovery + save through the workbench API
// ---------------------------------------------------------------------------
let [status, detail] = await getJson('/models')
assert(status === 200 && detail.capabilities.length === 3, 'models API returns exactly three capabilities')
assert(detail.capabilities.map((cap) => cap.id).join(',') === 'text,vision,image', 'capability ids are text, vision, image (planning + compliance merged)')
assert(detail.editable === true && typeof detail.editableIssue === 'string', 'models API reports whether page editing is available')
assert(detail.warnings.some((warning) => /Broken Provider/.test(warning)), 'a provider catalog failure becomes a warning, not a page failure')

const textCap = detail.capabilities.find((cap) => cap.id === 'text')
const visionCap = detail.capabilities.find((cap) => cap.id === 'vision')
const imageCap = detail.capabilities.find((cap) => cap.id === 'image')
const textModels = textCap.options.flatMap((group) => group.models.map((model) => group.provider + '/' + model.id))
const visionModels = visionCap.options.flatMap((group) => group.models.map((model) => group.provider + '/' + model.id))
assert(textModels.includes('deepseek-account/deepseek-v4-pro') && textModels.includes('text-only/chat-only'), 'text options list DSH configured chat models (including text-only provider)')
assert(!textModels.includes('broken/anything') && textCap.options.flatMap((g) => g.models).every((m) => Array.isArray(m.inputModalities) ? m.inputModalities.includes('text') : true), 'explicitly non-text models are excluded from the text slot')
assert(visionModels.includes('deepseek-account/deepseek-flash') && visionModels.includes('minimax/MiniMax-M3'), 'vision options include models declaring image input')
assert(!visionModels.includes('deepseek-account/deepseek-v4-pro') && !visionModels.includes('minimax/MiniMax-M2.7') && !visionModels.includes('text-only/chat-only'), 'vision options exclude models without declared image input')
assert(imageCap.options.length === IMAGE_PROVIDERS.length && imageCap.options.some((g) => g.provider === 'dashscope') && imageCap.options.some((g) => g.provider === 'ark') && imageCap.options.some((g) => g.provider === 'hunyuan'), 'image options include MiniMax plus the three domestic vendors')
assert(imageCap.options.every((g) => g.credentialReady === true), 'image options report credential readiness without returning the secret')
assert(textCap.valid && visionCap.valid && imageCap.valid, 'legacy/default effective routes are valid for this profile')
assert(textCap.value.provider === 'deepseek-account' && textCap.value.model === 'deepseek-flash', 'text default remains the legacy planning route until saved')

const beforeInvalid = JSON.stringify(stored.models)
let [badStatus, badBody] = await postJson('/models', { models: {
  text: { provider: 'deepseek-account', model: 'deepseek-v4-pro' },
  vision: { provider: 'deepseek-account', model: 'deepseek-v4-pro' },
  image: { provider: 'minimax-image', model: 'MiniMax-H3-Image' },
} })
assert(badStatus === 400 && /视觉理解/.test(badBody.error || ''), 'saving a text-only model into vision is rejected with the capability name')
assert(JSON.stringify(stored.models) === beforeInvalid, 'rejected selection does not mutate the saved config')

let [saveStatus, saved] = await postJson('/models', { models: {
  text: { provider: 'deepseek-account', model: 'deepseek-v4-pro' },
  vision: { provider: 'minimax', model: 'MiniMax-M3' },
  image: { provider: 'dashscope', model: 'wan2.7-image' },
} })
assert(saveStatus === 200 && saved.ok === true && saved.capabilities.find((cap) => cap.id === 'text').value.model === 'deepseek-v4-pro', 'valid capability selection saves through configEditor and the response echoes the new effective value')
assert(stored.models.text.model === 'deepseek-v4-pro' && stored.models.vision.model === 'MiniMax-M3' && stored.models.image.provider === 'dashscope', 'saved models land in the plugin Config models block')
assert(suite.modelSelection().text.provider === 'deepseek-account' && suite.settings.imageModel === 'wan2.7-image', 'volatile config snapshot is read immediately by the suite')

// ---------------------------------------------------------------------------
// 4. Text and vision now read the capability routes per operation
// ---------------------------------------------------------------------------
llmCalls.length = 0
const points = await suite.planPoints({ productInfo: 'portable heater', maxPoints: 2 })
assert(points.length === 1 && points[0].title === 'Fast Heating', 'text planning call returns parsed points')
assert(llmCalls.at(-1).provider === 'deepseek-account' && llmCalls.at(-1).model === 'deepseek-v4-pro', 'text planning uses the saved text model instead of legacy fields')

const compliance = await suite.applyCompliance({
  text: '100% safe',
  sensitiveLibrary: { words: ['100%'] },
})
assert(compliance.report.rewritten && compliance.text === '更合规的表述', 'compliance rewrite succeeds with the shared text capability')
assert(llmCalls.at(-1).provider === 'deepseek-account' && llmCalls.at(-1).model === 'deepseek-v4-pro', 'compliance rewrite uses the same text capability route')

const savedBeforeVision = savedAttachments.length
llmCalls.length = 0
const recognized = await suite.recognize({ platform: 'Amazon', images: ['product.jpg'], productInfo: 'chair', cwd: wsDir })
assert(recognized.ok && recognized.categoryId === 'Home & Kitchen', 'category recognition parses the DSH vision model JSON')
assert(llmCalls.at(-1).provider === 'minimax' && llmCalls.at(-1).model === 'MiniMax-M3', 'category recognition uses the saved vision provider/model')
const visionMessage = llmCalls.at(-1).messages[0]
assert(visionMessage.content.some((block) => block.type === 'image' && block.attachment?.attachmentId), 'vision call sends a DSH image attachment block')
assert(savedAttachments.length === savedBeforeVision + 1 && savedAttachments.at(-1).mediaType === 'image/jpeg', 'image data URL is persisted as a DSH attachment before the call')

llmCalls.length = 0
const layout = await suite.analyzeLayout({ image: dataUrl })
assert(layout.ok && /标题居中/.test(layout.layoutTerm), 'layout extraction returns the parsed layout term')
assert(llmCalls.at(-1).provider === 'minimax' && llmCalls.at(-1).model === 'MiniMax-M3', 'layout extraction also uses the vision capability route')
assert(llmCalls.at(-1).messages[0].content.some((block) => block.type === 'image'), 'layout extraction passes the reference image as an attachment')

// A legacy text config still falls back when the first route is missing credentials.
const legacySuite = createSuite(ctx, {
  minimaxBaseUrl: base(),
  planningProvider: 'legacy-fail', planningModel: 'legacy-model',
  planningFallbackProvider: 'deepseek-account', planningFallbackModel: 'deepseek-flash',
}, null)
llmCalls.length = 0
const legacyPoints = await legacySuite.planPoints({ productInfo: 'demo', maxPoints: 1 })
assert(legacyPoints.length === 1 && llmCalls.length === 2 && llmCalls[0].provider === 'legacy-fail' && llmCalls[1].model === 'deepseek-flash', 'legacy text fallback still triggers on a credential-class error')

// ---------------------------------------------------------------------------
// 5. New image adapters, request translation and pixel-size handling
// ---------------------------------------------------------------------------
const refs = await suite.resolveRefs(['product.jpg'], workspaceDir)
const twoRefs = await suite.resolveRefs(['product.jpg', 'product.jpg'], workspaceDir)
const items = suite.buildItems({ type: 'whiteBg', count: 1 }).map((item) => ({ ...item, aspectRatio: '1:1', area: '2K' }))

vendorCalls = []
const dashTask = suite.startTask({ type: 'whiteBg', refs, items, cwd: workspaceDir, platform: 'Amazon' })
// Changing the config right after start must not affect this running task.
stored.models.image = { provider: 'ark', model: 'doubao-seedream-5-5-261028' }
const dashDone = await wait(dashTask.id)
assert(dashDone.status === 'completed', 'DashScope task completes against the mock')
const dashCall = vendorCalls.find((call) => call.kind === 'dashscope')
assert(dashCall && dashCall.auth === 'Bearer dash-key' && dashCall.body.model === 'wan2.7-image', 'DashScope request uses its own credential and selected model')
const dashContent = dashCall.body.input.messages[0].content
assert(dashContent[0].image.startsWith('data:image/jpeg;base64,') && typeof dashContent.at(-1).text === 'string', 'DashScope request packs reference images and prompt into input.messages content')
assert(dashCall.body.parameters.size === '2048*2048' && dashCall.body.parameters.n === 1 && dashCall.body.parameters.watermark === false, 'DashScope request passes computed size and single image parameters')
assert(dashDone.model === 'wan2.7-image' && dashDone.models.image.provider === 'dashscope' && dashDone.models.text.model === 'deepseek-v4-pro', 'task snapshot records all capability selections and keeps the image used for the task')
assert(/\.png$/.test(dashDone.items[0].outputs[0].path), 'provider PNG output is saved with the right extension')
const dashFile = path.join(workspaceDir, dashDone.items[0].outputs[0].path)
assert((await fs.stat(dashFile)).size === pngBytes.length, 'DashScope output bytes were downloaded and saved')

vendorCalls = []
const arkItems = suite.buildItems({ type: 'whiteBg', count: 1 }).map((item) => ({ ...item, aspectRatio: '16:9', area: '2K' }))
const arkTask = suite.startTask({ type: 'whiteBg', refs: twoRefs, items: arkItems, cwd: workspaceDir, platform: 'Amazon' })
const arkDone = await wait(arkTask.id)
assert(arkDone.status === 'completed', 'Ark Seedream task completes against the mock')
const arkCall = vendorCalls.find((call) => call.kind === 'ark')
assert(arkCall && arkCall.auth === 'Bearer ark-key' && arkCall.body.model === 'doubao-seedream-5-5-261028', 'Ark request uses ARK_API_KEY and the selected Seedream model')
assert(Array.isArray(arkCall.body.image) && arkCall.body.image.length === 2 && arkCall.body.image.every((url) => url.startsWith('data:image/jpeg;base64,')), 'Ark sends multiple references as the documented image array')
assert(arkCall.body.size === '2720x1536' && arkCall.body.response_format === 'url' && arkCall.body.watermark === false && arkCall.body.prompt.includes('跨境电商'), 'Ark request carries computed WxH, prompt, URL response mode and no watermark')
assert(arkDone.items[0].outputs[0].width === 2720 && arkDone.items[0].outputs[0].height === 1536, 'Ark output dimensions are parsed from the returned size')

vendorCalls = []
stored.models.image = { provider: 'hunyuan', model: 'hy-image-v3.5' }
const hyTask = suite.startTask({ type: 'whiteBg', refs, items, cwd: workspaceDir, platform: 'Amazon' })
const hyDone = await wait(hyTask.id)
assert(hyDone.status === 'completed', 'Tencent Hunyuan task completes against the mock')
const hyCall = vendorCalls.find((call) => call.kind === 'hunyuan')
assert(hyCall && hyCall.auth === 'Bearer hy-key' && hyCall.body.model === 'hy-image-v3.5', 'Hunyuan request uses HUNYUAN_API_KEY and the selected model')
assert(hyCall.body.task_type === 'image2image' && typeof hyCall.body.generation_mode === 'undefined' && hyCall.body.size === '2048x2048', 'Hy-Image-3.5 request sets task_type=image2image, omits generation_mode and sends explicit size')
assert(Array.isArray(hyCall.body.messages[0].content) && hyCall.body.messages[0].content[0].type === 'text' && hyCall.body.messages[0].content[1].type === 'image_url' && hyCall.body.messages[0].content[1].image_url.url.startsWith('data:image/'), 'Hunyuan request uses Chat/Messages text + image_url content blocks')
assert(hyDone.items[0].outputs[0].width === 2048 && hyDone.models.image.provider === 'hunyuan', 'Hunyuan result dimensions and snapshot are recorded')

// Preview uses the model-specific /v35-generation endpoint and omits task_type.
vendorCalls = []
stored.models.image = { provider: 'hunyuan', model: 'hy-image-v3.5-preview' }
const previewTask = suite.startTask({ type: 'whiteBg', refs, items, cwd: workspaceDir, platform: 'Amazon' })
const previewDone = await wait(previewTask.id)
assert(previewDone.status === 'completed', 'Hunyuan preview task completes against the mock')
const previewCall = vendorCalls.find((call) => call.kind === 'hunyuan')
assert(previewCall && previewCall.path === '/hunyuan/v35-generation' && typeof previewCall.body.task_type === 'undefined', 'Hunyuan preview posts to v35-generation and omits the final-only task_type')
stored.models.image = { provider: 'hunyuan', model: 'hy-image-v3.5' }

// a model that does not support 4K fails before any vendor request
vendorCalls = []
stored.models.image = { provider: 'hunyuan', model: 'hy-image-v3.5' }
const badSize = suite.buildItems({ type: 'whiteBg', count: 1 }).map((item) => ({ ...item, aspectRatio: '1:1', area: '4K' }))
const badSizeTask = suite.startTask({ type: 'whiteBg', refs, items: badSize, cwd: workspaceDir, platform: 'Amazon' })
const badSizeDone = await wait(badSizeTask.id)
assert(badSizeDone.status === 'failed' && /最高支持/.test(badSizeDone.items[0].error || '') && vendorCalls.length === 0, 'unsupported 4K is rejected before the vendor API is called')

// missing credential for the selected image provider produces a named error
vendorCalls = []
const savedHyKey = credentials.HUNYUAN_API_KEY
delete credentials.HUNYUAN_API_KEY
const noKeyTask = suite.startTask({ type: 'whiteBg', refs, items, cwd: workspaceDir, platform: 'Amazon' })
const noKeyDone = await wait(noKeyTask.id)
assert(noKeyDone.status === 'failed' && /HUNYUAN_API_KEY/.test(noKeyDone.items[0].error || ''), 'missing image provider credential names the exact credential key')
credentials.HUNYUAN_API_KEY = savedHyKey

// state echoes effective models and the image capability is settings-driven
const [, wbState] = await getJson('/state')
assert(wbState && wbState.settings.models && wbState.settings.models.image.provider === 'hunyuan' && wbState.settings.imageModel === 'hy-image-v3.5', 'workbench state reflects the effective capability models')

// restore saved state to the model page's selected DashScope image for a fresh GET
stored.models.image = { provider: 'dashscope', model: 'wan2.7-image' }
const [, after] = await getJson('/models?refresh=1')
assert(after.capabilities.find((cap) => cap.id === 'image').value.provider === 'dashscope', 'GET models reflects saved image capability selection')

// ---------------------------------------------------------------------------
// 6. Retry keeps the original task's snapshot even after config changes
// ---------------------------------------------------------------------------
// Use a tiny local failure switch: missing credential simulates a failed item,
// then restore and retry to verify the retried task still uses its snapshot.
const keyBefore = credentials.DASHSCOPE_API_KEY
delete credentials.DASHSCOPE_API_KEY
vendorCalls = []
const retrySource = suite.startTask({
  type: 'whiteBg',
  refs,
  items: suite.buildItems({ type: 'whiteBg', count: 1 }).map((item) => ({ ...item, aspectRatio: '1:1', area: '2K' })),
  cwd: workspaceDir,
  platform: 'Amazon',
})
const failed = await wait(retrySource.id)
assert(failed.status === 'failed' && /DASHSCOPE_API_KEY/.test(failed.items[0].error || ''), 'credential failure happens before the vendor request')
credentials.DASHSCOPE_API_KEY = keyBefore
stored.models.image = { provider: 'minimax-image', model: 'MiniMax-H3-Image' }
const retried = suite.retryItem(retrySource.id, 1)
const retriedDone = await wait(retried.retryTaskId)
assert(retriedDone.status === 'completed' && vendorCalls.some((call) => call.kind === 'dashscope'), 'retry uses the original DashScope snapshot, not the newly saved MiniMax image model')
assert(retriedDone.models.image.provider === 'dashscope' && retriedDone.models.text.model === 'deepseek-v4-pro', 'retried task keeps the original capability snapshot')

server.close()
wbServer.close()
console.log('DONE. vendor calls:', vendorCalls.length, 'llm calls:', llmCalls.length)
process.exit(process.exitCode ?? 0)
