import type { DistilledNote } from './distilledNoteSchema.js'

const WIKILINK_REGEX = /\[\[([^\]]+)\]\]/g
const MARKDOWN_LINK_REGEX = /(?<!!)\[([^\]\n]+)\]\(([^)\n]+)\)/g

type LinkMatch = {
  index: number
  link: DistilledNote['links'][number]
}

function normalizeMarkdownHref(rawDestination: string): string {
  const destination = rawDestination.trim()
  if (destination.startsWith('<') && destination.endsWith('>')) {
    return destination.slice(1, -1).trim()
  }

  const withOptionalTitle = destination.match(/^([^\s]+)(?:\s+"[^"]*")?$/)
  if (withOptionalTitle && withOptionalTitle[1]) {
    return withOptionalTitle[1]
  }

  return destination
}

export function parseDistilledLinks(input: string): DistilledNote['links'] {
  const matches: LinkMatch[] = []

  for (const match of input.matchAll(WIKILINK_REGEX)) {
    const full = match[1]
    if (!full || match.index === undefined) {
      continue
    }

    const [targetPart, labelPart] = full.split('|', 2)
    const target = targetPart?.trim()
    if (!target) {
      continue
    }

    const label = labelPart?.trim() || undefined
    matches.push({
      index: match.index,
      link: {
        kind: 'wiki',
        target,
        label,
      },
    })
  }

  for (const match of input.matchAll(MARKDOWN_LINK_REGEX)) {
    if (match.index === undefined) {
      continue
    }

    const label = match[1]?.trim()
    const rawDestination = match[2]
    const href = rawDestination ? normalizeMarkdownHref(rawDestination) : ''
    if (!label || !href) {
      continue
    }

    matches.push({
      index: match.index,
      link: {
        kind: 'markdown',
        target: href,
        href,
        label,
      },
    })
  }

  return matches.sort((a, b) => a.index - b.index).map(match => match.link)
}
