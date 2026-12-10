import type { CaseView } from '@stacknext/core'

/**
 * A reviewable investigation report. It states what the agent saw, what it
 * concluded and how (or whether) the conclusion was verified. A conclusion is
 * only marked verified when the case was closed as `verified` and carries a
 * deterministic verification; it is never presented as a confirmed root cause.
 */
interface CaseReport {
  id: string
  title: string
  status: CaseView['status']
  hypothesis: string | null
  agentSessionId: string | null
  actors: string[]
  evidence: Array<{ kind: string; id: string }>
  /** Bounded, in-order account of what happened during the investigation. */
  timeline: Array<{ at: number; actor: string; kind: string; detail: string }>
  verification: {
    present: boolean
    result: string | null
    claim: string | null
    /** Explicit: a store revision ties the claim to one captured sample. */
    revision: number | null
  }
  /** Human label describing how much confidence the record supports. */
  confidence: 'verified-claim' | 'unverified-conclusion' | 'inconclusive' | 'open'
  limitations: string[]
}

function verificationInfo(view: CaseView): CaseReport['verification'] {
  const raw = view.verification
  if (raw === null || typeof raw !== 'object') {
    return { present: false, result: null, claim: null, revision: null }
  }
  const record = raw as Record<string, unknown>
  const inner =
    typeof record.verification === 'object' && record.verification !== null
      ? (record.verification as Record<string, unknown>)
      : record
  const result = typeof inner.result === 'string' ? inner.result : null
  const claim = typeof inner.claim === 'string' ? inner.claim : null
  const revision = typeof inner.revision === 'number' ? inner.revision : null
  return { present: true, result, claim, revision }
}

export function buildCaseReport(view: CaseView): CaseReport {
  const verification = verificationInfo(view)
  const actors = [...new Set(view.events.map((event) => event.actor))].sort()
  const timeline = view.events.map((event) => ({
    at: event.at,
    actor: event.actor,
    kind: event.kind,
    detail: describeEvent(event),
  }))
  let confidence: CaseReport['confidence']
  if (view.status === 'open') confidence = 'open'
  else if (verification.result === 'unverifiable' || verification.result === null) confidence = 'inconclusive'
  else if (view.status === 'verified' && verification.present) confidence = 'verified-claim'
  else confidence = 'unverified-conclusion'

  return {
    id: view.id,
    title: view.title,
    status: view.status,
    hypothesis: view.hypothesis,
    agentSessionId: view.agentSessionId,
    actors,
    evidence: view.evidence.map((item) => ({ kind: item.kind, id: item.id })),
    timeline,
    verification,
    confidence,
    limitations: [
      'A case records what was observed and what was concluded; it is not proof of a root cause.',
      'A verified-claim label means a deterministic verification supported the claim in one captured sample.',
      'Evidence ids are pointers into local records, not copies of captured data.',
    ],
  }
}

function describeEvent(event: CaseView['events'][number]): string {
  switch (event.kind) {
    case 'created':
      return event.hypothesis ? `hypothesis: ${event.hypothesis}` : 'case opened'
    case 'evidence_added':
      return `${event.evidence.kind}:${event.evidence.id}`
    case 'note_added':
      return event.text
    case 'verification_added':
      return 'verification claim saved'
    case 'closed':
      return `closed as ${event.status}`
    default:
      return 'unknown event'
  }
}

export function formatCaseReport(report: CaseReport): string {
  const lines: string[] = []
  lines.push(`Case ${report.id} — ${report.title}`)
  lines.push(`Status: ${report.status} · confidence: ${report.confidence}`)
  if (report.hypothesis) lines.push(`Hypothesis: ${report.hypothesis}`)
  if (report.agentSessionId) lines.push(`Agent session: ${report.agentSessionId}`)
  lines.push('')
  lines.push(`Evidence read (${report.evidence.length})`)
  for (const item of report.evidence) lines.push(`  · ${item.kind}:${item.id}`)
  lines.push('')
  lines.push('Conclusion and verification')
  if (report.verification.present) {
    lines.push(`  result: ${report.verification.result ?? 'unknown'}`)
    if (report.verification.claim) lines.push(`  claim: ${report.verification.claim}`)
    lines.push(`  revision: ${report.verification.revision ?? 'unknown'}`)
  } else {
    lines.push('  No deterministic verification was recorded.')
  }
  lines.push('')
  lines.push(`Timeline (${report.timeline.length})`)
  for (const step of report.timeline) {
    lines.push(`  · ${new Date(step.at).toISOString()} [${step.actor}] ${step.kind}: ${step.detail}`)
  }
  lines.push('')
  for (const limitation of report.limitations) lines.push(`· ${limitation}`)
  return lines.join('\n')
}
