// Thin adapter over the independent @zacardfang/ecom-suite-platform-kit package.
// Business logic consumes normalized platform profiles from the kit; the kit
// holds official-spec data, style presets and validators that can later be
// served from a cloud registry without changing this plugin's code.
import { PLATFORMS as KIT_PLATFORMS, PLATFORM_KEYS as KIT_KEYS } from '../platform-kit/index.js'

export const PLATFORMS = KIT_PLATFORMS
export const PLATFORM_KEYS = KIT_KEYS

/** Legacy helper: detail maps to the platform's detail group (kept for compatibility). */
export function resolveTypeForPlatform(type, platformKey) {
  const platform = PLATFORMS[platformKey] ?? PLATFORMS.Other
  if (type === 'detail') return platform.aPlus ? 'aPlus' : 'detail'
  return type
}
