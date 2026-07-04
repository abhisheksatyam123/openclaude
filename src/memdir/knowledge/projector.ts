import type { MemoryType } from '../memoryTypes.js'
import { parseMemoryType } from '../memoryTypes.js'
import { parseFrontmatter } from '../../utils/frontmatterParser.js'

const DISTILLED_SOURCE_VALUE = 'distill-first'

const DISTILLED_TYPE_MAP: Record<string, MemoryType> = {
  user: 'user',
  user_profile: 'user',
  feedback: 'feedback',
  preference: 'feedback',
  correction: 'feedback',
  project: 'project',
  project_context: 'project',
  reference: 'reference',
  external_reference: 'reference',
}

const EXCLUDED_TYPE_VALUES = new Set([
  'architecture',
  'code_pattern',
  'debug_recipe',
  'file_structure',
  'git_history',
  'task_state',
])

const SENSITIVE_POLICY_TAGS = new Set([
  'credential',
  'password',
  'pii',
  'private_key',
  'secret',
  'sensitive',
  'token',
])

export const PROJECTION_SKIP_REASON_CODES = [
  'missing_name',
  'missing_description',
  'missing_content',
  'missing_type',
  'unknown_type',
  'excluded_type',
  'policy_excluded',
  'sensitive_content',
] as const

export type ProjectionSkipReasonCode =
  (typeof PROJECTION_SKIP_REASON_CODES)[number]

export type DistilledProjectionWrite = {
  name: string
  description: string
  type: MemoryType
  content: string
}

export type DistilledProjectionResult =
  | {
      status: 'write'
      write: DistilledProjectionWrite
      markdown: string
      sourceType: string
    }
  | {
      status: 'skip'
      reasonCode: ProjectionSkipReasonCode
      sourceType: string | null
    }

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function asBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value
  }
  return typeof value === 'string' && value.trim().toLowerCase() === 'true'
}

function readStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map(item => item.trim().toLowerCase())
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map(item => item.trim().toLowerCase())
      .filter(Boolean)
  }
  return []
}

function isDistilledCandidate(frontmatter: Record<string, unknown>): boolean {
  if (asBoolean(frontmatter.distilled)) {
    return true
  }

  const source = asNonEmptyString(frontmatter.source)
  if (source?.toLowerCase() === DISTILLED_SOURCE_VALUE) {
    return true
  }

  const kind = asNonEmptyString(frontmatter.candidate_kind)
  return kind?.toLowerCase() === 'distilled_note'
}

function toYamlScalar(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `"${escaped}"`
}

function renderProjectedMarkdown(write: DistilledProjectionWrite): string {
  return [
    '---',
    `name: ${toYamlScalar(write.name)}`,
    `description: ${toYamlScalar(write.description)}`,
    `type: ${write.type}`,
    '---',
    '',
    write.content,
    '',
  ].join('\n')
}

export function projectDistilledCandidateMarkdown(
  markdown: string,
): DistilledProjectionResult | null {
  const { frontmatter, content } = parseFrontmatter(markdown)
  if (!isDistilledCandidate(frontmatter)) {
    return null
  }

  const sourceTypeRaw =
    asNonEmptyString(frontmatter.candidate_type) ?? asNonEmptyString(frontmatter.type)
  const sourceType = sourceTypeRaw?.toLowerCase() ?? null

  if (asBoolean(frontmatter.exclude_from_memory)) {
    return { status: 'skip', reasonCode: 'policy_excluded', sourceType }
  }

  const policyTags = readStringArray(frontmatter.policy_tags)
  if (policyTags.some(tag => SENSITIVE_POLICY_TAGS.has(tag))) {
    return { status: 'skip', reasonCode: 'sensitive_content', sourceType }
  }

  if (asBoolean(frontmatter.contains_sensitive_data)) {
    return { status: 'skip', reasonCode: 'sensitive_content', sourceType }
  }

  if (sourceType === null) {
    return { status: 'skip', reasonCode: 'missing_type', sourceType }
  }

  const mappedType = parseMemoryType(sourceType) ?? DISTILLED_TYPE_MAP[sourceType]
  if (!mappedType) {
    if (EXCLUDED_TYPE_VALUES.has(sourceType)) {
      return { status: 'skip', reasonCode: 'excluded_type', sourceType }
    }
    return { status: 'skip', reasonCode: 'unknown_type', sourceType }
  }

  const name = asNonEmptyString(frontmatter.name)
  if (name === null) {
    return { status: 'skip', reasonCode: 'missing_name', sourceType }
  }

  const description = asNonEmptyString(frontmatter.description)
  if (description === null) {
    return { status: 'skip', reasonCode: 'missing_description', sourceType }
  }

  const body = content.trim()
  if (body.length === 0) {
    return { status: 'skip', reasonCode: 'missing_content', sourceType }
  }

  const write: DistilledProjectionWrite = {
    name,
    description,
    type: mappedType,
    content: body,
  }

  return {
    status: 'write',
    write,
    sourceType,
    markdown: renderProjectedMarkdown(write),
  }
}
