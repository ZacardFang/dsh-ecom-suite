/**
 * L1 planning layer: structured selling-point extraction via the DSH built-in
 * LLM service (DeepSeek). Text planning needs no extra API key.
 * Vision calls (image input) use the separately configured vision capability
 * through DSH's llm service; extraction here is text-only by design.
 */

const EXTRACT_SYSTEM = [
  '你是跨境电商 Listing 顾问。把用户提供的商品信息整理为结构化卖点数组，用于逐张生成卖点图。',
  '输出严格 JSON：{"points":[{"title":string,"description":string,"visual":string}]}。',
  'title：≤16 字的卖点短标题（与商品信息语言一致，通常为英文）；description：一句话说明；',
  'visual：该卖点的画面建议（场景/构图/角度/情绪，供生图使用）。',
  '最多 8 条；按说服力排序；不得编造商品不具备的参数；纯 JSON，不要多余文本。',
].join('\n')

const FALLBACK_CODES = new Set(['MISSING_CREDENTIAL', 'ACCOUNT_SIGN_IN_REQUIRED'])

const APLUS_SYSTEM = [
  '你是跨境电商 A+ 页面策划。根据商品信息规划 A+ 图文模块序列。',
  '输出严格 JSON：{"modules":[{"headline":string,"body":string,"visual":string}]}。',
  'headline：模块标题（≤10 词，语言与商品信息一致）；body：一句话卖点阐述（≤30 词）；',
  'visual：该模块配图的画面建议（场景/构图/角度）。模块数按用户要求；按营销叙事排序（首模块聚焦核心卖点，末模块可含品牌承诺）。',
  '不得编造商品不具备的参数；纯 JSON，不要多余文本。',
].join('\n')

export async function planAPlusStory({ llm, attempts, productInfo, moduleCount = 4, signal }) {
  if (!llm?.stream) throw new Error('LLM service unavailable (planning layer disabled).')
  const text = String(productInfo ?? '').trim()
  if (!text) throw new Error('productInfo is required for A+ storyboard planning.')
  const messages = [{
    role: 'user',
    content: [{ type: 'text', text: `商品信息（≤2500 字）：\n${text}\n\n请规划 ${moduleCount} 个 A+ 模块。` }],
  }]
  let lastError = null
  for (const attempt of attempts) {
    try {
      return await planStoryOnce({ llm, ...attempt, messages, signal })
    } catch (error) {
      lastError = error
      const code = error?.code ?? ''
      if (!FALLBACK_CODES.has(code) && !code.startsWith('ECOM_SUITE_LLM')) throw error
    }
  }
  throw lastError ?? new Error('A+ storyboard planning failed.')
}

async function planStoryOnce({ llm, provider, model, messages, signal }) {
  const chunks = llm.stream({
    provider,
    model,
    messages,
    system: APLUS_SYSTEM,
    temperature: 0.3,
    maxTokens: 2000,
    signal,
  })
  let out = ''
  for await (const chunk of chunks) {
    if (chunk.type === 'text-delta') out += chunk.text
    if (chunk.type === 'block-end' && chunk.block?.type === 'text' && !out) out += chunk.block.text ?? ''
    if (chunk.type === 'finish') {
      const reason = chunk.reason
      if (reason === 'aborted' || reason?.kind === 'aborted') throw new Error('A+ storyboard planning aborted.')
      if (reason === 'error' || reason?.kind === 'error') {
        const failure = reason.failure
        const error = new Error(`A+ storyboard planning failed: [${failure?.code ?? '?'}] ${failure?.message ?? 'unknown error'}`)
        error.code = failure?.code ?? 'ECOM_SUITE_LLM_ERROR'
        throw error
      }
    }
  }
  if (!out.trim()) {
    const error = new Error(`A+ storyboard planning returned empty output from ${provider}/${model}.`)
    error.code = 'ECOM_SUITE_LLM_EMPTY'
    throw error
  }
  const parsed = parseStoryJson(out)
  if (!parsed.length) {
    const error = new Error(
      `A+ storyboard planning returned no usable modules from ${provider}/${model}. raw head: ${out.slice(0, 300).replace(/\s+/g, ' ')}`,
    )
    error.code = 'ECOM_SUITE_LLM_EMPTY'
    throw error
  }
  return parsed
}

