export interface ErrorMarker {
  id: string
  timestamp: number
}

const SEEN_ERRORS_KEY = 'stacknext-errors-seen'
const seenErrorListeners = new Set<() => void>()
let seenErrorRaw: string | null | undefined
let seenErrorSnapshot: ErrorMarker | null = null

function parseSeenErrorMarker(raw: string | null): ErrorMarker | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<ErrorMarker> | null
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.timestamp === 'number' &&
      Number.isFinite(parsed.timestamp)
    ) {
      return { id: parsed.id, timestamp: parsed.timestamp }
    }
  } catch {
    // Ignore unreadable local state and start without a marker.
  }
  return null
}

export function getSeenErrorMarker(): ErrorMarker | null {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(SEEN_ERRORS_KEY)
  } catch {
    raw = null
  }
  if (raw !== seenErrorRaw) {
    seenErrorRaw = raw
    seenErrorSnapshot = parseSeenErrorMarker(raw)
  }
  return seenErrorSnapshot
}

export function subscribeSeenErrorMarker(listener: () => void): () => void {
  seenErrorListeners.add(listener)
  return () => seenErrorListeners.delete(listener)
}

export function persistSeenErrorMarker(marker: ErrorMarker): void {
  const serialized = JSON.stringify(marker)
  try {
    window.localStorage.setItem(SEEN_ERRORS_KEY, serialized)
    seenErrorRaw = serialized
  } catch {
    seenErrorRaw = null
  }
  seenErrorSnapshot = marker
  for (const listener of seenErrorListeners) listener()
}

export function isNewerErrorMarker(latest: ErrorMarker, seen: ErrorMarker): boolean {
  return (
    latest.timestamp > seen.timestamp ||
    (latest.timestamp === seen.timestamp && latest.id !== seen.id)
  )
}
