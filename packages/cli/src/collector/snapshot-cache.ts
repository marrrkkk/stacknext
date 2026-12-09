import type { SnapshotPayload, TelemetryStore } from '@stacknext/core'

const MAX_SNAPSHOT_CACHE_ENTRIES = 3
const MAX_SNAPSHOT_CACHE_BYTES = 32 * 1024 * 1024
/**
 * A cached view retains the parsed payload and a detached store. Strings may
 * be shared, so three times the serialized file size is a deliberately
 * conservative estimate of the retained memory used for eviction.
 */
export const SNAPSHOT_CACHE_HEAP_MULTIPLIER = 3

export interface SnapshotCacheEntry {
  ctimeMs: number
  mtimeMs: number
  /** Serialized file size, reported by snapshot APIs. */
  bytes: number
  /** Estimated retained bytes, used by the cache budget. */
  cacheBytes: number
  payload: SnapshotPayload
  store: TelemetryStore
}

/**
 * LRU-bounded cache of parsed snapshot views, validated by file
 * mtime/ctime and evicted by entry count and estimated retained bytes.
 * Extracted from the collector closure; behavior is unchanged.
 */
export class SnapshotCache {
  private readonly entries = new Map<string, SnapshotCacheEntry>()
  private readonly budgetBytes: number
  private bytesUsed = 0

  constructor(snapshotCacheBytes?: number) {
    this.budgetBytes = Math.max(0, snapshotCacheBytes ?? MAX_SNAPSHOT_CACHE_BYTES)
  }

  get(id: string, mtimeMs: number, ctimeMs: number): SnapshotCacheEntry | undefined {
    const cached = this.entries.get(id)
    if (!cached || cached.mtimeMs !== mtimeMs || cached.ctimeMs !== ctimeMs) {
      return undefined
    }
    // Refresh insertion order so the least recently used entry is evicted.
    this.entries.delete(id)
    this.entries.set(id, cached)
    return cached
  }

  put(id: string, entry: SnapshotCacheEntry): void {
    this.drop(id)
    if (entry.cacheBytes > this.budgetBytes) return
    this.entries.set(id, entry)
    this.bytesUsed += entry.cacheBytes
    this.trim()
  }

  drop(id: string): void {
    const existing = this.entries.get(id)
    if (!existing) return
    this.entries.delete(id)
    this.bytesUsed = Math.max(0, this.bytesUsed - existing.cacheBytes)
  }

  clear(): void {
    this.entries.clear()
    this.bytesUsed = 0
  }

  stats(): { entries: number; bytes: number } {
    return { entries: this.entries.size, bytes: this.bytesUsed }
  }

  private trim(): void {
    while (
      this.entries.size > 0 &&
      (this.entries.size > MAX_SNAPSHOT_CACHE_ENTRIES ||
        this.bytesUsed > this.budgetBytes)
    ) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.drop(oldest)
    }
  }
}
