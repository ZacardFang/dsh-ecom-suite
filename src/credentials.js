// Resolve a named API credential from the DSH credentials service first, then
// the process environment. The credentials service returns a Promise of
// { value, source }, so callers must await and unwrap it.
export async function resolveCredential({ credentials, env } = {}, key) {
  if (!key) return { value: null, source: null }
  if (credentials?.resolve) {
    try {
      const hit = await credentials.resolve(key)
      const value = typeof hit === 'string' ? hit : hit?.value
      if (typeof value === 'string' && value.trim()) {
        return { value: value.trim(), source: hit?.source ?? 'credentials' }
      }
    } catch {
      // Fall through to the environment variable.
    }
  }
  const fromEnv = env?.[key]
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    return { value: fromEnv.trim(), source: 'env' }
  }
  return { value: null, source: null }
}
