import { describe, expect, test } from 'bun:test'
import { normalizeDistilledNote } from './distilledNoteSchema.js'
import { projectDistilledNoteToMemoryTypes } from './projectionRules.js'

describe('projectDistilledNoteToMemoryTypes', () => {
  test('projects non-derivable user/feedback/reference signals to memory types', () => {
    const note = normalizeDistilledNote({
      title: 'User preference for response style',
      summary:
        'User prefers terse responses, should avoid trailing summaries, and use https://grafana.internal for latency context.',
      sourceRefs: [{ kind: 'conversation', reference: 'turn:18' }],
      links: [{ kind: 'markdown', target: 'https://grafana.internal', href: 'https://grafana.internal', label: 'grafana' }],
    })

    const projectedTypes = projectDistilledNoteToMemoryTypes(note).map(
      projection => projection.type,
    )

    expect(projectedTypes).toEqual(['user', 'feedback', 'reference'])
  })

  test('projects project context from non-derivable timeline and rationale signals', () => {
    const note = normalizeDistilledNote({
      title: 'Release freeze decision',
      summary:
        'Merge freeze starts 2026-04-04 due to release deadline and stakeholder timeline pressure.',
      sourceRefs: [{ kind: 'conversation', reference: 'turn:22' }],
    })

    const projectedTypes = projectDistilledNoteToMemoryTypes(note).map(
      projection => projection.type,
    )

    expect(projectedTypes).toEqual(['project'])
  })

  test('blocks projection for derivable code-state summaries', () => {
    const note = normalizeDistilledNote({
      title: 'Architecture update',
      summary:
        'The src/memdir folder now has a new function for code pattern matching and git history reconciliation.',
      sourceRefs: [{ kind: 'conversation', reference: 'turn:30' }],
    })

    expect(projectDistilledNoteToMemoryTypes(note)).toEqual([])
  })
})
