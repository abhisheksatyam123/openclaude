import { describe, expect, test } from 'bun:test'
import {
  clampSessionMemoryForCompactBudget,
  MAX_SESSION_MEMORY_COMPACT_CHARS,
  SESSION_MEMORY_BUDGET_TRUNCATION_MARKER,
} from './sessionMemoryCompact.ts'

describe('clampSessionMemoryForCompactBudget', () => {
  test('returns content unchanged when within compact budget', () => {
    const sessionMemory = '# Current State\nAll good.'

    const result = clampSessionMemoryForCompactBudget(sessionMemory)

    expect(result.wasTruncated).toBe(false)
    expect(result.normalizedContent).toBe(sessionMemory)
  })

  test('clamps oversized manifest/ranking payloads to fixed budget', () => {
    const rankingBlob = JSON.stringify({
      manifest: {
        version: 1,
        rankingSignals: {
          distilledSummary: 'x'.repeat(MAX_SESSION_MEMORY_COMPACT_CHARS),
          perFileScores: Array.from({ length: 1200 }, (_, index) => ({
            file: `src/file-${index}.ts`,
            score: index / 10,
            reason: 'long explanation '.repeat(12),
          })),
        },
      },
    })

    const sessionMemory = `# Current State\n${rankingBlob}`
    const result = clampSessionMemoryForCompactBudget(sessionMemory)

    expect(result.wasTruncated).toBe(true)
    expect(result.normalizedContent.endsWith(SESSION_MEMORY_BUDGET_TRUNCATION_MARKER)).toBe(true)
    expect(result.normalizedContent.length).toBeLessThanOrEqual(
      MAX_SESSION_MEMORY_COMPACT_CHARS +
        SESSION_MEMORY_BUDGET_TRUNCATION_MARKER.length +
        2,
    )
  })

  test('trims trailing whitespace before appending truncation marker', () => {
    const oversized = 'a'.repeat(MAX_SESSION_MEMORY_COMPACT_CHARS + 100) + '    '

    const result = clampSessionMemoryForCompactBudget(oversized)

    expect(result.wasTruncated).toBe(true)
    expect(result.normalizedContent.includes(' \n\n')).toBe(false)
    expect(result.normalizedContent.endsWith(SESSION_MEMORY_BUDGET_TRUNCATION_MARKER)).toBe(true)
  })
})
