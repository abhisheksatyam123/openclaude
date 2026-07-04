import { describe, expect, test } from 'bun:test'
import {
  projectDistilledCandidateMarkdown,
  type DistilledProjectionResult,
} from './projector.js'

describe('projectDistilledCandidateMarkdown', () => {
  test('maps valid distilled candidate to allowed memory type', () => {
    const input = `---
source: distill-first
candidate_type: preference
name: Response style preference
description: User prefers concise updates
---
Keep status updates concise and avoid repeating diff summaries.
`

    const result = projectDistilledCandidateMarkdown(input)

    expect(result).toEqual({
      status: 'write',
      sourceType: 'preference',
      write: {
        name: 'Response style preference',
        description: 'User prefers concise updates',
        type: 'feedback',
        content: 'Keep status updates concise and avoid repeating diff summaries.',
      },
      markdown: `---
name: "Response style preference"
description: "User prefers concise updates"
type: feedback
---

Keep status updates concise and avoid repeating diff summaries.
`,
    })
  })

  test('rejects sensitive distilled candidate with deterministic reason code', () => {
    const input = `---
source: distill-first
candidate_type: reference
name: Service credential
description: Access token for pager integration
policy_tags: [secret, token]
---
Token is sk-live-abc123
`

    const result = projectDistilledCandidateMarkdown(input)

    expect(result).toEqual({
      status: 'skip',
      reasonCode: 'sensitive_content',
      sourceType: 'reference',
    })
  })

  test('rejects unknown type with deterministic reason code', () => {
    const input = `---
source: distill-first
candidate_type: roadmap
name: Unknown type
description: Not in taxonomy
---
Potential roadmap detail.
`

    const result = projectDistilledCandidateMarkdown(input)

    expect(result).toEqual({
      status: 'skip',
      reasonCode: 'unknown_type',
      sourceType: 'roadmap',
    })
  })

  test('returns stable deterministic output across repeated runs', () => {
    const input = `---
source: distill-first
candidate_type: user_profile
name: User role
description: User is staff engineer
---
User is a staff engineer focused on reliability.
`

    const first = projectDistilledCandidateMarkdown(input)
    const second = projectDistilledCandidateMarkdown(input)

    expect(first).toEqual(second)
    expect(first).toEqual({
      status: 'write',
      sourceType: 'user_profile',
      write: {
        name: 'User role',
        description: 'User is staff engineer',
        type: 'user',
        content: 'User is a staff engineer focused on reliability.',
      },
      markdown: `---
name: "User role"
description: "User is staff engineer"
type: user
---

User is a staff engineer focused on reliability.
`,
    } satisfies DistilledProjectionResult)
  })
})
