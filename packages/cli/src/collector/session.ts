import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseCookies } from './http.js'

const SESSION_COOKIE = 'stacknext_session'
const SESSION_TTL_MS = 24 * 60 * 60 * 1_000
const MAX_SESSIONS = 100

/**
 * Bounded dashboard session registry. Sessions are random bearer ids held
 * only in memory; expiry is checked lazily on use and the oldest session
 * is evicted past the cap. Extracted from the collector closure so the
 * lifecycle is testable without a running server.
 */
export class SessionStore {
  private readonly sessions = new Map<string, number>()

  sessionForRequest(request: IncomingMessage, response: ServerResponse): string {
    const cookies = parseCookies(request.headers.cookie)
    const existing = cookies[SESSION_COOKIE]
    const now = Date.now()
    if (existing && this.sessions.has(existing)) {
      const createdAt = this.sessions.get(existing) ?? 0
      if (now - createdAt <= SESSION_TTL_MS) return existing
      this.sessions.delete(existing)
    }
    const session = randomBytes(32).toString('base64url')
    this.sessions.set(session, now)
    if (this.sessions.size > MAX_SESSIONS) {
      const oldest = [...this.sessions.entries()].sort((a, b) => a[1] - b[1])[0]
      if (oldest) this.sessions.delete(oldest[0])
    }
    response.setHeader(
      'set-cookie',
      `${SESSION_COOKIE}=${session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400`,
    )
    return session
  }

  clear(): void {
    this.sessions.clear()
  }

  hasSession(request: IncomingMessage): boolean {
    const cookies = parseCookies(request.headers.cookie)
    const session = cookies[SESSION_COOKIE]
    if (!session) return false
    const createdAt = this.sessions.get(session)
    return createdAt !== undefined && Date.now() - createdAt <= SESSION_TTL_MS
  }
}
