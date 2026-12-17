// Subprocess bridge for the deterministic compositor (see scripts/composite.mjs).
// sharp is installed into the profile node_modules through the bundle's
// dependencies; a linked bundle directory cannot import it directly, so the
// bridge spawns node with NODE_PATH pointing at the profile's node_modules.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const SCRIPT_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'composite.mjs')

export function profileNodeModulesCandidates() {
  const candidates = []
  if (process.env.DSH_PROFILE_DIR) candidates.push(path.join(process.env.DSH_PROFILE_DIR, 'node_modules'))
  if (process.env.DSH_PROFILE && process.env.DSH_HOME) {
    candidates.push(path.join(process.env.DSH_HOME, 'profiles', process.env.DSH_PROFILE, 'node_modules'))
  }
  candidates.push(path.join(os.homedir(), '.dsh', 'profiles', process.env.DSH_PROFILE ?? 'web', 'node_modules'))
  return candidates.filter((candidate) => existsSync(candidate))
}

export async function composite(job) {
  const nodeModules = profileNodeModulesCandidates()
  if (nodeModules.length === 0) {
    throw new Error(
      'Compositor unavailable: no profile node_modules found (DSH_PROFILE_DIR unset). Reinstall the bundle so sharp is installed.',
    )
  }
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT_PATH], {
      env: { ...process.env, NODE_PATH: nodeModules.join(path.delimiter) },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk) => {
      out += chunk
    })
    child.stderr.on('data', (chunk) => {
      err += chunk
    })
    child.on('error', reject)
    child.on('close', () => {
      const line = out.trim().split('\n').pop() ?? ''
      if (line.startsWith('ok ')) {
        try {
          resolve(JSON.parse(line.slice(3)))
          return
        } catch (error) {
          reject(new Error(`compositor returned invalid JSON: ${line}`))
          return
        }
      }
      if (line.startsWith('err ')) {
        try {
          reject(new Error(JSON.parse(line.slice(4)).message))
          return
        } catch {
          reject(new Error(line.slice(4) || 'compositor failed'))
          return
        }
      }
      reject(new Error(`compositor failed: ${err.trim() || line || 'no output'}`))
    })
    child.stdin.write(JSON.stringify(job))
    child.stdin.end()
  })
  return result
}
