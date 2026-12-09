import { z } from 'zod'

const portSchema = z.number().int().min(1024).max(65535)

/** Single source for the documented collector defaults (see AGENTS.md). */
export const DEFAULT_MAX_SPANS = 5_000
export const DEFAULT_RETENTION_MS = 600_000
export const DEFAULT_SLOW_REQUEST_MS = 500
export const DEFAULT_DASHBOARD_PORT = 4400
/** Default per-request timeout for loopback collector HTTP calls. */
export const DEFAULT_TRANSPORT_TIMEOUT_MS = 5_000
/** Maximum configurable slow-request / duration threshold (10 minutes). */
export const MAX_SLOW_THRESHOLD_MS = 600_000
/** Maximum configurable retention window (24 hours). */
export const MAX_RETENTION_MS = 86_400_000

const DEFAULT_SLOW_SPAN_THRESHOLDS = {
  databaseMs: 250,
  httpMs: 500,
  customMs: 300,
  frameworkMs: 500,
  otherMs: 500,
}

export const stackNextConfigSchema = z
  .object({
    projectName: z.string().min(1).max(200).optional(),
    dashboard: z
      .object({
        port: portSchema.default(DEFAULT_DASHBOARD_PORT),
      })
      .strict()
      .default({ port: DEFAULT_DASHBOARD_PORT }),
    collector: z
      .object({
        maxSpans: z.number().int().min(100).max(100_000).default(DEFAULT_MAX_SPANS),
        retentionMs: z.number().int().min(30_000).max(MAX_RETENTION_MS).default(DEFAULT_RETENTION_MS),
      })
      .strict()
      .default({ maxSpans: DEFAULT_MAX_SPANS, retentionMs: DEFAULT_RETENTION_MS }),
    instrumentation: z
      .object({
        verbose: z.boolean().default(false),
        captureFetch: z.boolean().default(true),
        captureErrors: z.boolean().default(true),
      })
      .strict()
      .default({ verbose: false, captureFetch: true, captureErrors: true }),
    privacy: z
      .object({
        captureHeaders: z.boolean().default(false),
        captureRequestBodies: z.boolean().default(false),
        captureSqlParameters: z.boolean().default(false),
        redactSensitiveData: z.literal(true).default(true),
      })
      .strict()
      .default({
        captureHeaders: false,
        captureRequestBodies: false,
        captureSqlParameters: false,
        redactSensitiveData: true,
      }),
    database: z
      .object({
        drizzle: z.boolean().default(false),
        prisma: z.boolean().default(false),
      })
      .strict()
      .default({ drizzle: false, prisma: false }),
    diagnostics: z
      .object({
        enabled: z.boolean().default(true),
        repeatedQueryMin: z.number().int().min(2).max(100).default(5),
        slowSpans: z
          .object({
            databaseMs: z.number().int().min(1).max(MAX_SLOW_THRESHOLD_MS).default(250),
            httpMs: z.number().int().min(1).max(MAX_SLOW_THRESHOLD_MS).default(500),
            customMs: z.number().int().min(1).max(MAX_SLOW_THRESHOLD_MS).default(300),
            frameworkMs: z.number().int().min(1).max(MAX_SLOW_THRESHOLD_MS).default(500),
            otherMs: z.number().int().min(1).max(MAX_SLOW_THRESHOLD_MS).default(500),
          })
          .strict()
          .default({ ...DEFAULT_SLOW_SPAN_THRESHOLDS }),
        repeatedHttpMin: z.number().int().min(2).max(100).default(3),
        errorGrouping: z.boolean().default(true),
        errorGroupMin: z.number().int().min(2).max(100).default(2),
        maxFindings: z.number().int().min(10).max(1_000).default(100),
        /**
         * Opt-in: derive project-relative file:line hints from already-redacted
         * error stacks. Off by default because it exposes source locations.
         */
        sourceHints: z.boolean().default(false),
        /**
         * Opt-in: pin the traces behind error, slow-request and N+1 findings so
         * they survive the retention window. Bounded by the store pin cap.
         */
        autoPin: z.boolean().default(false),
      })
      .strict()
      .default({
        enabled: true,
        repeatedQueryMin: 5,
        slowSpans: { ...DEFAULT_SLOW_SPAN_THRESHOLDS },
        repeatedHttpMin: 3,
        errorGrouping: true,
        errorGroupMin: 2,
        maxFindings: 100,
        sourceHints: false,
        autoPin: false,
      }),
    slowRequestMs: z.number().int().min(1).max(MAX_SLOW_THRESHOLD_MS).default(DEFAULT_SLOW_REQUEST_MS),
    snapshots: z
      .object({
        autoOnExit: z.boolean().default(true),
        autoOnError: z.boolean().default(true),
        autoKeep: z.number().int().min(1).max(100).default(10),
        maxBytes: z
          .number()
          .int()
          .min(1_048_576)
          .max(268_435_456)
          .default(67_108_864),
      })
      .strict()
      .default({
        autoOnExit: true,
        autoOnError: true,
        autoKeep: 10,
        maxBytes: 67_108_864,
      }),
    /** Local-only agent read audit. Opt out with `agents.audit: false`. */
    agents: z
      .object({
        audit: z.boolean().default(true),
      })
      .strict()
      .default({ audit: true }),
  })
  .strict()

export type StackNextConfig = z.infer<typeof stackNextConfigSchema>

export class StackNextConfigError extends Error {
  readonly issues: string[]

  constructor(message: string, issues: string[] = []) {
    super(
      issues.length > 0
        ? `${message}:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`
        : message,
    )
    this.name = 'StackNextConfigError'
    this.issues = issues
  }
}

export function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(root)'
    return `${path}: ${issue.message}`
  })
}

export function parseStackNextConfig(input: unknown): StackNextConfig {
  const result = stackNextConfigSchema.safeParse(input)
  if (!result.success) {
    throw new StackNextConfigError(
      'Invalid StackNext configuration',
      formatIssues(result.error),
    )
  }
  const config = result.data
  if (config.privacy.captureRequestBodies) {
    throw new StackNextConfigError(
      'Invalid StackNext configuration',
      ['privacy.captureRequestBodies: request bodies are not captured by StackNext'],
    )
  }
  if (config.privacy.captureSqlParameters) {
    throw new StackNextConfigError(
      'Invalid StackNext configuration',
      ['privacy.captureSqlParameters: SQL parameters are not captured by StackNext'],
    )
  }
  if (config.privacy.captureHeaders) {
    throw new StackNextConfigError(
      'Invalid StackNext configuration',
      ['privacy.captureHeaders: request headers are not captured by StackNext'],
    )
  }
  return config
}

export const DEFAULT_CONFIG: StackNextConfig = parseStackNextConfig({})
