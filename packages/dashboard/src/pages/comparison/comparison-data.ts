import type { ScenarioComparison } from '@stacknext/regression'

export type ScenarioSort = 'status' | 'title' | 'metrics' | 'file'

export const STATUS_ORDER: Record<ScenarioComparison['status'], number> = {
  regressed: 0,
  inconclusive: 1,
  improved: 2,
  unchanged: 3,
}
