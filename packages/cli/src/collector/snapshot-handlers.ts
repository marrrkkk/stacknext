import { stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type {
  ErrorDetailResponse,
  ErrorListResponse,
  PageResult,
  DatabaseQueryListItem,
  SnapshotDetailResponse,
  SnapshotPayload,
  SnapshotSummary,
} from '@stacknext/core'
import {
  SnapshotStorageError,
  createSnapshotPayload,
  createSnapshotView,
  importSnapshot,
  isSnapshotId,
  loadSnapshotPayload,
  removeSnapshot,
  rotateAutomaticSnapshots,
  saveSnapshot,
  snapshotExport,
  snapshotPath,
  snapshotSummary,
} from '@stacknext/core/snapshots'
import type { CollectorContext } from './context.js'
import {
  SNAPSHOT_CACHE_HEAP_MULTIPLIER,
  type SnapshotCacheEntry,
} from './snapshot-cache.js'
import {
  databaseFiltersFromSearch,
  errorFiltersFromSearch,
  filtersFromSearch,
  readBody,
  sendError,
  sendJson,
} from './http.js'

const AUTO_ERROR_COOLDOWN_MS = 60_000
const MAX_SNAPSHOT_BODY_BYTES = 64 * 1024

function snapshotHasData(payload: SnapshotPayload): boolean {
  return (
    payload.spans.length > 0 ||
    payload.errors.length > 0 ||
    payload.databaseQueries.length > 0
  )
}

export async function saveCurrentSnapshot(
ctx: CollectorContext,
source: SnapshotPayload['source'],
saveOptions: { label?: string; allowEmpty?: boolean } = {},
): Promise<SnapshotSummary | null> {
  if (!ctx.projectDir) {
    throw new SnapshotStorageError(
      'invalid',
      'Snapshot storage needs a project directory. Start StackNext with "stacknext dev" from the app directory.',
    )
  }
  const payload = createSnapshotPayload({
    store: ctx.store,
    source,
    projectName: ctx.options.projectName,
    collectorVersion: ctx.version,
    config: ctx.options.config,
    slowRequestMs: ctx.options.config.slowRequestMs,
    ...(saveOptions.label ? { label: saveOptions.label } : {}),
  })
  if (!saveOptions.allowEmpty && !snapshotHasData(payload)) return null
  const saved = await saveSnapshot(ctx.projectDir, payload, { maxBytes: ctx.snapshotMaxBytes })
  if (source === 'exit' || source === 'error') {
    await rotateAutomaticSnapshots(ctx.projectDir, ctx.options.config.snapshots.autoKeep).catch(
      (error) => {
        ctx.log(
          `could not rotate automatic snapshots: ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      },
    )
  }
  return saved
}

export function enqueueAutoErrorSnapshot(ctx: CollectorContext): void {
  if (!ctx.options.config.snapshots.autoOnError) return
  const now = Date.now()
  if (now - ctx.autoSave.lastAutoErrorSnapshotAt < AUTO_ERROR_COOLDOWN_MS) return
  ctx.autoSave.lastAutoErrorSnapshotAt = now
  ctx.autoSave.queue = ctx.autoSave.queue
    .then(async () => {
      const saved = await saveCurrentSnapshot(ctx, 'error')
      if (saved) ctx.log(`automatic error snapshot saved (${saved.id})`)
    })
    .catch((error) => {
      ctx.log(
        `automatic error snapshot failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    })
}

export async function snapshotView(ctx: CollectorContext, id: string): Promise<SnapshotCacheEntry> {
  if (!ctx.projectDir) {
    throw new SnapshotStorageError('not-found', 'Snapshot storage is not available.')
  }
  if (!isSnapshotId(id)) {
    throw new SnapshotStorageError('invalid', `Invalid snapshot id "${id}".`)
  }
  const file = snapshotPath(ctx.projectDir, id)
  let info
  try {
    info = await stat(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new SnapshotStorageError('not-found', 'Snapshot not found.')
    }
    throw error
  }
  const cached = ctx.snapshotCache.get(id, info.mtimeMs, info.ctimeMs)
  if (cached) return cached
  const payload = await loadSnapshotPayload(ctx.projectDir, id, { maxBytes: ctx.snapshotMaxBytes })
  const entry: SnapshotCacheEntry = {
    ctimeMs: info.ctimeMs,
    mtimeMs: info.mtimeMs,
    bytes: info.size,
    cacheBytes: info.size * SNAPSHOT_CACHE_HEAP_MULTIPLIER,
    payload,
    store: createSnapshotView(payload),
  }
  ctx.snapshotCache.put(id, entry)
  return entry
}

export function sendSnapshotError(ctx: CollectorContext, response: ServerResponse, error: unknown): void {
  if (error instanceof SnapshotStorageError) {
    if (error.code === 'not-found') {
      sendError(response, 404, error.message)
    } else if (error.code === 'too-large') {
      sendError(response, 413, error.message)
    } else if (error.code === 'exists') {
      sendError(response, 409, error.message)
    } else {
      sendError(response, 422, error.message)
    }
    return
  }
  ctx.log(
    `snapshot operation failed: ${error instanceof Error ? error.message : String(error)}`,
  )
  sendError(response, 500, 'Snapshot operation failed')
}

export async function handleSnapshotWrite(
ctx: CollectorContext,
request: IncomingMessage,
response: ServerResponse,
url: URL,
): Promise<void> {
  if (!ctx.isReadAuthorized(request)) {
    ctx.serverStats.rejectedRequests += 1
    sendError(response, 401, 'Unauthorized')
    return
  }
  if (request.method === 'POST' && url.pathname === '/api/snapshots/import') {
    if (!ctx.projectDir) {
      sendSnapshotError(ctx,
        response,
        new SnapshotStorageError(
          'invalid',
          'Snapshot storage needs a project directory. Start StackNext with "stacknext dev" from the app directory.',
        ),
      )
      return
    }
    const contentType = String(request.headers['content-type'] ?? '')
    if (!contentType.toLowerCase().includes('application/json')) {
      sendError(response, 415, 'Content-Type must be application/json')
      return
    }
    const body = await readBody(request, ctx.snapshotMaxBytes)
    if (!body.ok) {
      sendError(response, 413, `Snapshot import exceeds ${ctx.snapshotMaxBytes} bytes.`)
      return
    }
    try {
      const snapshot = await importSnapshot(ctx.projectDir, body.body, {
        maxBytes: ctx.snapshotMaxBytes,
      })
      sendJson(response, 201, { snapshot })
    } catch (error) {
      sendSnapshotError(ctx, response, error)
    }
    return
  }
  if (request.method === 'DELETE') {
    const id = decodeURIComponent(url.pathname.replace(/\/$/, '').slice('/api/snapshots/'.length))
    if (!isSnapshotId(id)) {
      sendError(response, 400, 'Invalid snapshot id')
      return
    }
    if (!ctx.projectDir) {
      sendError(response, 404, 'Snapshot not found')
      return
    }
    try {
      const removed = await removeSnapshot(ctx.projectDir, id)
      ctx.snapshotCache.drop(id)
      if (!removed) {
        sendError(response, 404, 'Snapshot not found')
        return
      }
      sendJson(response, 200, { deleted: true, id })
    } catch (error) {
      sendSnapshotError(ctx, response, error)
    }
    return
  }

  const contentType = String(request.headers['content-type'] ?? '')
  if (!contentType.toLowerCase().includes('application/json')) {
    sendError(response, 415, 'Content-Type must be application/json')
    return
  }
  const body = await readBody(request, MAX_SNAPSHOT_BODY_BYTES)
  if (!body.ok) {
    sendError(response, 413, `Snapshot request exceeds ${MAX_SNAPSHOT_BODY_BYTES} bytes`)
    return
  }
  let label: string | undefined
  if (body.body.trim() !== '') {
    let parsed: unknown
    try {
      parsed = JSON.parse(body.body)
    } catch {
      sendError(response, 400, 'Malformed JSON payload')
      return
    }
    if (parsed && typeof parsed === 'object' && 'label' in parsed) {
      const value = (parsed as { label?: unknown }).label
      if (value !== undefined && value !== null) {
        if (typeof value !== 'string' || value.trim().length === 0 || value.length > 200) {
          sendError(response, 422, 'Snapshot label must be 1-200 characters')
          return
        }
        label = value.trim()
      }
    }
  }
  try {
    const saved = await saveCurrentSnapshot(ctx, 'manual', {
      ...(label ? { label } : {}),
    })
    if (!saved) {
      sendError(response, 409, 'No telemetry in the current sample to save')
      return
    }
    sendJson(response, 201, { snapshot: saved })
  } catch (error) {
    sendSnapshotError(ctx, response, error)
  }
}

export async function handleSnapshotApi(
ctx: CollectorContext,
_request: IncomingMessage,
response: ServerResponse,
url: URL,
id: string,
suffix: string,
): Promise<void> {
  try {
    if (suffix === '' || suffix === '/') {
      const entry = await snapshotView(ctx, id)
      const detail: SnapshotDetailResponse = {
        snapshot: snapshotSummary(entry.payload, entry.bytes),
        config: entry.payload.config,
        limitations: entry.payload.limitations,
        traces: entry.store.listTraces(
          { limit: 20 },
          entry.payload.config.slowRequestMs,
        ).items,
        errors: entry.store.listErrors({ limit: 20 }).items,
        databaseQueries: entry.store.listDatabaseQueries({ limit: 20 }).items,
      }
      sendJson(response, 200, detail)
      return
    }
    if (suffix === '/export') {
      const entry = await snapshotView(ctx, id)
      sendJson(response, 200, snapshotExport(entry.payload), {
        'content-disposition': `attachment; filename="stacknext-${entry.payload.projectName.replace(/[^a-z0-9_-]+/gi, '-')}-${id}.json"`,
      })
      return
    }
    if (suffix === '/traces') {
      const entry = await snapshotView(ctx, id)
      sendJson(
        response,
        200,
        entry.store.listTraces(
          filtersFromSearch(url.searchParams),
          entry.payload.config.slowRequestMs,
        ),
      )
      return
    }
    if (suffix.startsWith('/traces/')) {
      const traceId = decodeURIComponent(suffix.slice('/traces/'.length))
      if (!/^[0-9a-f]{32}$/i.test(traceId)) {
        sendError(response, 400, 'Invalid trace id')
        return
      }
      const entry = await snapshotView(ctx, id)
      const detail = entry.store.getTrace(traceId, entry.payload.config.slowRequestMs)
      if (!detail) {
        sendError(response, 404, 'Trace not found in snapshot')
        return
      }
      sendJson(response, 200, detail)
      return
    }
    if (suffix === '/errors') {
      const entry = await snapshotView(ctx, id)
      const result = entry.store.listErrors(errorFiltersFromSearch(url.searchParams))
      const payload: ErrorListResponse = {
        items: result.items,
        total: result.total,
        limit: result.limit,
        offset: result.offset,
        groups: result.groups,
      }
      sendJson(response, 200, payload)
      return
    }
    if (suffix.startsWith('/errors/')) {
      const errorId = decodeURIComponent(suffix.slice('/errors/'.length))
      if (!errorId || errorId.length > 128) {
        sendError(response, 400, 'Invalid error id')
        return
      }
      const entry = await snapshotView(ctx, id)
      const detail = entry.store.getError(errorId, ctx.options.config.slowRequestMs)
      if (!detail) {
        sendError(response, 404, 'Error not found in snapshot')
        return
      }
      const payload: ErrorDetailResponse = detail
      sendJson(response, 200, payload)
      return
    }
    if (suffix === '/database') {
      const entry = await snapshotView(ctx, id)
      const result: PageResult<DatabaseQueryListItem> =
        entry.store.listDatabaseQueries(databaseFiltersFromSearch(url.searchParams))
      sendJson(response, 200, result)
      return
    }
    sendError(response, 404, 'Not found')
  } catch (error) {
    sendSnapshotError(ctx, response, error)
  }
}

