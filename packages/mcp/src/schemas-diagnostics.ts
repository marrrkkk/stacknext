import { z } from 'zod'
import { DIAGNOSTIC_RULE_IDS } from '@stacknext/core'

import {
  requestSummarySchema,
  spanSchema,
  errorSchema,
  databaseQuerySchema,
  metaSchema,
} from './schemas-shared.js'

const diagnosticMeasurementSchema = z
  .object({
    label: z.string(),
    value: z.union([z.number(), z.string(), z.boolean(), z.null()]),
    unit: z.string().optional(),
  })
  .passthrough()

const diagnosticSpanEvidenceSchema = z
  .object({
    spanId: z.string(),
    traceId: z.string(),
    name: z.string(),
    durationMs: z.number(),
    category: z.enum(['database', 'http', 'custom', 'framework', 'other']),
    status: z.string(),
    route: z.string().optional(),
    nextSpanType: z.string().optional(),
    selfDurationMs: z.number().optional(),
    nextPhase: z
      .enum([
        'request',
        'routing',
        'render',
        'route-handler',
        'fetch',
        'database',
        'client-components',
        'response',
        'middleware',
        'custom',
        'other',
      ])
      .optional(),
    parentSpanId: z.string().optional(),
    isRequestRoot: z.boolean().optional(),
  })
  .passthrough()

const diagnosticQueryEvidenceSchema = z
  .object({
    id: z.string(),
    traceId: z.string().nullable(),
    spanId: z.string().optional(),
    sqlFingerprint: z.string(),
    sqlPreview: z.string(),
    durationMs: z.number().nullable(),
    databaseSystem: z.string(),
    operation: z.string().optional(),
    success: z.boolean(),
    timestamp: z.number(),
  })
  .passthrough()

const diagnosticErrorEvidenceSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    message: z.string(),
    timestamp: z.number(),
    route: z.string().optional(),
    method: z.string().optional(),
    traceId: z.string().nullable(),
    fingerprint: z.string(),
    routeType: z.string().optional(),
    renderSource: z.string().optional(),
    renderType: z.string().optional(),
    revalidateReason: z.string().optional(),
    routerKind: z.string().optional(),
    digest: z.string().optional(),
    statusCode: z.number().optional(),
    spanId: z.string().optional(),
  })
  .passthrough()

const diagnosticContributorSchema = z
  .object({
    traceId: z.string().optional(),
    spanId: z.string().optional(),
    label: z.string(),
    category: z.enum(['database', 'http', 'custom', 'framework', 'other']),
    phase: z
      .enum([
        'request',
        'routing',
        'render',
        'route-handler',
        'fetch',
        'database',
        'client-components',
        'response',
        'middleware',
        'custom',
        'other',
      ])
      .optional(),
    selfMs: z.number(),
    durationMs: z.number().optional(),
  })
  .passthrough()

const diagnosticTraceOccurrenceSchema = z
  .object({
    traceId: z.string(),
    timestamp: z.number(),
    occurrences: z.number(),
    durationMs: z.number().optional(),
    contributor: z.string().optional(),
  })
  .passthrough()

const diagnosticEvidenceSchema = z
  .object({
    traceIds: z.array(z.string()),
    spans: z.array(diagnosticSpanEvidenceSchema),
    queries: z.array(diagnosticQueryEvidenceSchema),
    errors: z.array(diagnosticErrorEvidenceSchema),
    contributors: z.array(diagnosticContributorSchema).optional(),
    traces: z.array(diagnosticTraceOccurrenceSchema).optional(),
    measurements: z.array(diagnosticMeasurementSchema),
  })
  .passthrough()

const diagnosticFindingSchema = z
  .object({
    id: z.string(),
    ruleId: z.enum(DIAGNOSTIC_RULE_IDS),
    ruleVersion: z.number(),
    category: z.enum(['database', 'http', 'performance', 'errors', 'runtime']),
    severity: z.enum(['info', 'warning', 'error']),
    status: z.enum(['observed', 'possible', 'insufficient-evidence']),
    title: z.string(),
    summary: z.string(),
    detail: z.string(),
    route: z.string().nullable(),
    method: z.string().nullable(),
    traceIds: z.array(z.string()),
    affectedTraceCount: z.number().optional(),
    firstSeen: z.number(),
    lastSeen: z.number(),
    fingerprint: z.string(),
    evidence: diagnosticEvidenceSchema,
    verification: z.array(z.string()),
    limitations: z.array(z.string()),
  })
  .passthrough()

const diagnosticSampleSchema = z
  .object({
    firstEventTime: z.number().nullable(),
    lastEventTime: z.number().nullable(),
    retentionMs: z.number(),
    requests: z.number(),
    spans: z.number(),
    errors: z.number(),
    databaseQueries: z.number(),
    connectedInstances: z.number(),
    connected: z.boolean(),
    requestTraces: z.number().optional(),
    tracesWithoutRequestRoot: z.number().optional(),
    tracesWithMissingParents: z.number().optional(),
    unattributedSpans: z.number().optional(),
    ignoredControlFlowErrors: z.number().optional(),
    serverErrorsWithoutError: z.number().optional(),
  })
  .passthrough()

const diagnosticCountsSchema = z
  .object({
    total: z.number(),
    bySeverity: z.object({
      info: z.number(),
      warning: z.number(),
      error: z.number(),
    }),
    byCategory: z.object({
      database: z.number(),
      http: z.number(),
      performance: z.number(),
      errors: z.number(),
      runtime: z.number(),
    }),
    byStatus: z.object({
      observed: z.number(),
      possible: z.number(),
      'insufficient-evidence': z.number(),
    }),
  })
  .passthrough()

const diagnosticListResponseSchema = z
  .object({
    items: z.array(diagnosticFindingSchema),
    total: z.number(),
    limit: z.number(),
    offset: z.number(),
    generatedAt: z.number(),
    engineVersion: z.string(),
    ruleSetVersion: z.number(),
    sample: diagnosticSampleSchema,
    counts: diagnosticCountsSchema,
    notes: z.array(z.string()),
    limitations: z.array(z.string()),
  })
  .passthrough()

const diagnosticTraceContextSchema = z
  .object({
    traceId: z.string(),
    request: requestSummarySchema.nullable(),
    startTime: z.number(),
    endTime: z.number(),
    durationMs: z.number(),
    spanCount: z.number(),
    errorCount: z.number(),
    databaseQueryCount: z.number(),
    spans: z.array(spanSchema),
    errors: z.array(errorSchema),
    databaseQueries: z.array(databaseQuerySchema),
    missingParentSpanIds: z.array(z.string()),
  })
  .passthrough()

const diagnosticDetailResponseSchema = z
  .object({
    finding: diagnosticFindingSchema,
    trace: diagnosticTraceContextSchema.nullable(),
  })
  .passthrough()

export const diagnosticsOutputSchema = z
  .object({
    ...diagnosticListResponseSchema.shape,
    meta: metaSchema,
  })
  .passthrough()

export const diagnosticDetailOutputSchema = z
  .object({
    ...diagnosticDetailResponseSchema.shape,
    meta: metaSchema,
  })
  .passthrough()
