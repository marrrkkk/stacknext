/**
 * Shared relative-time formatting for CLI and dashboard surfaces.
 * Canonical semantics: missing/zero timestamps render as an em dash,
 * future timestamps clamp to "just now", and spans roll seconds → minutes
 * → hours → days. CLI and dashboard previously carried near-identical
 * copies that disagreed on null handling and day rollover.
 */
export function formatRelativeTime(
  timestamp: number | null | undefined,
  now: number = Date.now(),
): string {
  if (!timestamp) return '—'
  const delta = Math.max(0, now - timestamp)
  if (delta < 1_000) return 'just now'
  if (delta < 60_000) return `${Math.floor(delta / 1_000)}s ago`
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)}m ago`
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)}h ago`
  return `${Math.floor(delta / 86_400_000)}d ago`
}
