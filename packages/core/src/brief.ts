import type {
  DiagnosticAction,
  DiagnosticFinding,
  DiagnosticSeverity,
  DiagnosticStatus,
} from './diagnostics.js'

/** Maximum number of ranked items in a bounded investigation brief. */
const DIAGNOSTIC_BRIEF_LIMIT = 5

const SEVERITY_RANK: Record<DiagnosticSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
}

const STATUS_RANK: Record<DiagnosticStatus, number> = {
  observed: 0,
  possible: 1,
  'insufficient-evidence': 2,
}

/** One bounded row in the ranked "what's wrong now" brief. */
export interface DiagnosticBriefItem {
  rank: number
  id: string
  ruleId: DiagnosticFinding['ruleId']
  category: DiagnosticFinding['category']
  severity: DiagnosticSeverity
  status: DiagnosticStatus
  title: string
  /** Short deterministic reason this item ranks where it does. */
  reason: string
  action: DiagnosticAction
}

/** A deterministic, bounded, deduplicated ranking of current findings. */
export interface DiagnosticBrief {
  generatedAt: number
  totalFindings: number
  limit: number
  items: DiagnosticBriefItem[]
  /** Present when findings were deduplicated by fingerprint + route. */
  deduplicated: number
  /** Present when the ranked list was capped at `limit`. */
  truncated: number
  notes: string[]
}

interface DiagnosticBriefOptions {
  limit?: number
  generatedAt?: number
}

/**
 * Deduplicate findings by their stable signature and rank the survivors for a
 * "what's wrong now" front door. Ranking is explainable: severity first, then
 * status confidence, then recency, then id for a stable tie-break. No score is
 * computed and no causality is implied.
 */
export function buildDiagnosticBrief(
  findings: readonly DiagnosticFinding[],
  options: DiagnosticBriefOptions = {},
): DiagnosticBrief {
  const limit = Math.min(
    DIAGNOSTIC_BRIEF_LIMIT,
    Math.max(1, Math.trunc(options.limit ?? DIAGNOSTIC_BRIEF_LIMIT)),
  )
  const generatedAt = options.generatedAt ?? 0

  const seen = new Set<string>()
  const unique: DiagnosticFinding[] = []
  for (const finding of findings) {
    const key = `${finding.ruleId}\u0000${finding.fingerprint}\u0000${finding.route ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(finding)
  }
  const deduplicated = findings.length - unique.length

  const ranked = [...unique].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      b.lastSeen - a.lastSeen ||
      a.id.localeCompare(b.id),
  )
  const kept = ranked.slice(0, limit)
  const notes: string[] = [
    'Findings are deterministic evidence from the current sample, not confirmed root causes.',
    'Ranking is severity, then evidence status, then recency; it is not a score.',
  ]
  if (deduplicated > 0) {
    notes.push(`${deduplicated} duplicate finding${deduplicated === 1 ? '' : 's'} were collapsed.`)
  }
  if (ranked.length > limit) {
    notes.push(`Showing ${limit} of ${ranked.length} ranked findings. Use \`diagnose\` for the full list.`)
  }
  return {
    generatedAt,
    totalFindings: findings.length,
    limit,
    items: kept.map((finding, index) => ({
      rank: index + 1,
      id: finding.id,
      ruleId: finding.ruleId,
      category: finding.category,
      severity: finding.severity,
      status: finding.status,
      title: finding.title,
      reason: briefReason(finding),
      action: finding.action ?? deriveFindingAction(finding),
    })),
    deduplicated,
    truncated: Math.max(0, ranked.length - limit),
    notes,
  }
}

function briefReason(finding: DiagnosticFinding): string {
  const parts: string[] = [finding.severity, finding.status]
  if (finding.route) parts.push(finding.route)
  if (finding.affectedTraceCount > 0) {
    parts.push(`${finding.affectedTraceCount} trace${finding.affectedTraceCount === 1 ? '' : 's'}`)
  }
  return parts.join(' · ')
}

/**
 * Derives a bounded, deterministic action from already-sanitized finding
 * fields. Exported so the rule engine and the brief builder share one source
 * of truth; findings produced before this field existed get a total action.
 */
export function deriveFindingAction(finding: DiagnosticFinding): DiagnosticAction {
  const occurrences = finding.evidence.traces.reduce((sum, trace) => sum + trace.occurrences, 0)
  const count = occurrences > 0 ? occurrences : finding.affectedTraceCount > 0 ? finding.affectedTraceCount : null
  const totalMs = finding.evidence.traces.reduce(
    (sum, trace) => sum + (trace.durationMs ?? 0),
    0,
  )
  return {
    summary: finding.summary,
    route: finding.route,
    method: finding.method,
    traceId: finding.traceIds[0] ?? null,
    queryFingerprint: finding.evidence.queries[0]?.sqlFingerprint ?? null,
    count,
    totalMs: totalMs > 0 ? Math.round(totalMs * 100) / 100 : null,
    suggestedView: suggestedViewFor(finding),
  }
}

function suggestedViewFor(finding: DiagnosticFinding): DiagnosticAction['suggestedView'] {
  switch (finding.ruleId) {
    case 'n-plus-one-queries':
    case 'repeated-external-http':
      return 'query'
    case 'error-fingerprint':
    case 'server-error-response':
      return 'error'
    case 'slow-request':
    case 'slow-span':
      return 'request'
    default:
      return 'overview'
  }
}
