import type { DiagnosticBrief, DiagnosticBriefItem } from '@stacknext/core'
import { actionHref } from '../../findingLinks'
import { Card, ListRow } from '../../components/ui'
import { ViewAll } from './primitives'

/** Maps a ranked brief item's bounded action to a stable dashboard deep link. */
function briefItemHref(item: DiagnosticBriefItem): string {
  return actionHref(item.action, item.id)
}

export function BriefCard({
  brief,
  onNavigate,
}: {
  brief: DiagnosticBrief
  onNavigate: (path: string) => void
}): React.ReactElement | null {
  if (brief.items.length === 0) return null
  return (
    <Card
      title="What to look at first"
      subtitle="Ranked by severity, evidence status, then recency — not a score"
      actions={<ViewAll onClick={() => onNavigate('/diagnostics')} />}
      footer={
        <>
          <span>Deterministic evidence — not confirmed root causes.</span>
          <span className="nowrap">
            {brief.truncated > 0
              ? `Top ${brief.limit} of ${brief.totalFindings}`
              : `${brief.totalFindings} finding${brief.totalFindings === 1 ? '' : 's'}`}
          </span>
        </>
      }
      className="overview__brief-card"
    >
      <ul className="overview-list brief-list">
        {brief.items.map((item) => (
          <li key={item.id}>
            <ListRow
              leading={
                <span className="brief-rank mono" aria-hidden="true">
                  {item.rank}
                </span>
              }
              primary={item.title}
              secondary={
                <>
                  <span className="mono muted">{item.reason}</span>
                </>
              }
              reserveChevron
              onClick={() => onNavigate(briefItemHref(item))}
              title={`${item.title} — ${item.reason}`}
              ariaLabel={`${item.rank}. ${item.title}. ${item.reason}. Open evidence.`}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}
