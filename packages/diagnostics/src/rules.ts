import { deriveFindingAction, type DiagnosticFinding } from '@stacknext/core'
import { buildTraceIndex } from './trace.js'
import { errorFindings, serverErrorFindings } from './rules-errors.js'
import { repeatedHttpFindings } from './rules-http.js'
import { nPlusOneFindings } from './rules-n-plus-one.js'
import { slowRequestFindings, slowSpanFindings } from './rules-slow.js'
import type { DiagnosticRuleContext, RuleContext } from './rules-shared.js'

export { findingMatchesTrace } from './rules-shared.js'
export type { DiagnosticRuleContext } from './rules-shared.js'

export function evaluateDiagnosticRules(context: DiagnosticRuleContext): DiagnosticFinding[] {
  const index = context.traceIndex ?? buildTraceIndex(context.snapshot)
  const ruleContext: RuleContext = {
    snapshot: context.snapshot,
    config: context.config,
    slowRequestMs: context.slowRequestMs,
    index,
  }
  const findings = [
    ...nPlusOneFindings(ruleContext),
    ...slowRequestFindings(ruleContext),
    ...slowSpanFindings(ruleContext),
    ...repeatedHttpFindings(ruleContext),
    ...errorFindings(ruleContext),
    ...serverErrorFindings(ruleContext),
  ].map((finding) => ({ ...finding, action: deriveFindingAction(finding) }))
  const severityRank: Record<DiagnosticFinding['severity'], number> = {
    error: 0,
    warning: 1,
    info: 2,
  }
  return findings.sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      b.lastSeen - a.lastSeen ||
      a.id.localeCompare(b.id),
  )
}

