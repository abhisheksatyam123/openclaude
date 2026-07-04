import { z } from 'zod/v4'

export const DISTILLED_LINK_KINDS = ['wiki', 'markdown'] as const
export type DistilledLinkKind = (typeof DISTILLED_LINK_KINDS)[number]

export const SOURCE_REF_KINDS = [
  'memory_file',
  'conversation',
  'external',
] as const
export type DistilledSourceRefKind = (typeof SOURCE_REF_KINDS)[number]

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

const DistilledNoteLinkSchema = z.object({
  kind: z.enum(DISTILLED_LINK_KINDS),
  target: z.string().min(1).max(512).transform(normalizeWhitespace),
  label: z.string().min(1).max(256).transform(normalizeWhitespace).optional(),
  href: z.string().min(1).max(1024).transform(normalizeWhitespace).optional(),
})

const DistilledSourceRefSchema = z.object({
  kind: z.enum(SOURCE_REF_KINDS),
  reference: z.string().min(1).max(1024).transform(normalizeWhitespace),
  note: z.string().min(1).max(512).transform(normalizeWhitespace).optional(),
})

const DistilledTimestampsSchema = z
  .object({
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    lastValidatedAt: z.string().datetime().optional(),
  })
  .superRefine((value, context) => {
    if (Date.parse(value.updatedAt) < Date.parse(value.createdAt)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'updatedAt must be greater than or equal to createdAt',
        path: ['updatedAt'],
      })
    }

    if (
      value.lastValidatedAt !== undefined &&
      Date.parse(value.lastValidatedAt) < Date.parse(value.createdAt)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'lastValidatedAt must be greater than or equal to createdAt',
        path: ['lastValidatedAt'],
      })
    }
  })

const DistilledBoundedIndexMetadataSchema = z
  .object({
    slot: z.number().int().min(0),
    maxSlots: z.number().int().min(1),
    estimatedBytes: z.number().int().min(0),
    maxBytes: z.number().int().min(1),
    isTruncated: z.boolean().default(false),
  })
  .superRefine((value, context) => {
    if (value.slot >= value.maxSlots) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'slot must be less than maxSlots',
        path: ['slot'],
      })
    }

    if (value.estimatedBytes > value.maxBytes) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'estimatedBytes must be less than or equal to maxBytes',
        path: ['estimatedBytes'],
      })
    }
  })

export const DistilledNoteSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(128)
    .transform(value => normalizeWhitespace(value).toLowerCase()),
  title: z.string().min(1).max(200).transform(normalizeWhitespace),
  summary: z.string().min(1).max(2000).transform(normalizeWhitespace),
  links: z.array(DistilledNoteLinkSchema).max(64).default([]),
  sourceRefs: z.array(DistilledSourceRefSchema).min(1).max(64),
  confidence: z.number().min(0).max(1).default(0.6),
  timestamps: DistilledTimestampsSchema,
  boundedIndex: DistilledBoundedIndexMetadataSchema,
})

export type DistilledNote = z.infer<typeof DistilledNoteSchema>
export type DistilledNoteInput = Omit<
  Partial<DistilledNote>,
  'timestamps' | 'boundedIndex'
> & {
  title: string
  summary: string
  sourceRefs: DistilledNote['sourceRefs']
  timestamps?: Partial<DistilledNote['timestamps']>
  boundedIndex?: Partial<DistilledNote['boundedIndex']>
}

function dedupeLinks(links: DistilledNote['links']): DistilledNote['links'] {
  const seen = new Set<string>()
  const deduped: DistilledNote['links'] = []
  for (const link of links) {
    const key = [link.kind, link.target, link.label ?? '', link.href ?? ''].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(link)
  }
  return deduped
}

function dedupeSourceRefs(
  sourceRefs: DistilledNote['sourceRefs'],
): DistilledNote['sourceRefs'] {
  const seen = new Set<string>()
  const deduped: DistilledNote['sourceRefs'] = []
  for (const sourceRef of sourceRefs) {
    const key = [sourceRef.kind, sourceRef.reference, sourceRef.note ?? ''].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(sourceRef)
  }
  return deduped
}

export function normalizeDistilledNote(
  input: DistilledNoteInput,
  now: Date = new Date(),
): DistilledNote {
  const isoNow = now.toISOString()
  const normalized = DistilledNoteSchema.parse({
    id: input.id ?? input.title,
    title: input.title,
    summary: input.summary,
    links: input.links ?? [],
    sourceRefs: input.sourceRefs,
    confidence: input.confidence,
    timestamps: {
      createdAt: input.timestamps?.createdAt ?? isoNow,
      updatedAt: input.timestamps?.updatedAt ?? isoNow,
      lastValidatedAt: input.timestamps?.lastValidatedAt,
    },
    boundedIndex: {
      slot: input.boundedIndex?.slot ?? 0,
      maxSlots: input.boundedIndex?.maxSlots ?? 200,
      estimatedBytes: input.boundedIndex?.estimatedBytes ?? 0,
      maxBytes: input.boundedIndex?.maxBytes ?? 25_000,
      isTruncated: input.boundedIndex?.isTruncated ?? false,
    },
  })

  return {
    ...normalized,
    links: dedupeLinks(normalized.links),
    sourceRefs: dedupeSourceRefs(normalized.sourceRefs),
  }
}
