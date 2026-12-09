import { z } from 'zod'

import {
  errorItemSchema,
  databaseQueryItemSchema,
  traceSummarySchema,
  metaSchema,
} from './schemas-shared.js'
import { traceDetailOutputSchema } from './schemas-telemetry.js'

const snapshotSummarySchema = z
  .object({
    id: z.string(),
    createdAt: z.number(),
    source: z.enum(['manual', 'exit', 'error', 'import']),
    projectName: z.string(),
    collectorVersion: z.string(),
    label: z.string().optional(),
    sample: z.object({
      firstEventTime: z.number().nullable(),
      lastEventTime: z.number().nullable(),
      retentionMs: z.number(),
    }),
    stats: z.object({
      requests: z.number(),
      errors: z.number(),
      databaseQueries: z.number(),
      spans: z.number(),
    }),
    bytes: z.number(),
  })
  .passthrough()

export const snapshotsOutputSchema = z
  .object({
    items: z.array(snapshotSummarySchema),
    total: z.number(),
    limit: z.number(),
    offset: z.number(),
    invalid: z.number(),
    meta: metaSchema,
  })
  .passthrough()

export const snapshotOutputSchema = z
  .object({
    snapshot: snapshotSummarySchema,
    config: z.record(z.string(), z.unknown()),
    limitations: z.array(z.string()),
    traces: z.array(traceSummarySchema),
    errors: z.array(errorItemSchema),
    databaseQueries: z.array(databaseQueryItemSchema),
    meta: metaSchema,
  })
  .passthrough()

export const snapshotTraceOutputSchema = traceDetailOutputSchema
