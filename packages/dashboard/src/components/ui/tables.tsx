import {
  type ReactElement,
  type ReactNode,
} from 'react'
import { Icon } from '../Icon'
import { formatNumber } from '../../format'

import {
  cx,
} from './shared'

export function Pagination({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
}): React.ReactElement | null {
  if (total <= limit) return null
  const page = Math.floor(offset / limit) + 1
  const pages = Math.max(1, Math.ceil(total / limit))
  return (
    <div className="pagination">
      <span className="pagination__label">
        {offset + 1}–{Math.min(total, offset + limit)} of {total}
      </span>
      <div className="pagination__buttons">
        <button
          type="button"
          className="button button--ghost button--icon"
          onClick={() => onChange(Math.max(0, offset - limit))}
          disabled={offset === 0}
          aria-label="Previous page"
        >
          <Icon name="chevron-left" size={16} />
        </button>
        <span className="pagination__page">
          {page} / {pages}
        </span>
        <button
          type="button"
          className="button button--ghost button--icon"
          onClick={() => onChange(Math.min((pages - 1) * limit, offset + limit))}
          disabled={page >= pages}
          aria-label="Next page"
        >
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </div>
  )
}
interface DataTableColumn {
  key: string
  label?: ReactNode
  align?: 'left' | 'right'
  width?: string
  className?: string
}

/**
 * Shared list table. Column widths are declared once so the regression tabs
 * line up, and the first cell keeps one inset across every page.
 */
export function DataTable({
  label,
  columns,
  children,
  empty,
  className,
}: {
  label: string
  columns: DataTableColumn[]
  children: ReactNode
  empty?: ReactNode
  className?: string
}): ReactElement {
  return (
    <div className="table-scroll data-table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className={cx('table data-table', className)}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={column.width ? { width: column.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx(column.align === 'right' && 'numeric', column.className)}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {children}
          {empty && (
            <tr>
              <td className="table-empty muted" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
export function Toolbar({
  children,
  aside,
  label,
  className,
}: {
  children: ReactNode
  aside?: ReactNode
  label?: string
  className?: string
}): ReactElement {
  return (
    <div className={cx('list-toolbar toolbar', className)} role="toolbar" aria-label={label}>
      <div className="list-toolbar__controls">{children}</div>
      {aside && <div className="list-toolbar__aside">{aside}</div>}
    </div>
  )
}
export function TableFooter({
  total,
  limit,
  offset,
  onChange,
  note,
}: {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
  note?: ReactNode
}): ReactElement {
  const pages = Math.max(1, Math.ceil(total / limit))
  const page = total === 0 ? 1 : Math.min(pages, Math.floor(offset / limit) + 1)
  const start = total === 0 ? 0 : offset + 1
  const end = total === 0 ? 0 : Math.min(total, offset + limit)
  return (
    <div className="table-footer">
      <div className="table-footer__summary">
        {note && <span className="table-footer__note">{note}</span>}
        <span className="table-footer__count">
          Showing {formatNumber(start)}–{formatNumber(end)} of {formatNumber(total)}
        </span>
      </div>
      <div className="table-footer__nav">
        <span className="table-footer__page">
          {page} / {pages}
        </span>
        <button
          type="button"
          className="button button--ghost button--icon"
          onClick={() => onChange(Math.max(0, offset - limit))}
          disabled={offset === 0 || total === 0}
          aria-label="Previous page"
        >
          <Icon name="chevron-left" size={16} />
        </button>
        <button
          type="button"
          className="button button--ghost button--icon"
          onClick={() => onChange(Math.min((pages - 1) * limit, offset + limit))}
          disabled={page >= pages || total === 0}
          aria-label="Next page"
        >
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </div>
  )
}
