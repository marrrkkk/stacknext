import { z } from 'zod'

import {
  healthSchema,
  requestSummarySchema,
  spanSchema,
  errorSchema,
  errorItemSchema,
  errorGroupSchema,
  databaseQuerySchema,
  databaseQueryItemSchema,
  traceSummarySchema,
  traceDetailSchema,
  summarySchema,
  coverageReportSchema,
  metaSchema,
  pageSchema,
} from './schemas-shared.js'

export const overviewOutputSchema = z
  .object({
    health: healthSchema,
    summary: summarySchema,
    coverage: coverageReportSchema.optional(),
    meta: metaSchema,
  })
  .passthrough()

export const requestsOutputSchema = pageSchema(requestSummarySchema)
export const tracesOutputSchema = pageSchema(traceSummarySchema)
export const databaseOutputSchema = pageSchema(databaseQueryItemSchema)

export const traceDetailOutputSchema = z
  .object({
    traceId: z.string(),
    request: requestSummarySchema.nullable(),
    spans: z.array(spanSchema),
    errors: z.array(errorSchema),
    databaseQueries: z.array(databaseQuerySchema),
    startTime: z.number(),
    endTime: z.number(),
    durationMs: z.number(),
    missingParentSpanIds: z.array(z.string()),
    meta: metaSchema,
  })
  .passthrough()

export const errorsOutputSchema = z
  .object({
    items: z.array(errorItemSchema),
    total: z.number(),
    limit: z.number(),
    offset: z.number(),
    groups: z.array(errorGroupSchema),
    meta: metaSchema,
  })
  .passthrough()

export const errorDetailOutputSchema = z
  .object({
    error: errorItemSchema,
    trace: traceDetailSchema.nullable(),
    meta: metaSchema,
  })
  .passthrough()
