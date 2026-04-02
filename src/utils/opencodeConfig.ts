import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

type OpenCodeModelEntry = {
  name?: string
  transport?: 'chat_completions' | 'responses' | 'codex_responses'
}

type OpenCodeProviderEntry = {
  name?: string
  api?: string
  env?: string[]
  options?: {
    baseURL?: string
    caCertPath?: string
    caFile?: string
    certFile?: string
    transport?: 'chat_completions' | 'responses' | 'codex_responses'
    headers?: Record<string, string>
  }
  models?: Record<string, OpenCodeModelEntry>
}

type OpenCodeConfig = {
  model?: string
  provider?: Record<string, OpenCodeProviderEntry>
  permissions?: {
    mode?: string
    permissionMode?: string
    allowAll?: boolean
    allowDangerouslySkipPermissions?: boolean
    allowedTools?: string[] | string
    disallowedTools?: string[] | string
  }
  coordinator?: {
    /**
     * Set to true to enable multi-agent coordinator mode at startup.
     * Equivalent to setting CLAUDE_CODE_COORDINATOR_MODE=1 in the environment.
     *
     * Example opencode.json:
     *   { "coordinator": { "enabled": true } }
     */
    enabled?: boolean
  }
  /**
   * Environment variables to inject at startup (before all other apply* calls).
   * Variables already set in the process environment take priority — config values
   * only apply when the env var is not already set.
   *
   * Example opencode.json:
   *   { "env": { "CLAUDE_CODE_EFFORT_LEVEL": "high" } }
   */
  env?: Record<string, string>
}

export type OpenCodeModelOption = {
  value: string
  label: string
  description: string
}

export type OpenCodePermissionSelection = {
  permissionMode?: string
  allowDangerouslySkipPermissions?: boolean
  allowedTools?: string[]
  disallowedTools?: string[]
}

type OpenCodeProviderSelection = {
  requestedModel?: string
  resolvedModel?: string
  providerKey?: string
  baseUrl?: string
  apiKey?: string
  caCertPath?: string
  transport?: 'chat_completions' | 'codex_responses'
  headers?: Record<string, string>
}

let cachedPath: string | null | undefined
let cachedConfig: OpenCodeConfig | null | undefined
const DEFAULT_OPENCODE_CONFIG_PATH = resolve(
  homedir(),
  '.config',
  'opencode',
  'opencode.json',
)

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function sanitizeApiKey(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed || trimmed === 'SUA_CHAVE') return undefined
  return trimmed
}

function parseLenientJson(text: string): unknown {
  const withoutComments = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1')
  const withoutTrailingCommas = withoutComments.replace(/,\s*([}\]])/g, '$1')
  return JSON.parse(withoutTrailingCommas)
}

function parseToolList(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    const values = value
      .filter((item): item is string => isNonEmptyString(item))
      .map(item => item.trim())
    return values.length > 0 ? values : undefined
  }
  if (isNonEmptyString(value)) {
    const values = value
      .split(/[\s,]+/)
      .map(item => item.trim())
      .filter(item => item.length > 0)
    return values.length > 0 ? values : undefined
  }
  return undefined
}

function getCandidateConfigPaths(
  env: NodeJS.ProcessEnv,
): string[] {
  const out: string[] = []
  const explicitPath = env.OPENCODE_CONFIG_PATH?.trim()
  if (explicitPath) {
    out.push(resolve(explicitPath))
    return out
  }

  out.push(DEFAULT_OPENCODE_CONFIG_PATH)
  return out
}

function findConfigPath(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  for (const path of getCandidateConfigPaths(env)) {
    if (existsSync(path)) return path
  }
  return null
}

