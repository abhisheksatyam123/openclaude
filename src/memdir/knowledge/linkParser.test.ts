import { describe, expect, test } from 'bun:test'
import { parseDistilledLinks } from './linkParser.js'

describe('parseDistilledLinks', () => {
  test('parses wikilinks with and without labels', () => {
    const links = parseDistilledLinks(
      'See [[Release Plan]] and [[Merge Freeze#Timeline|freeze timeline]].',
    )

    expect(links).toEqual([
      { kind: 'wiki', target: 'Release Plan', label: undefined },
      {
        kind: 'wiki',
        target: 'Merge Freeze#Timeline',
        label: 'freeze timeline',
      },
    ])
  })

  test('parses markdown links and ignores image links', () => {
    const links = parseDistilledLinks(
      'Use [runbook](https://example.com/runbook) and ![logo](https://example.com/logo.png).',
    )

    expect(links).toEqual([
      {
        kind: 'markdown',
        target: 'https://example.com/runbook',
        href: 'https://example.com/runbook',
        label: 'runbook',
      },
    ])
  })

  test('preserves source order across wiki and markdown link types', () => {
    const links = parseDistilledLinks(
      '[[First]] then [Second](https://second.example) then [[Third|3rd]]',
    )

    expect(links.map(link => `${link.kind}:${link.target}`)).toEqual([
      'wiki:First',
      'markdown:https://second.example',
      'wiki:Third',
    ])
  })

  test('supports markdown angle-bracket links and optional title suffix', () => {
    const links = parseDistilledLinks(
      '[runbook](<https://example.com/runbook>) and [policy](https://example.com/policy "Policy Doc")',
    )

    expect(links).toEqual([
      {
        kind: 'markdown',
        target: 'https://example.com/runbook',
        href: 'https://example.com/runbook',
        label: 'runbook',
      },
      {
        kind: 'markdown',
        target: 'https://example.com/policy',
        href: 'https://example.com/policy',
        label: 'policy',
      },
    ])
  })

  test('drops malformed links with empty targets', () => {
    const links = parseDistilledLinks('[[  ]] [ok](https://ok.example)')
    expect(links).toEqual([
      {
        kind: 'markdown',
        target: 'https://ok.example',
        href: 'https://ok.example',
        label: 'ok',
      },
    ])
  })
})
