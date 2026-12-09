import type { ReactElement } from 'react'
import type { DiagnosticFinding } from '@stacknext/core'
import {
  Card,
  CopyButton,
  KeyValue,
  PropertiesRail,
  shortId,
} from '../../components/ui'
import { CollapsibleCard, RelativeTime } from '../../components/details'
import { formatAbsolute, formatDateTime, formatNumber } from '../../format'

export function DetailRail({
  finding,
  affectedTraceCount,
  evidenceCount,
  onNavigate,
}: {
  finding: DiagnosticFinding
  affectedTraceCount: number
  evidenceCount: number
  onNavigate: (path: string) => void
}): ReactElement {
  return (
<PropertiesRail>
          <Card title="Details">
            <KeyValue
              entries={[
                {
                  label: 'Rule',
                  value: <span className="mono">{finding.ruleId}</span>,
                },
                { label: 'Category', value: finding.category },
                { label: 'Severity', value: finding.severity },
                { label: 'Status', value: finding.status },
                {
                  label: 'Route',
                  value: finding.route ? (
                    <span className="mono">{finding.route}</span>
                  ) : null,
                  emptyReason: 'The finding is route-independent.',
                },
                {
                  label: 'Method',
                  value: finding.method ?? null,
                  emptyReason: 'No HTTP method was attached.',
                },
                {
                  label: 'First seen',
                  value: <RelativeTime timestamp={finding.firstSeen} />,
                  title: formatAbsolute(finding.firstSeen),
                },
                {
                  label: 'Last seen',
                  value: <RelativeTime timestamp={finding.lastSeen} />,
                  title: formatAbsolute(finding.lastSeen),
                },
                {
                  label: 'Traces',
                  value: formatNumber(affectedTraceCount),
                  numeric: true,
                },
                {
                  label: 'Evidence items',
                  value: formatNumber(evidenceCount),
                  numeric: true,
                },
                {
                  label: 'Generated',
                  value: formatDateTime(finding.lastSeen),
                },
              ]}
            />
          </Card>

          <Card title="Fingerprint" subtitle="Stable within this rule set version">
            <div className="stack">
              <div className="fingerprint">
                <code>{finding.fingerprint}</code>
                <CopyButton value={finding.fingerprint} label="Copy fingerprint" small />
              </div>
              <p className="muted mono">{finding.id}</p>
              <p className="muted">
                Changing the rule set version can change this fingerprint. The
                finding id is stable for the current engine only.
              </p>
            </div>
          </Card>

          <CollapsibleCard
            title="Limitations"
            description="Why this is not a root-cause verdict."
            meta={<span className="tabular">{finding.limitations.length}</span>}
            storageKey="diagnostic:limitations"
            defaultOpen
          >
            <ul className="notes-list">
              {finding.limitations.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </CollapsibleCard>

          <Card title="Seen in" subtitle="Trace ids attached to this finding">
            {finding.traceIds.length === 0 ? (
              <p className="muted">No trace id was attached to this finding.</p>
            ) : (
              <div className="stack stack--tight">
                {finding.traceIds.slice(0, 8).map((traceId) => (
                  <button
                    type="button"
                    key={traceId}
                    className="link mono"
                    title={traceId}
                    onClick={() => onNavigate(`/traces/${traceId}`)}
                  >
                    {shortId(traceId)}
                  </button>
                ))}
              </div>
            )}
          </Card>
        </PropertiesRail>
  )
}
