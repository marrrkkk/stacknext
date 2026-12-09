import { z } from 'zod'
import {
  baselineSchema,
  comparisonSchema,
  comparisonSummarySchema,
  environmentSnapshotSchema,
  testRunSchema,
} from '@stacknext/regression'

import {
  metaSchema,
  pageSchema,
} from './schemas-shared.js'

const runSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    projectName: z.string(),
    status: z.enum(['running', 'completed', 'failed', 'interrupted', 'incomplete']),
    createdAt: z.number(),
    completedAt: z.number().nullable(),
    durationMs: z.number().nullable(),
    scenarios: z.number(),
    samples: z.number(),
    verifiedSamples: z.number(),
    incompleteSamples: z.number(),
    environment: environmentSnapshotSchema,
  })
  .passthrough()

const baselineSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    projectName: z.string(),
    createdAt: z.number(),
    sourceRunId: z.string(),
    scenarios: z.number(),
    samples: z.number(),
    environment: environmentSnapshotSchema,
  })
  .passthrough()

const comparisonSummaryItemSchema = z
  .object({
    id: z.string(),
    projectName: z.string(),
    baselineId: z.string(),
    candidateId: z.string(),
    createdAt: z.number(),
    status: z.enum(['improved', 'regressed', 'unchanged', 'inconclusive']),
    severity: z.enum(['high', 'medium', 'low', 'none']),
    summary: comparisonSummarySchema,
    environmentCompatible: z.boolean(),
  })
  .passthrough()

export const testRunsOutputSchema = pageSchema(runSummarySchema)
export const testRunOutputSchema = testRunSchema.extend({ meta: metaSchema })
export const baselinesOutputSchema = pageSchema(baselineSummarySchema)
export const baselineOutputSchema = baselineSchema.extend({ meta: metaSchema })
export const comparisonsOutputSchema = pageSchema(comparisonSummaryItemSchema)
export const comparisonOutputSchema = comparisonSchema.extend({ meta: metaSchema })
