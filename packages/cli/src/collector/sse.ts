import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CollectorContext, SseClient } from './context.js'
import { securityHeaders, sendError } from './http.js'

const MAX_SSE_CLIENTS = 50
const SSE_HEARTBEAT_MS = 15_000

export function startSseHeartbeat(ctx: CollectorContext): ReturnType<typeof setInterval> {
  const interval = setInterval(() => {
    for (const client of ctx.sseClients) {
      try {
        client.res.write(': heartbeat\n\n')
      } catch {
        ctx.sseClients.delete(client)
      }
    }
  }, ctx.options.sseHeartbeatMs ?? SSE_HEARTBEAT_MS)
  interval.unref()
  return interval
}

export function handleSse(ctx: CollectorContext, request: IncomingMessage, response: ServerResponse): void {
  if (ctx.sseClients.size >= MAX_SSE_CLIENTS) {
    sendError(response, 429, 'Too many live dashboard connections')
    return
  }
  response.writeHead(200, {
    ...securityHeaders(),
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  })
  response.write(
    `event: ready\ndata: ${JSON.stringify({ type: 'ready', sequence: ctx.sequence, time: Date.now() })}\n\n`,
  )
  const client: SseClient = { res: response }
  ctx.sseClients.add(client)
  request.on('close', () => {
    ctx.sseClients.delete(client)
  })
}
