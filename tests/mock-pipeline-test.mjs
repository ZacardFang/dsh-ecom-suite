// End-to-end pipeline test against a local mock MiniMax image API.
// Verifies: provider request contract, download, save, attachments, L3 post
// compositing (sizeChart/aPlus/detail), partial failure, history persistence.
import http from 'node:http'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(ROOT + '/package.json')
const sharp = require('sharp')

const { createSuite } = await import(ROOT + '/src/suite.js')
const { createStore } = await import(ROOT + '/src/store.js')
const { createGenerateTool } = await import(ROOT + '/src/tools.js')
const { createWorkbench } = await import(ROOT + '/src/workbench.js')

const TMP = path.join(os.tmpdir(), 'ecom-suite-mock')
await fs.rm(TMP, { recursive: true, force: true })
await fs.mkdir(TMP, { recursive: true })

// Product fixture photo in workspace
const wsDir = path.join(TMP, 'ws')
await fs.mkdir(wsDir, { recursive: true })
await sharp({ create: { width: 1200, height: 1200, channels: 3, background: { r: 235, g: 120, b: 60 } } })
  .jpeg().toFile(path.join(wsDir, 'product.jpg'))

// Generated "model output" image
const genImg = path.join(TMP, 'generated.jpg')
await sharp({ create: { width: 2048, height: 2048, channels: 3, background: { r: 240, g: 170, b: 90 } } })
  .jpeg().toFile(genImg)
const genBytes = await fs.readFile(genImg)

let calls = []
let failNext = false
let serverPort = 0
const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/v1/images/edits') {
    const chunks = []
    for await (const c of req) chunks.push(c)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    calls.push({
      auth: req.headers.authorization,
      model: body.model,
      promptHead: body.prompt.slice(0, 40),
      images: body.images?.length,
      firstImagePrefix: body.images?.[0]?.image_url?.slice(0, 30),
      area: body.area, aspectRatio: body.aspect_ratio, size: body.size,
    })
    const shouldFail = failNext
    failNext = false
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({
      created: Math.floor(Date.now() / 1000),
      data: [shouldFail
        ? { error: 'content safety' }
        : { url: `http://127.0.0.1:${serverPort}/out.jpg`, size: '2048x2048', revised_prompt: 'mock revised' }],
      output_format: 'jpeg',
      usage: { generated_images: shouldFail ? 0 : 1, input_tokens: 100, output_tokens: 200 },
      request_id: 'mock-req',
    }))
    return
  }
  if (req.method === 'GET' && req.url === '/out.jpg') {
    res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': genBytes.length })
    res.end(genBytes)
    return
  }
  res.writeHead(404); res.end()
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
serverPort = server.address().port

process.env.MINIMAX_API_KEY = 'test-key-abc'
const savedAttachments = []
const ctx = {
  get: (name) => {
    if (name === 'attachments') return { saveImage: async (input) => { savedAttachments.push({ name: input.name, bytes: input.data.length, mediaType: input.mediaType }); return { id: 'att-' + input.name } } }
    if (name === 'workingDirectory') return { ensure: async () => wsDir }
    return undefined
  },
}
const store = createStore({ dataDir: path.join(TMP, 'data') })
const suite = createSuite(ctx, { minimaxBaseUrl: `http://127.0.0.1:${serverPort}`, concurrency: 2 }, store)

