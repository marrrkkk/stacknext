import type { CombinedOverviewResponse, OverviewResponse } from '@stacknext/core'

/**
 * A compact, honest "what to look at first" line for the dev terminal. It is
 * derived from the shared core brief, so the CLI, dashboard and MCP all agree.
 * At startup there is usually no traffic, so `null` is expected and reported as
 * waiting rather than as a healthy result.
 */
interface TopIssue {
  rank: number
  title: string
  reason: string
  view: string
}

export function topIssueFromOverview(
  overview: OverviewResponse | CombinedOverviewResponse | null,
): TopIssue | null {
  const item = overview?.diagnosticOverview?.brief?.items[0]
  if (!item) return null
  return {
    rank: item.rank,
    title: item.title,
    reason: item.reason,
    view: item.action.suggestedView,
  }
}

export function formatTopIssue(issue: TopIssue | null, dashboardUrl: string): string {
  if (!issue) {
    return `Diagnostics   waiting for evidence — open ${dashboardUrl} and make a request`
  }
  return `Diagnostics  #${issue.rank} ${issue.title} (${issue.reason}) — ${dashboardUrl}/diagnostics`
}
