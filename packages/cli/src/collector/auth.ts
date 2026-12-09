import type { IncomingMessage } from 'node:http'
import { tokensEqual } from './http.js'
import type { CollectorContext } from './context.js'

export function isReadAuthorized(ctx: CollectorContext, request: IncomingMessage): boolean {
  const authorization = request.headers.authorization
  if (authorization?.startsWith('Bearer ')) {
    return tokensEqual(authorization.slice('Bearer '.length), ctx.options.token)
  }
  return ctx.sessionStore.hasSession(request)
}

export function isIngestAuthorized(ctx: CollectorContext, request: IncomingMessage): boolean {
  const authorization = request.headers.authorization
  if (!authorization?.startsWith('Bearer ')) return false
  return tokensEqual(authorization.slice('Bearer '.length), ctx.options.token)
}
