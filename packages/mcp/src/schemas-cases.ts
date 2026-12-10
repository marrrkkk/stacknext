import { z } from 'zod'
import { CASE_EVIDENCE_KINDS } from '@stacknext/core'

import {
  metaSchema,
  pageSchema,
} from './schemas-shared.js'

const caseActorSchema = z.string()
const caseEventBase = {
  at: z.number(),
  actor: caseActorSchema,
}
const caseOutputEventSchema = z.discriminatedUnion('kind', [
  z.object({
    ...caseEventBase,
    kind: z.literal('created'),
    title: z.string(),
    hypothesis: z.string().nullable().optional(),
    evidence: z.array(z.object({ kind: z.enum(CASE_EVIDENCE_KINDS), id: z.string() })).optional(),
    agentSessionId: z.string().nullable().optional(),
  }),
  z.object({
    ...caseEventBase,
    kind: z.literal('evidence_added'),
    evidence: z.object({ kind: z.enum(CASE_EVIDENCE_KINDS), id: z.string() }),
  }),
  z.object({ ...caseEventBase, kind: z.literal('note_added'), text: z.string() }),
  z.object({
    ...caseEventBase,
    kind: z.literal('verification_added'),
    verification: z.unknown(),
  }),
  z.object({
    ...caseEventBase,
    kind: z.literal('closed'),
    status: z.enum(['verified', 'refuted', 'abandoned']),
  }),
])

const caseSchema = z
  .object({
    version: z.literal(1),
    id: z.string(),
    title: z.string(),
    status: z.enum(['open', 'verified', 'refuted', 'abandoned']),
    hypothesis: z.string().nullable(),
    evidence: z.array(z.object({ kind: z.enum(CASE_EVIDENCE_KINDS), id: z.string() })),
    agentSessionId: z.string().nullable(),
    verification: z.unknown().nullable(),
    createdAt: z.number(),
    updatedAt: z.number(),
    events: z.array(caseOutputEventSchema),
  })
  .passthrough()

export const casesOutputSchema = pageSchema(caseSchema)
export const caseOutputSchema = caseSchema.extend({ meta: metaSchema }).passthrough()

/**
 * Bounded first-move brief. It intentionally carries no stacks, SQL, bodies,
 * headers or free text copied from telemetry — only ids and short labels.
 */
export const investigationBriefOutputSchema = z
  .object({
    project: z.string().nullable(),
    connection: z.object({
      instrumentation: z.enum(['connected', 'waiting', 'unknown']),
      instances: z.number().int(),
      /** Additive: bounded count of pinned traces in the live store. */
      pinnedTraces: z.number().int().optional(),
    }),
    counts: z.object({
      requests: z.number().int(),
      failedRequests: z.number().int(),
      slowRequests: z.number().int(),
      errors: z.number().int(),
      databaseQueries: z.number().int(),
    }),
    coverage: z.object({
      sample: z.object({
        requests: z.number().int(),
        spans: z.number().int(),
        errors: z.number().int(),
        databaseQueries: z.number().int(),
      }),
      statusCounts: z.record(z.string(), z.number().int()).nullable(),
      limitations: z.array(z.string()),
      notes: z.array(z.string()),
    }),
    diagnostics: z.array(
      z.object({
        id: z.string(),
        ruleId: z.string(),
        status: z.enum(['observed', 'possible', 'insufficient-evidence']),
        severity: z.enum(['info', 'warning', 'error']),
        title: z.string(),
      }),
    ),
    errors: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        route: z.string().nullable(),
        timestamp: z.number(),
        fingerprint: z.string(),
      }),
    ),
    slowRequests: z.array(
      z.object({
        traceId: z.string(),
        route: z.string().nullable(),
        durationMs: z.number().nullable(),
        statusCode: z.number().nullable(),
      }),
    ),
    suggestedCalls: z.array(
      z.object({
        tool: z.string(),
        args: z.record(z.string(), z.union([z.string(), z.number()])),
        reason: z.string(),
      }),
    ),
    /** Additive bounded pin metadata so agents know pinning is available. */
    pinning: z
      .object({
        count: z.number().int(),
        limit: z.number().int(),
      })
      .optional(),
    notes: z.array(z.string()),
    /**
     * Additive ranked "what's wrong now" view from the shared core aggregation.
     * Structural fields only — no free telemetry text is copied into the brief.
     */
    brief: z
      .object({
        totalFindings: z.number().int(),
        limit: z.number().int(),
        deduplicated: z.number().int(),
        truncated: z.number().int(),
        items: z.array(
          z.object({
            rank: z.number().int(),
            id: z.string(),
            ruleId: z.string(),
            severity: z.enum(['info', 'warning', 'error']),
            status: z.enum(['observed', 'possible', 'insufficient-evidence']),
            route: z.string().nullable(),
            nextLook: z.object({
              view: z.enum(['request', 'query', 'error', 'overview']),
              route: z.string().nullable(),
              method: z.string().nullable(),
              traceId: z.string().nullable(),
              queryFingerprint: z.string().nullable(),
              count: z.number().nullable(),
              totalMs: z.number().nullable(),
            }),
          }),
        ),
      })
      .optional(),
    meta: metaSchema,
  })
  .passthrough()