async function wait(id) {
  for (let i = 0; i < 100; i++) {
    const t = await suite.taskStatus(id)
    if (t && ['completed', 'partial', 'failed'].includes(t.status)) return t
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('timeout waiting for ' + id)
}

function assert(cond, msg) { if (!cond) { console.error('ASSERT FAIL:', msg); process.exitCode = 1 } else console.log('ok -', msg) }

// 1. whiteBg x2
const refs = await suite.resolveRefs(['product.jpg'], wsDir)
const items = suite.buildItems({ type: 'whiteBg', count: 2, productInfo: 'demo', brand: { brandColor: ['#E4581B'] } })
assert(items[0].prompt.includes('品牌主色'), 'brand gene injected into prompt')
const t1 = suite.startTask({ type: 'whiteBg', refs, items, cwd: wsDir, platform: 'Amazon', language: 'English' })
const s1 = await wait(t1.id)
assert(s1.status === 'completed', 'whiteBg task completed')
assert(s1.items.length === 2 && s1.items.every((i) => i.outputs.length === 1 && i.outputs[0].width === 2048), 'whiteBg 2 outputs with dims')
assert(calls[0].auth === 'Bearer test-key-abc' && calls[0].model === 'MiniMax-H3-Image', 'provider request auth/model')
assert(calls[0].images === 1 && calls[0].firstImagePrefix.startsWith('data:image/jpeg;base64,'), 'reference image sent as data URL')
assert(calls[0].aspectRatio === '1:1' && calls[0].area === '2K', 'aspect/area passed')
const savedFile = path.join(wsDir, s1.items[0].outputs[0].path)
assert((await fs.stat(savedFile)).size === genBytes.length, 'generated bytes saved to workspace')
assert(savedAttachments.length >= 2, 'attachments saved for preview')

// 2. sizeChart -> annotated output 1200x900
const sc = suite.buildSizeChartItem({ widthLabel: 'W 14 cm', heightLabel: 'H 59.5 cm', title: 'DIMENSIONS', brandColor: '#7b7a65' })
const t2 = suite.startTask({ type: 'sizeChart', refs, items: [sc], cwd: wsDir, platform: 'Amazon' })
const s2 = await wait(t2.id)
assert(s2.status === 'completed' && s2.items[0].outputs.length === 2, 'sizeChart produced base + annotated')
const ann = path.join(wsDir, s2.items[0].outputs[1].path)
const annMeta = await sharp(ann).metadata()
assert(annMeta.width === 1200 && annMeta.height === 900, 'annotated sizeChart is 1200x900')

// 3. aPlus pro -> base + pro(1464x600) + phone(600x450)
const apItems = suite.buildAPlusItems({ modules: [{ headline: 'Fast Heat', body: '1500W PTC heats in seconds', visual: 'warm room' }], variants: [{ label: 'pro', w: 1464, h: 600 }, { label: 'phone', w: 600, h: 450 }], brandColor: '#E4581B' })
const t3 = suite.startTask({ type: 'aPlus', refs, items: apItems, cwd: wsDir, platform: 'Amazon', language: 'English' })
const s3 = await wait(t3.id)
assert(s3.status === 'completed' && s3.items[0].outputs.length === 3, 'aPlus module produced 3 outputs (base + pro + phone)')
const mods = s3.items[0].outputs.map((o) => `${o.width}x${o.height}`)
assert(mods.includes('1464x600') && mods.includes('600x450'), 'aPlus exact sizes present: ' + mods.join(', '))
assert(s3.items[0].outputs[1].path.includes('-pro.jpg') && s3.items[0].outputs[2].path.includes('-phone.jpg'), 'aPlus variant filenames')
const proMeta = await sharp(path.join(wsDir, s3.items[0].outputs[1].path)).metadata()
assert(proMeta.width === 1464 && proMeta.height === 600, 'pro file really 1464x600')

// 4. sellPoint with explicit points & language
const spItems = suite.buildItems({ type: 'sellPoint', points: [{ title: 'Fast 3s Heat', description: 'PTC', visual: 'warm air' }], language: 'English', brand: { brandColor: ['#E4581B'] } })
assert(spItems[0].prompt.includes('Fast 3s Heat') && spItems[0].prompt.includes('English'), 'sellPoint prompt includes title & language')
const t4 = suite.startTask({ type: 'sellPoint', refs, items: spItems, cwd: wsDir, platform: 'Amazon', language: 'English' })
const s4 = await wait(t4.id)
assert(s4.status === 'completed', 'sellPoint task completed')

// 5. detail x1 (with points -> headline band)
const dItems = suite.buildItems({ type: 'detail', count: 1, points: [{ title: 'Use it anywhere' }], productInfo: 'heater', brand: { brandColor: ['#E4581B'] } })
assert(dItems[0].post?.kind === 'overlay' && dItems[0].post.texts[0].text.includes('Use it anywhere'), 'detail headline overlay built')
const t5 = suite.startTask({ type: 'detail', refs, items: dItems, cwd: wsDir, platform: 'Ozon', language: 'Русский' })
const s5 = await wait(t5.id)
assert(s5.status === 'completed' && s5.items[0].outputs.length === 2, 'detail produced base + headline overlay')

// custom pixel size (size mode) + linked ratio validation
const { validatePixelSize, linkedDimension } = await import(ROOT + '/src/size.js')
let sizeErr = null
try { validatePixelSize('100x100') } catch (e) { sizeErr = e.message }
assert(sizeErr && /面积/.test(sizeErr), 'pixel size area lower bound enforced')
let ratioErr = null
try { validatePixelSize('4000x800') } catch (e) { ratioErr = e.message }
assert(ratioErr && /宽高比/.test(ratioErr), 'pixel size aspect ratio 1:3-3:1 enforced')
assert(linkedDimension('1200', '3:4', true) === '1600', 'ratio lock computes linked height')
assert(linkedDimension('1600', '3:4', false) === '1200', 'ratio lock computes linked width')
const tSize = suite.startTask({ type: 'whiteBg', refs, items: suite.buildItems({ type: 'whiteBg', count: 1 }).map((i) => ({ ...i, size: '1200x1600' })), cwd: wsDir, platform: 'Amazon' })
const sSize = await wait(tSize.id)
const lastCall = calls[calls.length - 1]
assert(sSize.status === 'completed' && lastCall.size === '1200x1600' && lastCall.aspectRatio === undefined && lastCall.area === undefined, 'custom pixel size sent as size only (no aspect/area)')

// 6. partial failure
failNext = true
const t6 = suite.startTask({ type: 'scene', refs, items: suite.buildItems({ type: 'scene', count: 1 }), cwd: wsDir, platform: 'Amazon' })
const s6 = await wait(t6.id)
assert(s6.status === 'failed' && s6.items[0].status === 'failed' && /content safety/.test(s6.items[0].error), 'item failure reported, task failed (single item)')

// 6b. partial success (one of two fails)
failNext = true
const t6b = suite.startTask({ type: 'scene', refs, items: suite.buildItems({ type: 'scene', count: 2 }), cwd: wsDir, platform: 'Amazon' })
const s6b = await wait(t6b.id)
assert(s6b.status === 'partial' && s6b.items.filter((i) => i.status === 'done').length === 1 && s6b.items.filter((i) => i.status === 'failed').length === 1, 'partial success: 1 done + 1 failed -> status partial (got ' + s6b.status + ')')

// retry test: retry the failed image of partial task t6b
const failedItem = s6b.items.find((i) => i.status === 'failed')
let retryErr = null
try { suite.retryItem(t6b.id, s6b.items.find((i) => i.status === 'done').index) } catch (e) { retryErr = e.message }
assert(retryErr && /只有失败的图片/.test(retryErr), 'retry rejects non-failed index')
const retried = suite.retryItem(t6b.id, failedItem.index)
assert(retried.retryTaskId && retried.originalTaskId === t6b.id && retried.index === failedItem.index, 'retryItem starts a new single-image task ' + retried.retryTaskId)
const sRetry = await wait(retried.retryTaskId)
assert(sRetry.status === 'completed' && sRetry.items.length === 1 && sRetry.items[0].outputs.length === 1, 'retry task completed with 1 output')

// 7. missing key
delete process.env.MINIMAX_API_KEY
const t7 = suite.startTask({ type: 'whiteBg', refs, items: suite.buildItems({ type: 'whiteBg', count: 1 }), cwd: wsDir })
const s7 = await wait(t7.id)
assert(s7.status === 'failed' && /MINIMAX_API_KEY/.test(s7.items[0].error), 'missing key fails with clear message')

// 8. history persisted (5 successful runs + maybe)
const hist = await store.listHistory()
assert(hist.length === 8, 'history recorded 8 runs (incl. partial + retry + size), got ' + hist.length)
assert(hist[0].taskId === t5.id || hist.some((h) => h.taskId === t5.id), 'history contains detail run')
assert(hist.some((h) => h.platform === 'Ozon'), 'history keeps platform')

// 9. tool-level execute with fake exec
const gen = createGenerateTool(suite)
process.env.MINIMAX_API_KEY = 'test-key-abc'
const exec = { agent: {}, signal: new AbortController().signal }
const started = await gen.execute({ images: ['product.jpg'], type: 'sizeChart', platform: 'Amazon', widthLabel: 'W 1', heightLabel: 'H 2', title: 'DIM', brandColor: '#112233' }, exec)
assert(started.taskId && started.itemCount === 1, 'tool execute starts a task')
const ts = await wait(started.taskId)
assert(ts.status === 'completed' && ts.items[0].outputs.length === 2, 'tool-started task completes')
const rendered = gen.output.render({}, ts)
assert(Array.isArray(rendered) && rendered[0].type === 'text' && rendered[0].text.includes('sizeChart'), 'status render readable')

// 10b. workbench REST combo generation (multi-type in one task) + ratio validation
const wbWorkspace = path.join(TMP, 'wb-workspace')
await fs.mkdir(wbWorkspace, { recursive: true })
await fs.copyFile(path.join(wsDir, 'product.jpg'), path.join(wbWorkspace, 'product.jpg'))
const wbStore = createStore({ dataDir: path.join(TMP, 'wbdata') })
const wbSuite = createSuite(ctx, { minimaxBaseUrl: 'http://127.0.0.1:' + serverPort, concurrency: 2 }, wbStore)
const wb = createWorkbench(ctx, wbSuite, wbStore, { workspaceDir: wbWorkspace })
const wbServer = http.createServer((req, res) => wb.handle(req, res))
await new Promise((r) => wbServer.listen(0, '127.0.0.1', r))
const wbBase = 'http://127.0.0.1:' + wbServer.address().port + '/api/ecom-suite'
const wbPost = async (p, b) => { const r = await fetch(wbBase + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return [r.status, await r.json()] }
const [cs, combo] = await wbPost('/generate', { type: 'combo', types: { whiteBg: 1, scene: 1, detail: 1, sizeChart: 1 }, images: ['product.jpg'], platform: 'Amazon', productInfo: 'demo portable heater', area: '2K', widthLabel: 'W 14 cm', heightLabel: 'H 59.5 cm', title: 'DIMENSIONS' })
assert(cs === 200 && combo.taskId && combo.estimate && combo.estimate.images === 4, 'workbench combo task created with 4 paid images estimate: ' + JSON.stringify(combo.estimate && { cny: combo.estimate.cny, images: combo.estimate.images }))
let ctask = null
for (let i = 0; i < 100; i++) { ctask = await (await fetch(wbBase + '/task?id=' + combo.taskId)).json(); if (ctask && ['completed', 'partial', 'failed'].includes(ctask.status)) break; await new Promise((r) => setTimeout(r, 100)) }
assert(ctask.status === 'completed', 'workbench combo task completed: ' + ctask.status + (ctask.items ? ' / ' + ctask.items.map((i) => i.kind + ':' + i.status).join(',') : ''))
const kinds = (ctask.items || []).map((i) => i.kind).join(',')
assert(kinds === 'whiteBg,scene,sizeChart,detail', 'combo contains all requested types in order: ' + kinds)
const scItem = (ctask.items || []).find((i) => i.kind === 'sizeChart')
const dItem = (ctask.items || []).find((i) => i.kind === 'detail')
assert(scItem && scItem.outputs.length === 2, 'combo sizeChart has base + annotated output')
assert(dItem && dItem.outputs.length === 1, 'combo detail degraded to base-only image when LLM unavailable')
assert((await fs.stat(path.join(wbWorkspace, scItem.outputs[1].path))).size > 0, 'combo annotated output saved under workbench workspace')
assert(combo.notes && combo.notes.length > 0, 'combo reports skipped/degraded types in notes')
// zip download endpoint (browser download path)
const zipRes = await fetch(wbBase + '/zip?taskId=' + combo.taskId)
assert(zipRes.status === 200 && zipRes.headers.get('content-type') === 'application/zip', 'zip endpoint returns application/zip: ' + zipRes.status + ' ' + zipRes.headers.get('content-type'))
const zipBuf = Buffer.from(await zipRes.arrayBuffer())
assert(zipBuf.subarray(0, 2).toString() === 'PK' && zipBuf.length > 100, 'zip body is a valid PK archive (' + zipBuf.length + ' bytes)')
assert(/attachment; filename="ecom-suite-/.test(zipRes.headers.get('content-disposition') || ''), 'zip has attachment content-disposition')
await fs.writeFile(path.join(TMP, 'download-test.zip'), zipBuf)
const badZipRes = await fetch(wbBase + '/zip?taskId=no-such-task')
const badZipBody = await badZipRes.json()
assert(badZipRes.status === 404 && /未找到/.test(badZipBody.error || ''), 'zip endpoint returns clear error for unknown task')

// history list includes outputs for thumbnails; delete removes history + task
const wbState1 = await (await fetch(wbBase + '/state')).json()
const histEntry = (wbState1.history || []).find((h) => h.taskId === combo.taskId)
assert(histEntry && Array.isArray(histEntry.outputs) && histEntry.outputs.length === 5 && histEntry.outputs.every((o) => o.path), 'workbench history includes outputs for thumbnails: ' + (histEntry && histEntry.outputs && histEntry.outputs.length))
const [ds, dres] = await wbPost('/history', { action: 'delete', taskId: combo.taskId })
assert(ds === 200 && dres.ok, 'history delete endpoint succeeds')
const wbState2 = await (await fetch(wbBase + '/state')).json()
assert(!(wbState2.history || []).some((h) => h.taskId === combo.taskId), 'deleted run no longer listed in history')
const taskAfterDel = await (await fetch(wbBase + '/task?id=' + combo.taskId)).json()
assert(taskAfterDel.error && /not found/i.test(taskAfterDel.error), 'deleting history also removes the task snapshot')
const [dsBad, dsBadRes] = await wbPost('/history', { action: 'delete', taskId: '' })
assert(dsBad === 400 && /缺少任务编号/.test(dsBadRes.error || ''), 'history delete validates missing taskId')

const [rs, rj] = await wbPost('/generate', { type: 'whiteBg', images: ['product.jpg'], platform: 'Amazon', aspectRatio: '9:1' })
assert(rs === 500 && /生成比例/.test(rj.error || ''), 'invalid aspect ratio rejected by workbench: ' + String(rj.error || '').slice(0, 30))
const [rs2, rj2] = await wbPost('/generate', { type: 'combo', types: { whiteBg: 0, scene: 0 }, images: ['product.jpg'], platform: 'Amazon' })
assert(rs2 === 500 && /至少需要选择|未生成任何任务/.test(rj2.error || ''), 'empty combo rejected with clear message: ' + (rj2.error || '').slice(0, 30))
wbServer.close()

// 11. persistence across a fresh suite instance (simulated restart)
const store2 = createStore({ dataDir: path.join(TMP, 'data') })
const suite2 = createSuite(ctx, { minimaxBaseUrl: 'http://127.0.0.1:' + serverPort }, store2)
await new Promise((r) => setTimeout(r, 200))
const restored = await suite2.taskStatus(t5.id)
assert(restored && restored.status === 'completed' && restored.items[0].outputs.length === 2 && restored.platform === 'Ozon', 'task restored from disk after restart (status/outputs/platform)')
const restoredWhite = await suite2.taskStatus(t1.id)
assert(restoredWhite && restoredWhite.items.length === 2 && restoredWhite.items[0].outputs[0].width === 2048, 'restored task keeps outputs metadata')
let restoredRetryErr = null
try { suite2.retryItem(t1.id, 1) } catch (e) { restoredRetryErr = e.message }
assert(restoredRetryErr && /不在内存/.test(restoredRetryErr), 'restored task cannot retry (clear message)')
const tNew = suite2.startTask({ type: 'scene', refs, items: suite.buildItems({ type: 'scene', count: 1 }), cwd: wsDir, platform: 'Amazon' })
assert(tNew.id !== t1.id && !['suite-0001','suite-0002','suite-0003','suite-0004','suite-0005','suite-0006'].includes(tNew.id), 'restarted suite allocates non-colliding task id: ' + tNew.id)
let sNew; for (let i=0;i<100;i++){ sNew = await suite2.taskStatus(tNew.id); if (sNew && ['completed','partial','failed'].includes(sNew.status)) break; await new Promise(r=>setTimeout(r,100)) }; assert(sNew && sNew.status === 'completed', 'restarted suite runs and persists new task: ' + (sNew && sNew.status))
const histFiles = await store2.listTasks()
assert(histFiles.length >= 8, 'tasks.json keeps snapshots: ' + histFiles.length)
// 12. credentials service resolution (Promise<{value, source}> unwrapped)
const callsBefore = calls.length
const credCtx = { get: (name) => name === 'credentials' ? { resolve: async (key) => key === 'MINIMAX_API_KEY' ? { value: 'cred-key-xyz', source: 'store' } : undefined } : undefined }
const suite3 = createSuite(credCtx, { minimaxBaseUrl: 'http://127.0.0.1:' + serverPort, concurrency: 1 }, null)
const tCred = suite3.startTask({ type: 'whiteBg', refs, items: suite.buildItems({ type: 'whiteBg', count: 1 }), cwd: wsDir, platform: 'Amazon' })
for (let i = 0; i < 100; i++) { const t = await suite3.taskStatus(tCred.id); if (t && ['completed','partial','failed'].includes(t.status)) break; await new Promise(r => setTimeout(r, 100)) }
const credCall = calls[calls.length - 1]
assert(calls.length > callsBefore && credCall.auth === 'Bearer cred-key-xyz', 'credentials service {value} awaited and unwrapped (Bearer cred-key-xyz), not [object Promise]')

// 13. empty resolved credential falls back to env / missing key
const emptyCtx = { get: (name) => name === 'credentials' ? { resolve: async () => ({ value: '', source: 'store' }) } : undefined }
const suite4 = createSuite(emptyCtx, { minimaxBaseUrl: 'http://127.0.0.1:' + serverPort }, null)
delete process.env.MINIMAX_API_KEY
const tEmpty = suite4.startTask({ type: 'whiteBg', refs, items: suite.buildItems({ type: 'whiteBg', count: 1 }), cwd: wsDir })
let sEmpty
for (let i = 0; i < 100; i++) { sEmpty = await suite4.taskStatus(tEmpty.id); if (sEmpty && sEmpty.status !== 'running') break; await new Promise(r => setTimeout(r, 100)) }
assert(sEmpty.status === 'failed' && /MINIMAX_API_KEY/.test(sEmpty.items[0].error), 'empty credential value is treated as missing')

server.close()
console.log('DONE. total provider calls:', calls.length)
process.exit(process.exitCode ?? 0)
