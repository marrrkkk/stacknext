import type { DiagnosticListResponse } from '@stacknext/core'
import type { ComparisonMetricRef } from '../../api'
import type { Tone } from '../../components/ui'

export const EXECUTION_PAGE = 50

export interface ShapeExtras {
  diagnostics: DiagnosticListResponse | null
  comparisons: ComparisonMetricRef[]
}

export const EMPTY_EXTRAS: ShapeExtras = { diagnostics: null, comparisons: [] }

export function routeKey(route: string | null): string {
  return route ?? '__uncorrelated__'
}

export function routeLabel(route: string | null): string {
  return route ?? 'Uncorrelated'
}

export function findingTone(severity: 'info' | 'warning' | 'error'): Tone {
  return severity === 'error' ? 'bad' : severity === 'warning' ? 'warn' : 'accent'
}
