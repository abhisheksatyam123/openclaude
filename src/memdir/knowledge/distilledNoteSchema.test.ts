import { describe, expect, test } from 'bun:test'
import {
  DistilledNoteSchema,
  normalizeDistilledNote,
} from './distilledNoteSchema.js'

describe('normalizeDistilledNote', () => {
  test('normalizes whitespace, default fields, and deduplicates links and sources', () => {
    const now = new Date('2026-04-02T00:00:00.000Z')
    const note = normalizeDistilledNote(
      {
        title: '  Merge   Freeze  ',
        summary: '  Freeze after Thursday for mobile release.  ',
        links: [
          { kind: 'wiki', target: ' Release Plan ' },
          { kind: 'wiki', target: 'Release Plan' },
        ],
        sourceRefs: [
          { kind: 'conversation', reference: ' turn:42 ' },
          { kind: 'conversation', reference: 'turn:42' },
        ],
      },
      now,
    )

    expect(note.id).toBe('merge freeze')
    expect(note.title).toBe('Merge Freeze')
    expect(note.summary).toBe('Freeze after Thursday for mobile release.')
    expect(note.confidence).toBe(0.6)
    expect(note.timestamps.createdAt).toBe('2026-04-02T00:00:00.000Z')
    expect(note.timestamps.updatedAt).toBe('2026-04-02T00:00:00.000Z')
    expect(note.links).toEqual([{ kind: 'wiki', target: 'Release Plan' }])
    expect(note.sourceRefs).toEqual([{ kind: 'conversation', reference: 'turn:42' }])
    expect(note.boundedIndex).toEqual({
      slot: 0,
      maxSlots: 200,
      estimatedBytes: 0,
      maxBytes: 25000,
      isTruncated: false,
    })
  })

  test('rejects invalid confidence values', () => {
    expect(() =>
      normalizeDistilledNote({
        title: 'x',
        summary: 'y',
        confidence: 1.2,
        sourceRefs: [{ kind: 'conversation', reference: 'turn:1' }],
      }),
    ).toThrow()
  })

  test('rejects invalid bounded index metadata', () => {
    expect(() =>
      DistilledNoteSchema.parse({
        id: 'x',
        title: 'x',
        summary: 'y',
        links: [],
        sourceRefs: [{ kind: 'conversation', reference: 'turn:1' }],
        confidence: 0.5,
        timestamps: {
          createdAt: '2026-04-02T00:00:00.000Z',
          updatedAt: '2026-04-02T00:00:00.000Z',
        },
        boundedIndex: {
          slot: 10,
          maxSlots: 5,
          estimatedBytes: 26_000,
          maxBytes: 25_000,
          isTruncated: false,
        },
      }),
    ).toThrow()
  })

  test('rejects timestamp ordering violations', () => {
    expect(() =>
      DistilledNoteSchema.parse({
        id: 'x',
        title: 'x',
        summary: 'y',
        links: [],
        sourceRefs: [{ kind: 'conversation', reference: 'turn:1' }],
        confidence: 0.5,
        timestamps: {
          createdAt: '2026-04-02T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
          lastValidatedAt: '2026-03-31T00:00:00.000Z',
        },
        boundedIndex: {
          slot: 0,
          maxSlots: 200,
          estimatedBytes: 0,
          maxBytes: 25_000,
          isTruncated: false,
        },
      }),
    ).toThrow()
  })
})
