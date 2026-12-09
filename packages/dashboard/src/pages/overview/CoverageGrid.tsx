import type { CoverageItem } from '@stacknext/core'
import { formatDateTime, formatNumber, formatRelative } from '../../format'
import { InfoHint, StatusIcon, cx } from '../../components/ui'

export function CoverageGrid({
  items,
  maxVolume,
  continuation = false,
}: {
  items: CoverageItem[]
  maxVolume: number
  continuation?: boolean
}): React.ReactElement {
  return (
    <div
      className="coverage-grid"
      role="table"
      aria-label={
        continuation ? 'Instrumentation coverage continued' : 'Instrumentation coverage'
      }
    >
      <div
        className={cx(
          'coverage-grid__header',
          continuation && 'coverage-grid__header--continuation',
        )}
        role="row"
      >
        <span className="coverage-cell coverage-cell--status" role="columnheader">
          <span className="sr-only">Status</span>
        </span>
        <span className="coverage-cell coverage-cell--signal" role="columnheader">
          Signal
        </span>
        <span className="coverage-cell coverage-cell--category" role="columnheader">
          Category
        </span>
        <span className="coverage-cell coverage-cell--volume" role="columnheader">
          Volume
        </span>
        <span className="coverage-cell coverage-cell--seen" role="columnheader">
          Last seen
        </span>
      </div>
      {items.map((item: CoverageItem) => (
        <div className="coverage-row" role="row" key={item.id}>
          <span className="coverage-cell coverage-cell--status" role="cell">
            <StatusIcon
              status={item.status}
              label={`${item.status}: ${item.label}`}
            />
          </span>
          <span className="coverage-cell coverage-cell--signal" role="cell">
            <span className="coverage-signal__name">
              <span className="coverage-signal__label" title={item.label}>
                {item.label}
              </span>
              <span className="coverage-signal__category">{item.category}</span>
            </span>
            <span className="coverage-signal__description" title={item.description}>
              {item.description}
            </span>
            {item.limitations.length > 0 && (
              <InfoHint label={`${item.label}: ${item.limitations.join(' ')}`}>
                {item.limitations.join(' ')}
              </InfoHint>
            )}
          </span>
          <span className="coverage-cell coverage-cell--category" role="cell">
            {item.category}
          </span>
          <span className="coverage-cell coverage-cell--volume" role="cell">
            {item.evidence.count > 0 ? (
              <span className="coverage-volume">
                <span className="magnitude coverage-volume__bar" aria-hidden="true">
                  <span
                    className="magnitude__fill"
                    style={{
                      width: `${Math.max(
                        4,
                        (item.evidence.count / maxVolume) * 100,
                      )}%`,
                    }}
                  />
                </span>
                <span className="coverage-volume__count tabular">
                  {formatNumber(item.evidence.count)}
                </span>
              </span>
            ) : (
              <span className="muted">—</span>
            )}
          </span>
          <span
            className="coverage-cell coverage-cell--seen"
            role="cell"
            title={
              item.evidence.lastSeen
                ? formatDateTime(item.evidence.lastSeen)
                : 'No evidence in this sample'
            }
          >
            {item.evidence.lastSeen ? formatRelative(item.evidence.lastSeen) : '—'}
          </span>
        </div>
      ))}
    </div>
  )
}
