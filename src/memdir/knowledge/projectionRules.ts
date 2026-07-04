import type { MemoryType } from '../memoryTypes.js'
import type { DistilledNote } from './distilledNoteSchema.js'

const DERIVABLE_SIGNAL_PATTERNS: readonly RegExp[] = [
  /\bsrc\//i,
  /\btest(s)?\//i,
  /\bfunction\b/i,
  /\bclass\b/i,
  /\binterface\b/i,
  /\benum\b/i,
  /\bcode\s+pattern(s)?\b/i,
  /\barchitecture\b/i,
  /\bfile\s+path(s)?\b/i,
  /\bgit\s+history\b/i,
  /`[^`]+`/,
]

export type DistilledMemoryProjection = {
  type: MemoryType
  reason: string
}

const USER_SIGNAL =
  /\b(user|role|background|experience|prefers|preference|communication style)\b/i
const FEEDBACK_SIGNAL =
  /\b(should|must|avoid|never|always|do not|don't|guideline|convention|policy)\b/i
const PROJECT_SIGNAL =
  /\b(deadline|incident|release|merge freeze|decision|rationale|milestone|stakeholder)\b/i
const REFERENCE_SIGNAL =
  /\b(http:\/\/|https:\/\/|dashboard|linear|slack|runbook|wiki|docs?)\b/i

export function containsDerivableCodeSignals(note: DistilledNote): boolean {
  const text = `${note.title}\n${note.summary}`
  return DERIVABLE_SIGNAL_PATTERNS.some(pattern => pattern.test(text))
}

function hasReferenceSignals(note: DistilledNote): boolean {
  if (REFERENCE_SIGNAL.test(`${note.title}\n${note.summary}`)) {
    return true
  }
  if (note.sourceRefs.some(sourceRef => sourceRef.kind === 'external')) {
    return true
  }
  return note.links.some(
    link => link.target.startsWith('http://') || link.target.startsWith('https://'),
  )
}

export function projectDistilledNoteToMemoryTypes(
  note: DistilledNote,
): DistilledMemoryProjection[] {
  if (containsDerivableCodeSignals(note)) {
    return []
  }

  const combinedText = `${note.title}\n${note.summary}`
  const projections: DistilledMemoryProjection[] = []

  if (USER_SIGNAL.test(combinedText)) {
    projections.push({
      type: 'user',
      reason: 'Contains stable user profile or collaboration preferences.',
    })
  }

  if (FEEDBACK_SIGNAL.test(combinedText)) {
    projections.push({
      type: 'feedback',
      reason: 'Contains guidance about preferred or disallowed execution behavior.',
    })
  }

  if (PROJECT_SIGNAL.test(combinedText)) {
    projections.push({
      type: 'project',
      reason: 'Contains project context, motivation, or timing that is not derivable from code.',
    })
  }

  if (hasReferenceSignals(note)) {
    projections.push({
      type: 'reference',
      reason: 'Contains pointers to external systems or resources.',
    })
  }

  const deduped = new Map<MemoryType, DistilledMemoryProjection>()
  for (const projection of projections) {
    if (!deduped.has(projection.type)) {
      deduped.set(projection.type, projection)
    }
  }

  return [...deduped.values()]
}
