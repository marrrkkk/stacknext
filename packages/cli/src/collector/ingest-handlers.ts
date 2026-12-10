import type { IncomingMessage, ServerResponse } from 'node:http'
import type {
  StackNextExporterDiagnostics,
  StackNextIngestEnvelope,
  StackNextInstance,
  TraceDetail,
} from '@stacknext/core'
import { ingestEnvelopeSchema, diagnosticReference } from '@stacknext/core'
import { listDiagnosticFindings } from '@stacknext/diagnostics'
import type { CollectorContext } from './context.js'
import { MAX_BODY_BYTES } from './context.js'
import { readBody, sendError, sendJson } from './http.js'

export function traceWithDiagnostics(ctx: CollectorContext, detail: TraceDetail): TraceDetail {
  const references = listDiagnosticFindings(ctx.getDiagnosticReport(), {
    traceId: detail.traceId,
    limit: 200,
  }).items.map(diagnosticReference)
  return { ...detail, diagnostics: references }
}

export function recordConnection(
  ctx: CollectorContext,
  instance: StackNextInstance,
  diagnostics: StackNextExporterDiagnostics | undefined,
  now: number,
): void {
  const existing = ctx.connections.get(instance.instanceId)
  ctx.connections.set(instance.instanceId, {
    info: {
      instanceId: instance.instanceId,
      serviceName: instance.serviceName,
      ...(instance.projectName ?? ctx.options.projectName
        ? { projectName: instance.projectName ?? ctx.options.projectName }
        : {}),
      ...(instance.nextVersion ? { nextVersion: instance.nextVersion } : {}),
      ...(instance.runtimeVersion ? { runtimeVersion: instance.runtimeVersion } : {}),
      sdkVersion: instance.sdkVersion,
      ...(instance.provider ? { provider: instance.provider } : {}),
      lastSeen: now,
      ...(diagnostics ? { diagnostics } : existing?.info.diagnostics
        ? { diagnostics: existing.info.diagnostics }
        : {}),
    },
    lastSeen: now,
  })
  if (ctx.connections.size > 20) {
    const oldest = [...ctx.connections.entries()].sort((a, b) => a[1].lastSeen - b[1].lastSeen)[0]
    if (oldest) ctx.connections.delete(oldest[0])
  }
}

export function broadcast(ctx: CollectorContext, event: string, payload: unknown): void {
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
  for (const client of ctx.sseClients) {
    try {
      client.res.write(message)
    } catch {
      ctx.sseClients.delete(client)
    }
  }
}


export async function handleIngest(
  ctx: CollectorContext,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (!ctx.isIngestAuthorized(request)) {
    ctx.serverStats.rejectedRequests += 1
    sendError(response, 401, 'Unauthorized')
    return
  }
  const contentType = String(request.headers['content-type'] ?? '')
  if (!contentType.toLowerCase().includes('application/json')) {
    ctx.serverStats.rejectedRequests += 1
    sendError(response, 415, 'Content-Type must be application/json')
    return
  }
  const body = await readBody(request, MAX_BODY_BYTES)
  if (!body.ok) {
    ctx.serverStats.rejectedRequests += 1
    ctx.serverStats.droppedPayload += 1
    sendError(response, 413, `Payload exceeds ${MAX_BODY_BYTES} bytes`)
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(body.body)
  } catch {
    ctx.serverStats.rejectedRequests += 1
    ctx.serverStats.droppedMalformed += 1
    sendError(response, 400, 'Malformed JSON payload')
    return
  }
  const result = ingestEnvelopeSchema.safeParse(parsed)
  if (!result.success) {
    ctx.serverStats.rejectedRequests += 1
    ctx.serverStats.droppedMalformed += 1
    sendError(
      response,
      422,
      'Telemetry payload failed validation',
      result.error.issues.map((issue) => issue.path.join('.') || '(root)'),
    )
    return
  }
  const envelope = result.data as StackNextIngestEnvelope
  const now = Date.now()
  ctx.store.ingest(envelope, now)
  recordConnection(ctx, envelope.instance, envelope.diagnostics, now)
  const accepted = {
    spans: envelope.spans.length,
    errors: envelope.errors.length,
    databaseQueries: envelope.databaseQueries.length,
  }
  if (accepted.spans + accepted.errors + accepted.databaseQueries > 0) {
    ctx.sequence += 1
    broadcast(ctx, 'telemetry', {
      type: 'telemetry',
      sequence: ctx.sequence,
      accepted,
      time: now,
    })
  }
  if (envelope.errors.length > 0) ctx.enqueueAutoErrorSnapshot()
  sendJson(
    response,
    202,
    { ok: true, accepted, serverTime: now },
    { 'x-stacknext-sequence': String(ctx.sequence) },
  )
}

/** Bearer-token write for pinning a trace. Pin data is metadata only. */
export async function handlePinWrite(
  ctx: CollectorContext,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): Promise<void> {
  if (!ctx.isIngestAuthorized(request)) {
    ctx.serverStats.rejectedRequests += 1
    sendError(response, 401, 'Unauthorized')
    return
  }
  const match = /^\/api\/pins\/([0-9a-f]{32})\/?$/i.exec(url.pathname)
  if (!match?.[1]) {
    sendError(response, 400, 'Invalid trace id')
    return
  }
  const traceId = match[1]
  const pinning = request.method === 'POST'
  const changed = pinning ? ctx.store.pin(traceId) : ctx.store.unpin(traceId)
  sendJson(response, changed ? 200 : 404, {
    traceId,
    pinned: ctx.store.isPinned(traceId),
    changed,
    count: ctx.store.pinnedTraceIds.length,
  })
}
