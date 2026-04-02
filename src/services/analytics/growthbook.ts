/**
 * GrowthBook stub — no network calls, no SDK dependency, no telemetry.
 *
 * All feature-flag getters return their supplied `defaultValue`.
 * All init / refresh / lifecycle functions are no-ops.
 * All exported types are preserved so import-site type-checking still compiles.
 *
 * Replaces the original ~1156-line module that connected to
 * https://api.anthropic.com/ at startup to fetch remote feature flags and
 * phone home user attributes.
 */

import type { GitHubActionsMetadata } from '../../utils/user.js'

// ---------------------------------------------------------------------------
// Exported types (preserved verbatim so callers that `import type` still work)
// ---------------------------------------------------------------------------

/**
 * User attributes sent to GrowthBook for targeting.
 * Uses UUID suffix (not Uuid) to align with GrowthBook conventions.
 */
export type GrowthBookUserAttributes = {
  id: string
  sessionId: string
  deviceID: string
  platform: 'win32' | 'darwin' | 'linux'
  apiBaseUrlHost?: string
  organizationUUID?: string
  accountUUID?: string
  userType?: string
  subscriptionType?: string
  rateLimitTier?: string
  firstTokenTime?: number
  email?: string
  appVersion?: string
  github?: GitHubActionsMetadata
}

// ---------------------------------------------------------------------------
// Internal refresh-signal stub (preserves onGrowthBookRefresh semantics
// without any real backing store)
// ---------------------------------------------------------------------------

type GrowthBookRefreshListener = () => void | Promise<void>

const refreshListeners = new Set<GrowthBookRefreshListener>()

// ---------------------------------------------------------------------------
// Public API — all functions are no-ops or pass-through defaults
// ---------------------------------------------------------------------------

/**
 * Register a callback to fire when GrowthBook feature values refresh.
 * In this stub, the signal never fires, so the callback is never invoked.
 * Returns an unsubscribe function (matches original signature).
 */
export function onGrowthBookRefresh(
  listener: GrowthBookRefreshListener,
): () => void {
  refreshListeners.add(listener)
  return () => {
    refreshListeners.delete(listener)
  }
}

/**
 * Returns false — no env-var overrides are active in the stub.
 */
export function hasGrowthBookEnvOverride(_feature: string): boolean {
  return false
}

/**
 * Returns an empty record — no features are loaded from a remote server.
 */
export function getAllGrowthBookFeatures(): Record<string, unknown> {
  return {}
}

/**
 * Returns an empty record — no config overrides exist.
 */
export function getGrowthBookConfigOverrides(): Record<string, unknown> {
  return {}
}

/**
 * No-op — config overrides are not persisted in the stub.
 */
export function setGrowthBookConfigOverride(
  _feature: string,
  _value: unknown,
): void {
  // no-op
}

/**
 * No-op — nothing to clear.
 */
export function clearGrowthBookConfigOverrides(): void {
  // no-op
}

/**
 * Returns the hostname of ANTHROPIC_BASE_URL when it points at a non-Anthropic
 * proxy, or undefined for the default api.anthropic.com endpoint.
 * (Pure env-var read — safe to keep in the stub.)
 */
export function getApiBaseUrlHost(): string | undefined {
  const baseUrl = process.env.ANTHROPIC_BASE_URL
  if (!baseUrl) return undefined
  try {
    const host = new URL(baseUrl).host
    if (host === 'api.anthropic.com') return undefined
    return host
  } catch {
    return undefined
  }
}

/**
 * Initialise GrowthBook — stub returns null immediately.
 */
export async function initializeGrowthBook(): Promise<null> {
  return null
}

/**
 * @deprecated Use getFeatureValue_CACHED_MAY_BE_STALE instead.
 * Always resolves to defaultValue.
 */
export async function getFeatureValue_DEPRECATED<T>(
  _feature: string,
  defaultValue: T,
): Promise<T> {
  return defaultValue
}

/**
 * Returns defaultValue immediately — no network call, no cache lookup.
 * This is the primary feature-flag getter used throughout the codebase.
 */
export function getFeatureValue_CACHED_MAY_BE_STALE<T>(
  _feature: string,
  defaultValue: T,
): T {
  return defaultValue
}

/**
 * @deprecated Use getFeatureValue_CACHED_MAY_BE_STALE instead.
 * Returns defaultValue immediately.
 */
export function getFeatureValue_CACHED_WITH_REFRESH<T>(
  _feature: string,
  defaultValue: T,
  _refreshIntervalMs: number,
): T {
  return defaultValue
}

/**
 * @deprecated Use getFeatureValue_CACHED_MAY_BE_STALE for new code.
 * Returns false — all Statsig gates are disabled in the stub.
 */
export function checkStatsigFeatureGate_CACHED_MAY_BE_STALE(
  _gate: string,
): boolean {
  return false
}

/**
 * Returns false — security restriction gates are disabled in the stub.
 */
export async function checkSecurityRestrictionGate(
  _gate: string,
): Promise<boolean> {
  return false
}

/**
 * Returns false — all entitlement gates are disabled in the stub.
 */
export async function checkGate_CACHED_OR_BLOCKING(
  _gate: string,
): Promise<boolean> {
  return false
}

/**
 * No-op — there is no GrowthBook client to refresh.
 */
export function refreshGrowthBookAfterAuthChange(): void {
  // no-op
}

/**
 * No-op — there is no GrowthBook client state to reset.
 */
export function resetGrowthBook(): void {
  refreshListeners.clear()
}

/**
 * No-op — there are no remote features to refresh.
 */
export async function refreshGrowthBookFeatures(): Promise<void> {
  // no-op
}

/**
 * No-op — there is no periodic refresh to set up.
 */
export function setupPeriodicGrowthBookRefresh(): void {
  // no-op
}

/**
 * No-op — there is no periodic refresh to stop.
 */
export function stopPeriodicGrowthBookRefresh(): void {
  // no-op
}

// ---------------------------------------------------------------------------
// Dynamic Config — semantic wrappers, same pass-through behaviour
// ---------------------------------------------------------------------------

/**
 * Returns defaultValue immediately.
 * In GrowthBook, dynamic configs are features with object values.
 */
export async function getDynamicConfig_BLOCKS_ON_INIT<T>(
  _configName: string,
  defaultValue: T,
): Promise<T> {
  return defaultValue
}

/**
 * Returns defaultValue immediately.
 */
export function getDynamicConfig_CACHED_MAY_BE_STALE<T>(
  _configName: string,
  defaultValue: T,
): T {
  return defaultValue
}
