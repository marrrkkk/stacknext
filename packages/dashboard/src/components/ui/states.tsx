import {
  type ReactElement,
  type ReactNode,
} from 'react'
import { Icon, type IconName } from '../Icon'

import {
  cx,
} from './shared'

export function EmptyState({
  title,
  description,
  icon = 'inbox',
  action,
  compact = false,
}: {
  title: string
  description?: ReactNode
  icon?: IconName
  action?: ReactNode
  compact?: boolean
}): ReactElement {
  return (
    <div className={cx('empty', compact && 'empty--compact')}>
      <Icon name={icon} size={20} className="empty__icon" />
      <h3 className="empty__title">{title}</h3>
      {description && <div className="empty__description">{description}</div>}
      {action && <div className="empty__action">{action}</div>}
    </div>
  )
}
export function ErrorState({
  message,
  onRetry,
  compact = false,
}: {
  message: string
  onRetry?: () => void
  compact?: boolean
}): ReactElement {
  return (
    <div className={cx('error-state', compact && 'error-state--compact')} role="alert">
      <Icon name="errors" size={16} />
      <div className="error-state__text">
        <strong>Could not load data</strong>
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" className="button button--secondary button--small" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  )
}
export function Loading({
  rows = 5,
  label = 'Loading telemetry',
}: {
  rows?: number
  label?: string
}): ReactElement {
  return (
    <div className="loading" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="loading__row" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}
export interface ListTableSkeletonColumn {
  key: string
  label: string
  className?: string
  width?: string
  secondaryWidth?: string
}

/**
 * Table-shaped loading state. The first column can show two bars so identity
 * rows keep the same rhythm as their loaded rows; metric bars align with the
 * column's numeric alignment.
 */
export function ListTableSkeleton({
  label,
  columns,
  rows = 8,
  tableClassName,
}: {
  label: string
  columns: ListTableSkeletonColumn[]
  rows?: number
  tableClassName?: string
}): ReactElement {
  return (
    <div className="table-scroll" role="status" aria-label={label}>
      <table
        className={cx('table list-table list-table--skeleton', tableClassName)}
        aria-hidden="true"
      >
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.className} scope="col">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, rowIndex) => (
            <tr key={rowIndex}>
              {columns.map((column) => (
                <td key={column.key} className={column.className}>
                  {column.width &&
                    (column.secondaryWidth ? (
                      <span className="list-skeleton__stack">
                        <span
                          className="skeleton list-skeleton__bar"
                          style={{ width: column.width }}
                        />
                        <span
                          className="skeleton list-skeleton__bar list-skeleton__sub"
                          style={{ width: column.secondaryWidth }}
                        />
                      </span>
                    ) : (
                      <span
                        className={cx(
                          'skeleton list-skeleton__bar',
                          column.className?.includes('numeric') &&
                            'list-skeleton__bar--end',
                        )}
                        style={{ width: column.width }}
                      />
                    ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
