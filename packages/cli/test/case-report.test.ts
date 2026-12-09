import { describe, expect, it } from 'vitest'
import { foldCaseEvents, type CaseEvent } from '@stacknext/core'
import { buildCaseReport, formatCaseReport } from '../src/case-report.js'

const ID = 'case_12345678-1234-4234-8234-123456789abc'

const events: CaseEvent[] = [
  {
    kind: 'created',
    at: 10,
    actor: 'agent-1',
    title: 'Slow projects route',
    hypothesis: 'One query per project',
    evidence: [{ kind: 'trace', id: 'a'.repeat(32) }],
    agentSessionId: 'session-1',
  },
  { kind: 'evidence_added', at: 20, actor: 'agent-1', evidence: { kind: 'diagnostic', id: 'diag-1' } },
  { kind: 'note_added', at: 30, actor: 'agent-1', text: 'checked the trace' },
  {
    kind: 'verification_added',
    at: 40,
    actor: 'agent-1',
    verification: {
      verification: {
        claim: 'queries <= 2',
        result: 'supported',
        revision: 17,
        checks: [],
        sampleSize: 3,
      },
    },
  },
  { kind: 'closed', at: 50, actor: 'human', status: 'verified' },
]

describe('buildCaseReport', () => {
  const view = foldCaseEvents(events, ID)
  if (!view) throw new Error('fixture did not fold')
  const report = buildCaseReport(view)

  it('records what the agent saw and concluded', () => {
    expect(report.id).toBe(ID)
    expect(report.agentSessionId).toBe('session-1')
    expect(report.evidence.map((item) => item.kind)).toEqual(['trace', 'diagnostic'])
    expect(report.actors).toEqual(['agent-1', 'human'])
    expect(report.verification.claim).toBe('queries <= 2')
    expect(report.verification.revision).toBe(17)
  })

  it('labels a verified case with a deterministic verification as verified-claim', () => {
    expect(report.confidence).toBe('verified-claim')
    expect(report.limitations.some((line) => line.includes('not proof of a root cause'))).toBe(true)
  })

  it('does not claim verification when no verification exists', () => {
    const open = foldCaseEvents(events.slice(0, 3), ID)
    if (!open) throw new Error('fixture did not fold')
    const report = buildCaseReport(open)
    expect(report.confidence).toBe('open')
    expect(report.verification.present).toBe(false)
  })

  it('formats a reviewable report', () => {
    const text = formatCaseReport(report)
    expect(text).toContain('Case ' + ID)
    expect(text).toContain('Conclusion and verification')
    expect(text).toContain('Timeline (5)')
  })
})
