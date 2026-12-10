import type { DiagnosticAction } from '@stacknext/core'

/**
 * Maps a finding's bounded action pointer to a stable dashboard deep link.
 * Shared by the brief card, the diagnostics list and the detail page so every
 * surface opens the same evidence. Unknown or missing ids fall back to the
 * finding detail, which always exists.
 */
export function actionHref(action: DiagnosticAction | undefined, findingId: string): string {
  if (!action) return `/diagnostics/${findingId}`
  if (action.suggestedView === 'request' && action.traceId) {
    return `/traces/${action.traceId}`
  }
  if (action.suggestedView === 'query') {
    if (action.queryFingerprint) return `/database/${action.queryFingerprint}`
    if (action.traceId) return `/traces/${action.traceId}?tab=database`
  }
  if (action.suggestedView === 'error' && action.traceId) {
    return `/traces/${action.traceId}?tab=errors`
  }
  return `/diagnostics/${findingId}`
}

/** Short label for the action CTA, derived from the pointer's target type. */
export function actionLabel(action: DiagnosticAction | undefined): string {
  if (!action) return 'Open finding'
  switch (action.suggestedView) {
    case 'request':
      return 'Open request'
    case 'query':
      return 'Open query'
    case 'error':
      return 'Open error trace'
    default:
      return 'Open finding'
  }
}
