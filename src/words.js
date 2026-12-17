// Compliance word libraries (LinkFox parity):
// - sensitive library: matched words are rewritten by the LLM to avoid a claim.
// - replace library: matched words are replaced deterministically.
// When both are supplied, the sensitive rewrite runs first, then the replace
// library still applies (replacement does not depend on the rewrite result).
export function libraryWords(library) {
  if (!library) return []
  const words = Array.isArray(library.words) ? library.words : []
  return words
    .map((word) => String(word ?? '').trim())
    .filter((word) => word.length > 0)
}

export function matchWords(text, library) {
  const words = libraryWords(library)
  if (!words.length) return []
  const lower = String(text).toLowerCase()
  return words.filter((word) => lower.includes(word.toLowerCase()))
}

export function applyReplaceLibrary(text, library) {
  const words = libraryWords(library)
  if (!words.length) return { text: String(text), replaced: [] }
  let out = String(text)
  const replaced = []
  for (const entry of words) {
    const replacement = replacementFor(entry, library)
    if (!replacement || replacement === entry) continue
    const pattern = new RegExp(escapeRegExp(entry), 'gi')
    if (pattern.test(out)) {
      out = out.replace(pattern, replacement)
      replaced.push(entry)
    }
  }
  return { text: out, replaced }
}

function replacementFor(entry, library) {
  if (library?.map && typeof library.map === 'object') {
    const direct = library.map[entry]
    if (typeof direct === 'string' && direct.trim()) return direct.trim()
  }
  if (Array.isArray(library?.pairs)) {
    const pair = library.pairs.find((item) => item?.from === entry)
    if (typeof pair?.to === 'string' && pair.to.trim()) return pair.to.trim()
  }
  return ''
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const SENSITIVE_SYSTEM = [
  '你是电商文案合规改写助手。给定原文与命中的敏感词列表，把敏感表达改写为合规但保持原意的说法。',
  '输出严格 JSON：{"text":string}。text 只包含改写后的完整原文，不要解释、不要多余标点。',
  '不得删除整体信息，不得引入原文没有的承诺；只改写敏感表达。',
].join('\n')

export async function rewriteSensitive({ llm, attempts, text, matched, signal }) {
  if (!matched.length) return { text: String(text), rewritten: false }
  if (!llm?.stream) {
    return { text: String(text), rewritten: false, note: 'LLM unavailable; sensitive words left as-is.' }
  }
  const messages = [{
    role: 'user',
    content: [{
      type: 'text',
      text: `原文：\n${text}\n\n命中的敏感词：${matched.join('、')}\n\n请输出改写后的完整原文。`,
    }],
  }]
  let lastError = null
  for (const attempt of attempts) {
    try {
      const out = await runRewrite({ llm, ...attempt, messages, signal })
      const parsed = parseJsonText(out)
      if (parsed?.text) return { text: String(parsed.text), rewritten: true }
      lastError = new Error('Sensitive-word rewrite returned no usable text.')
      lastError.code = 'ECOM_SUITE_LLM_EMPTY'
    } catch (error) {
      lastError = error
      const code = error?.code ?? ''
      // Only credential/routing failures may fall through to the next route;
      // a quota or provider error is final for this call.
      if (!FALLBACK_CODES.has(code) && !code.startsWith('ECOM_SUITE_LLM')) throw error
    }
  }
  throw lastError ?? new Error('Sensitive-word rewrite failed.')
}

const FALLBACK_CODES = new Set(['MISSING_CREDENTIAL', 'ACCOUNT_SIGN_IN_REQUIRED'])

async function runRewrite({ llm, provider, model, messages, signal }) {
  const chunks = llm.stream({
    provider,
    model,
    messages,
    system: SENSITIVE_SYSTEM,
    temperature: 0.2,
    maxTokens: 2000,
    signal,
  })
  let out = ''
  for await (const chunk of chunks) {
    if (chunk.type === 'text-delta') out += chunk.text
    if (chunk.type === 'block-end' && chunk.block?.type === 'text' && !out) out += chunk.block.text ?? ''
    if (chunk.type === 'finish') {
      const reason = chunk.reason
      if (reason === 'aborted' || reason?.kind === 'aborted') throw new Error('Rewrite aborted.')
      if (reason === 'error' || reason?.kind === 'error') {
        const failure = reason.failure
        const error = new Error(`Sensitive-word rewrite failed: [${failure?.code ?? '?'}] ${failure?.message ?? 'unknown error'}`)
        error.code = failure?.code ?? 'ECOM_SUITE_LLM_ERROR'
        throw error
      }
    }
  }
  if (!out.trim()) {
    const error = new Error('Sensitive-word rewrite returned empty output.')
    error.code = 'ECOM_SUITE_LLM_EMPTY'
    throw error
  }
  return out
}

function parseJsonText(text) {
  const cleaned = String(text).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return null
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    return null
  }
}
