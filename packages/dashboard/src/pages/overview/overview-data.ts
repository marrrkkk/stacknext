import { useEffect, useState } from 'react'
import type {
  CombinedOverviewResponse,
  CoverageReport,
  CoverageStatus,
  DiagnosticFinding,
  DiagnosticSeverity,
  ErrorGroup,
  OverviewResponse,
  PageResult,
  RequestSummary,
} from '@stacknext/core'
import { api } from '../../api'
import type { Segment } from '../../components/ui'

export interface OverviewData {
  overview: OverviewResponse | null
  requests: PageResult<RequestSummary> | null
  coverage: CoverageReport | null
  coverageError: string | null
  errorGroups: ErrorGroup[] | null
  errorTotal: number | null
  errorError: string | null
  errors: {
    overview: string | null
    requests: string | null
  }
}

export interface FindingGroup {
  key: string
  severity: DiagnosticSeverity
  title: string
  route: string | null
  count: number
  firstSeen: number
  lastSeen: number
  findings: DiagnosticFinding[]
}

export const SEVERITY_RANK: Record<DiagnosticSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
}

export const SEVERITY_TONE: Record<DiagnosticSeverity, Segment['tone']> = {
  error: 'danger',
  warning: 'warning',
  info: 'info',
}

export const SEVERITY_STATUS = {
  error: 'error',
  warning: 'warning',
  info: 'info',
} as const

export const COVERAGE_SEGMENTS: Array<{
  status: CoverageStatus
  tone: Segment['tone']
}> = [
  { status: 'not-observed', tone: 'warning' },
  { status: 'unknown', tone: 'neutral' },
  { status: 'active', tone: 'info' },
  { status: 'configured', tone: 'neutral' },
  { status: 'observed', tone: 'success' },
  { status: 'unsupported', tone: 'muted' },
]

export const COVERAGE_RANK: Record<CoverageStatus, number> = {
  'not-observed': 0,
  unknown: 1,
  observed: 2,
  active: 3,
  configured: 4,
  unsupported: 5,
}

/** The coverage table is split into two real tables only when two columns fit. */

export function useWideCoverage(): boolean {
  const [wide, setWide] = useState(
    () => window.matchMedia('(min-width: 1280px)').matches,
  )
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1280px)')
    const update = (): void => setWide(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return wide
}

function rejectionMessage(result: PromiseSettledResult<unknown>): string | null {
  if (result.status === 'fulfilled') return null
  return result.reason instanceof Error ? result.reason.message : String(result.reason)
}

function fulfilledValue<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === 'fulfilled' ? result.value : null
}

export function pathFor(request: RequestSummary): string {
  return request.route ?? request.name
}

export function groupFindings(findings: DiagnosticFinding[]): FindingGroup[] {
  const groups = new Map<string, FindingGroup>()
  for (const finding of findings) {
    const key = `${finding.ruleId}:${finding.route ?? ''}:${finding.title}`
    const existing = groups.get(key)
    if (existing) {
      existing.count += 1
      existing.firstSeen = Math.min(existing.firstSeen, finding.firstSeen)
      existing.lastSeen = Math.max(existing.lastSeen, finding.lastSeen)
      existing.findings.push(finding)
      continue
    }
    groups.set(key, {
      key,
      severity: finding.severity,
      title: finding.title,
      route: finding.route,
      count: 1,
      firstSeen: finding.firstSeen,
      lastSeen: finding.lastSeen,
      findings: [finding],
    })
  }
  return [...groups.values()].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      b.count - a.count ||
      b.lastSeen - a.lastSeen,
  )
}

export async function loadOverviewData(signal: AbortSignal): Promise<OverviewData> {
  let overviewValue: OverviewResponse | null = null
  let requestsValue: PageResult<RequestSummary> | null = null
  const errors: { overview: string | null; requests: string | null } = {
    overview: null,
    requests: null,
  }
  let combined: CombinedOverviewResponse | null = null
  try {
    combined = await api.overviewCombined({ limit: 24, sort: 'recent' }, signal)
  } catch (error) {
    if (signal.aborted) throw error
    // Older collectors have no combined endpoint; keep the two reads.
    const [overview, requests] = await Promise.allSettled([
      api.overview(signal),
      api.requests({ limit: 24, sort: 'recent' }, signal),
    ])
    overviewValue = fulfilledValue(overview)
    requestsValue = fulfilledValue(requests)
    errors.overview = rejectionMessage(overview)
    errors.requests = rejectionMessage(requests)
  }
  if (combined) {
    overviewValue = combined
    requestsValue = combined.requests
  }
  // The combined payload already carries coverage and bounded error groups.
  // Only ask for them separately when talking to an older collector.
  let coverage = overviewValue?.coverage ?? null
  let coverageError: string | null = null
  if (!coverage) {
    const fallback = await Promise.allSettled([api.coverage(signal)])
    coverage = fulfilledValue(fallback[0])
    coverageError = rejectionMessage(fallback[0])
  }
  let errorGroups = overviewValue?.recentErrorGroups ?? null
  let errorTotal = overviewValue?.summary.errorCount ?? null
  let errorError: string | null = null
  if (!errorGroups) {
    const fallback = await Promise.allSettled([api.errors({ limit: 5 }, signal)])
    const errorList = fulfilledValue(fallback[0])
    errorGroups = errorList?.groups ?? null
    errorTotal = errorList?.total ?? errorTotal
    errorError = rejectionMessage(fallback[0])
  }
  return {
    overview: overviewValue,
    requests: requestsValue,
    coverage,
    coverageError,
    errorGroups,
    errorTotal,
    errorError,
    errors,
  }

  }

export interface SlowestGroup {
  key: string
  method: string | null
  route: string
  count: number
  maxDuration: number
  slowest: RequestSummary
  errorCount: number
}

export function groupSlowestRequests(recentRequests: RequestSummary[]): SlowestGroup[] {
  const groups = new Map<string, SlowestGroup>()
  for (const request of recentRequests) {
    const route = pathFor(request)
    const key = `${request.method ?? ''}:${route}`
    const existing = groups.get(key)
    if (existing) {
      existing.count += 1
      if ((request.durationMs ?? 0) > existing.maxDuration) {
        existing.maxDuration = request.durationMs ?? 0
        existing.slowest = request
      }
      existing.errorCount += request.failed ? 1 : 0
    } else {
      groups.set(key, {
        key,
        method: request.method,
        route,
        count: 1,
        maxDuration: request.durationMs ?? 0,
        slowest: request,
        errorCount: request.failed ? 1 : 0,
      })
    }
  }
  return [...groups.values()].sort((a, b) => b.maxDuration - a.maxDuration).slice(0, 5)
}