function loadConfigFromDisk(path: string): OpenCodeConfig | null {
  try {
    const raw = readFileSync(path, 'utf8')
    const parsed = parseLenientJson(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as OpenCodeConfig
  } catch {
    return null
  }
}

export function getOpenCodeConfig(
  env: NodeJS.ProcessEnv = process.env,
): OpenCodeConfig | null {
  const path = findConfigPath(env)
  if (!path) return null
  if (cachedPath === path && cachedConfig !== undefined) {
    return cachedConfig
  }
  cachedPath = path
  cachedConfig = loadConfigFromDisk(path)
  return cachedConfig
}

export function hasOpenCodeProviderConfig(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return findConfigPath(env) !== null
}

function parseProviderScopedModel(
  model: string | undefined,
  providers: Record<string, OpenCodeProviderEntry>,
): { providerKey?: string; model?: string } {
  if (!isNonEmptyString(model)) return {}
  const trimmed = model.trim()
  const slashIndex = trimmed.indexOf('/')
  if (slashIndex <= 0) return { model: trimmed }

  const providerKey = trimmed.slice(0, slashIndex)
  const providerModel = trimmed.slice(slashIndex + 1).trim()
  if (!(providerKey in providers)) {
    return { model: trimmed }
  }
  return {
    providerKey,
    model: providerModel || undefined,
  }
}

function firstConfiguredModel(
  provider: OpenCodeProviderEntry | undefined,
): string | undefined {
  if (!provider?.models) return undefined
  for (const modelName of Object.keys(provider.models)) {
    if (isNonEmptyString(modelName)) return modelName
  }
  return undefined
}

export function getOpenCodeProviderSelection(params?: {
  model?: string
  baseUrl?: string
  env?: NodeJS.ProcessEnv
}): OpenCodeProviderSelection | null {
  const env = params?.env ?? process.env
  const config = getOpenCodeConfig(env)
  const providers = config?.provider
  if (!providers) return null

  const explicitModel = params?.model?.trim()
  const explicitRef = parseProviderScopedModel(explicitModel, providers)
  const defaultRef = parseProviderScopedModel(config?.model, providers)
  const requestedModel = explicitModel || config?.model?.trim() || undefined

  const providerOverride = env.OPENCODE_PROVIDER?.trim()
  const providerKey =
    explicitRef.providerKey ??
    (providerOverride && providerOverride in providers
      ? providerOverride
      : undefined) ??
    defaultRef.providerKey
  const provider = providerKey ? providers[providerKey] : undefined

  const resolvedModel =
    explicitRef.model ??
    (explicitModel ? explicitRef.model : defaultRef.model) ??
    firstConfiguredModel(provider) ??
    requestedModel
  const modelMeta =
    provider && resolvedModel
      ? provider.models?.[resolvedModel]
      : undefined
  const baseUrl =
    params?.baseUrl?.trim() ||
    provider?.options?.baseURL?.trim() ||
    provider?.api?.trim() ||
    undefined

  const envKeys = provider?.env ?? []
  // Provider-specific env keys take priority over the generic OPENAI_API_KEY.
  // This ensures that e.g. QPILOT_API_KEY is used for qpilot, even when
  // OPENAI_API_KEY is set in the environment for a different provider.
  const providerApiKey = envKeys
    .map(key => sanitizeApiKey(env[key]))
    .find((value): value is string => Boolean(value))
  const apiKey =
    providerApiKey ??
    sanitizeApiKey(env.OPENAI_API_KEY)
  const caCertPath =
    provider?.options?.caCertPath?.trim() ||
    provider?.options?.caFile?.trim() ||
    provider?.options?.certFile?.trim() ||
    undefined
  const transportCandidate =
    modelMeta?.transport ??
    provider?.options?.transport
  const transport =
    transportCandidate === 'responses' ||
    transportCandidate === 'codex_responses'
      ? 'codex_responses'
      : transportCandidate === 'chat_completions'
        ? 'chat_completions'
        : undefined
  const headers =
    provider?.options?.headers &&
    typeof provider.options.headers === 'object'
      ? Object.fromEntries(
          Object.entries(provider.options.headers).filter(
            ([key, value]) =>
              isNonEmptyString(key) && isNonEmptyString(value),
          ),
        )
      : undefined

  return {
    requestedModel,
    resolvedModel,
    providerKey,
    baseUrl,
    apiKey,
    caCertPath,
    transport,
    headers,
  }
}

export function getOpenCodeModelOptions(
  env: NodeJS.ProcessEnv = process.env,
): OpenCodeModelOption[] {
  const config = getOpenCodeConfig(env)
  const providers = config?.provider
  if (!providers) return []

  const options: OpenCodeModelOption[] = []
  for (const [providerKey, provider] of Object.entries(providers)) {
    const providerName = provider.name?.trim() || providerKey
    const models = provider.models ?? {}
    for (const [model, meta] of Object.entries(models)) {
      const value = `${providerKey}/${model}`
      const label = meta?.name?.trim() || model
      options.push({
        value,
        label,
        description: `${providerName} · ${model}`,
      })
    }
  }

  return options
}

export function getOpenCodePermissionSelection(
  env: NodeJS.ProcessEnv = process.env,
): OpenCodePermissionSelection | null {
  const config = getOpenCodeConfig(env)
  const permissions = config?.permissions
  if (!permissions || typeof permissions !== 'object') {
    return null
  }

  const rawMode =
    (isNonEmptyString(permissions.permissionMode)
      ? permissions.permissionMode
      : undefined) ??
    (isNonEmptyString(permissions.mode) ? permissions.mode : undefined)
  const allowAll = permissions.allowAll === true
  const allowDangerouslySkipPermissions =
    permissions.allowDangerouslySkipPermissions === true

  const permissionMode = allowAll
    ? 'bypassPermissions'
    : rawMode?.trim() || undefined

  const allowedTools = parseToolList(permissions.allowedTools)
  const disallowedTools = parseToolList(permissions.disallowedTools)

  if (
    !permissionMode &&
    !allowAll &&
    !allowDangerouslySkipPermissions &&
    !allowedTools &&
    !disallowedTools
  ) {
    return null
  }

  return {
    permissionMode,
    allowDangerouslySkipPermissions:
      allowAll ||
      allowDangerouslySkipPermissions ||
      permissionMode === 'bypassPermissions',
    allowedTools,
    disallowedTools,
  }
}

/**
 * Returns true if coordinator mode should be enabled based on the opencode.json
 * config file (`coordinator.enabled: true`).
 *
 * This is checked at startup in cli.tsx and sets CLAUDE_CODE_COORDINATOR_MODE=1
 * in the process environment so all downstream code picks it up via the existing
 * isCoordinatorMode() env-var check — no changes needed anywhere else.
 */
export function getOpenCodeCoordinatorEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const config = getOpenCodeConfig(env)
  return config?.coordinator?.enabled === true
}

/**
 * Returns the env vars defined in opencode.json under the `env` key, or an
 * empty object if none are configured.
 *
 * Callers (cli.tsx: applyOpenCodeEnvVars) are responsible for the "only-if-not-already-set"
 * guard — this function just reads and returns the raw Record.
 */
export function getOpenCodeEnvVars(
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const config = getOpenCodeConfig(env)
  const envVars = config?.env
  if (!envVars || typeof envVars !== 'object') return {}
  return Object.fromEntries(
    Object.entries(envVars).filter(
      ([key, value]) => isNonEmptyString(key) && isNonEmptyString(value),
    ),
  )
}