function parseStoryJson(text) {
  const cleaned = String(text)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()
  for (const [open, close] of [['{', '}'], ['[', ']']]) {
    const start = cleaned.indexOf(open)
    const end = cleaned.lastIndexOf(close)
    if (start === -1 || end === -1 || end <= start) continue
    try {
      const value = JSON.parse(cleaned.slice(start, end + 1))
      const modules = Array.isArray(value) ? value : value.modules
      if (!Array.isArray(modules)) continue
      const parsed = modules
        .filter((m) => m && typeof m.headline === 'string' && m.headline.trim())
        .map((m) => ({
          headline: String(m.headline).trim(),
          body: typeof m.body === 'string' ? m.body.trim() : '',
          visual: typeof m.visual === 'string' ? m.visual.trim() : '',
        }))
      if (parsed.length) return parsed
    } catch {
      // try the next bracket pair
    }
  }
  return []
}

export async function extractPoints({ llm, attempts, productInfo, maxPoints = 8, signal }) {
  if (!llm?.stream) throw new Error('LLM service unavailable (planning layer disabled).')
  const text = String(productInfo ?? '').trim()
  if (!text) throw new Error('productInfo is required for selling-point extraction.')
  const messages = [{
    role: 'user',
    content: [{ type: 'text', text: `商品信息（≤2500 字）：\n${text}\n\n请提取最多 ${maxPoints} 条核心卖点。` }],
  }]
  let lastError = null
  for (const attempt of attempts) {
    try {
      return await extractOnce({ llm, ...attempt, messages, maxPoints, signal })
    } catch (error) {
      lastError = error
      const code = error?.code ?? ''
      if (!FALLBACK_CODES.has(code) && !code.startsWith('ECOM_SUITE_LLM')) throw error
    }
  }
  throw lastError ?? new Error('Point extraction failed.')
}

async function extractOnce({ llm, provider, model, messages, maxPoints, signal }) {
  const chunks = llm.stream({
    provider,
    model,
    messages,
    system: EXTRACT_SYSTEM,
    temperature: 0.3,
    maxTokens: 2000,
    signal,
  })
  let out = ''
  const trace = { chunks: {}, finish: null, textBlocks: 0 }
  for await (const chunk of chunks) {
    trace.chunks[chunk.type] = (trace.chunks[chunk.type] ?? 0) + 1
    // Deltas and block-end carry the same text; prefer deltas and use the
    // assembled block only when no deltas were emitted.
    if (chunk.type === 'text-delta') out += chunk.text
    if (chunk.type === 'block-end' && chunk.block?.type === 'text') {
      trace.textBlocks += 1
      if (!trace.chunks['text-delta']) out += chunk.block.text ?? ''
    }
    if (chunk.type === 'finish') {
      trace.finish = chunk.reason?.kind ?? chunk.reason ?? null
      const reason = chunk.reason
      if (reason === 'aborted' || reason?.kind === 'aborted') throw new Error('Point extraction aborted.')
      if (reason === 'error' || reason?.kind === 'error') {
        const failure = reason.failure
        const error = new Error(
          `Point extraction LLM call failed: [${failure?.code ?? '?'}] ${failure?.message ?? 'unknown error'}`,
        )
        error.code = failure?.code ?? 'ECOM_SUITE_LLM_ERROR'
        throw error
      }
    }
  }
  if (!out.trim()) {
    const error = new Error(
      `Point extraction returned empty output from ${provider}/${model}. ` +
        `trace: ${JSON.stringify(trace)}`,
    )
    error.code = 'ECOM_SUITE_LLM_EMPTY'
    throw error
  }
  const parsed = parsePointsJson(out)
  if (!parsed.length) {
    const error = new Error(
      `Point extraction returned no usable selling points from ${provider}/${model}. ` +
        `raw head: ${out.slice(0, 300).replace(/\s+/g, ' ')}`,
    )
    error.code = 'ECOM_SUITE_LLM_EMPTY'
    throw error
  }
  return parsed.slice(0, maxPoints)
}

function parsePointsJson(text) {
  const cleaned = String(text)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()
  for (const [open, close] of [['{', '}'], ['[', ']']]) {
    const start = cleaned.indexOf(open)
    const end = cleaned.lastIndexOf(close)
    if (start === -1 || end === -1 || end <= start) continue
    try {
      const value = JSON.parse(cleaned.slice(start, end + 1))
      const points = Array.isArray(value) ? value : value.points
      if (!Array.isArray(points)) continue
      const parsed = points
        .filter((p) => p && typeof p.title === 'string' && p.title.trim())
        .map((p) => ({
          title: String(p.title).trim(),
          description: typeof p.description === 'string' ? p.description.trim() : '',
          visual: typeof p.visual === 'string' ? p.visual.trim() : '',
        }))
      if (parsed.length) return parsed
    } catch {
      // try the next bracket pair
    }
  }
  return []
}
