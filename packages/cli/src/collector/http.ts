import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import path from 'node:path'
import {
  DIAGNOSTIC_CATEGORIES,
  DIAGNOSTIC_RULE_IDS,
  DIAGNOSTIC_SEVERITIES,
  DIAGNOSTIC_STATUSES,
} from '@stacknext/core'
import type {
  ApiErrorResponse,
  DatabaseFilters,
  DiagnosticCategory,
  DiagnosticFilters,
  DiagnosticRuleId,
  DiagnosticSeverity,
  DiagnosticStatus,
  ErrorFilters,
  RequestFilters,
} from '@stacknext/core'
import { sanitizeAttribution } from './agent-activity.js'

interface ParsedCookies {
  [key: string]: string
}

export function securityHeaders(): Record<string, string> {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'cross-origin-resource-policy': 'same-origin',
  }
}

export function dashboardCsp(): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export function sendJson(
  response: ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  sendJsonBody(response, status, JSON.stringify(payload), extraHeaders)
}

/** Sends a pre-serialized JSON body (e.g. a per-revision cached export). */
export function sendJsonBody(
  response: ServerResponse,
  status: number,
  body: string,
  extraHeaders: Record<string, string> = {},
): void {
  if (response.headersSent) return
  response.writeHead(status, {
    ...securityHeaders(),
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders,
  })
  response.end(body)
}

export function sendError(
  response: ServerResponse,
  status: number,
  message: string,
  issues?: string[],
): void {
  const payload: ApiErrorResponse = issues ? { error: message, issues } : { error: message }
  sendJson(response, status, payload)
}

export function parseCookies(header: string | undefined): ParsedCookies {
  if (!header) return {}
  const cookies: ParsedCookies = {}
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    const key = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    if (key) cookies[key] = decodeURIComponent(value)
  }
  return cookies
}

function hashToken(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

export function tokensEqual(candidate: string, expected: string): boolean {
  const left = hashToken(candidate)
  const right = hashToken(expected)
  return timingSafeEqual(left, right)
}

export function hostAllowed(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false
  let hostname: string
  try {
    hostname = new URL(`http://${hostHeader}`).hostname
  } catch {
    return false
  }
  return (
    hostname === '127.0.0.1' ||
    hostname === 'localhost' ||
    hostname === '[::1]' ||
    hostname === '::1'
  )
}

export function originAllowed(origin: string, port: number): boolean {
  try {
    const url = new URL(origin)
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      (url.hostname === '127.0.0.1' ||
        url.hostname === 'localhost' ||
        url.hostname === '[::1]' ||
        url.hostname === '::1') &&
      (url.port === '' || url.port === String(port))
    )
  } catch {
    return false
  }
}

export function queryNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function queryBoolean(value: string | null): boolean | undefined {
  if (value === null) return undefined
  return value === '1' || value === 'true'
}

export function filtersFromSearch(searchParams: URLSearchParams): RequestFilters {
  const sort = searchParams.get('sort')
  return {
    ...(queryNumber(searchParams.get('limit')) !== undefined
      ? { limit: queryNumber(searchParams.get('limit')) }
      : {}),
    ...(queryNumber(searchParams.get('offset')) !== undefined
      ? { offset: queryNumber(searchParams.get('offset')) }
      : {}),
    ...(searchParams.get('q') ? { q: searchParams.get('q') ?? undefined } : {}),
    ...(searchParams.get('method') ? { method: searchParams.get('method') ?? undefined } : {}),
    ...(searchParams.get('status') ? { status: searchParams.get('status') ?? undefined } : {}),
    ...(queryBoolean(searchParams.get('slow')) !== undefined
      ? { slow: queryBoolean(searchParams.get('slow')) }
      : {}),
    ...(queryNumber(searchParams.get('minDuration')) !== undefined
      ? { minDuration: queryNumber(searchParams.get('minDuration')) }
      : {}),
    ...(queryBoolean(searchParams.get('httpOnly')) !== undefined
      ? { httpOnly: queryBoolean(searchParams.get('httpOnly')) }
      : {}),
    ...(sort === 'recent' || sort === 'oldest' || sort === 'slowest' ? { sort } : {}),
  }
}

export function databaseFiltersFromSearch(searchParams: URLSearchParams): DatabaseFilters {
  return {
    ...(queryNumber(searchParams.get('limit')) !== undefined
      ? { limit: queryNumber(searchParams.get('limit')) }
      : {}),
    ...(queryNumber(searchParams.get('offset')) !== undefined
      ? { offset: queryNumber(searchParams.get('offset')) }
      : {}),
    ...(searchParams.get('q') ? { q: searchParams.get('q') ?? undefined } : {}),
    ...(queryNumber(searchParams.get('minDuration')) !== undefined
      ? { minDuration: queryNumber(searchParams.get('minDuration')) }
      : {}),
    ...(searchParams.get('traceId') ? { traceId: searchParams.get('traceId') ?? undefined } : {}),
    ...(searchParams.get('databaseSystem')
      ? { databaseSystem: searchParams.get('databaseSystem') ?? undefined }
      : {}),
  }
}

export function errorFiltersFromSearch(searchParams: URLSearchParams): ErrorFilters {
  return {
    ...(queryNumber(searchParams.get('limit')) !== undefined
      ? { limit: queryNumber(searchParams.get('limit')) }
      : {}),
    ...(queryNumber(searchParams.get('offset')) !== undefined
      ? { offset: queryNumber(searchParams.get('offset')) }
      : {}),
    ...(searchParams.get('q') ? { q: searchParams.get('q') ?? undefined } : {}),
    ...(searchParams.get('route') ? { route: searchParams.get('route') ?? undefined } : {}),
    ...(searchParams.get('name') ? { name: searchParams.get('name') ?? undefined } : {}),
  }
}

function oneOf<T extends string>(
  value: string | null,
  allowed: readonly T[],
): T | undefined {
  if (!value) return undefined
  return allowed.includes(value as T) ? (value as T) : undefined
}

export function diagnosticFiltersFromSearch(searchParams: URLSearchParams): {
  filters: DiagnosticFilters
  error?: string
} {
  const categoryValue = searchParams.get('category')
  const severityValue = searchParams.get('severity')
  const statusValue = searchParams.get('status')
  const ruleValue = searchParams.get('ruleId')
  const category = oneOf<DiagnosticCategory>(categoryValue, DIAGNOSTIC_CATEGORIES)
  const severity = oneOf<DiagnosticSeverity>(severityValue, DIAGNOSTIC_SEVERITIES)
  const status = oneOf<DiagnosticStatus>(statusValue, DIAGNOSTIC_STATUSES)
  const ruleId = oneOf<DiagnosticRuleId>(ruleValue, DIAGNOSTIC_RULE_IDS)
  if (categoryValue && !category) return { filters: {}, error: 'Invalid diagnostic category' }
  if (severityValue && !severity) return { filters: {}, error: 'Invalid diagnostic severity' }
  if (statusValue && !status) return { filters: {}, error: 'Invalid diagnostic status' }
  if (ruleValue && !ruleId) return { filters: {}, error: 'Invalid diagnostic rule id' }
  return {
    filters: {
      ...(queryNumber(searchParams.get('limit')) !== undefined
        ? { limit: queryNumber(searchParams.get('limit')) }
        : {}),
      ...(queryNumber(searchParams.get('offset')) !== undefined
        ? { offset: queryNumber(searchParams.get('offset')) }
        : {}),
      ...(category ? { category } : {}),
      ...(severity ? { severity } : {}),
      ...(status ? { status } : {}),
      ...(ruleId ? { ruleId } : {}),
      ...(searchParams.get('route') ? { route: searchParams.get('route') ?? undefined } : {}),
      ...(searchParams.get('traceId')
        ? { traceId: searchParams.get('traceId') ?? undefined }
        : {}),
      ...(searchParams.get('q') ? { q: searchParams.get('q') ?? undefined } : {}),
      ...(queryNumber(searchParams.get('since')) !== undefined
        ? { since: queryNumber(searchParams.get('since')) }
        : {}),
      ...(queryNumber(searchParams.get('until')) !== undefined
        ? { until: queryNumber(searchParams.get('until')) }
        : {}),
    },
  }
}

export async function readBody(
  request: IncomingMessage,
  limit: number,
): Promise<{ ok: true; body: string } | { ok: false; tooLarge: boolean }> {
  const contentLength = Number(request.headers['content-length'] ?? '0')
  if (Number.isFinite(contentLength) && contentLength > limit) {
    request.resume()
    return { ok: false, tooLarge: true }
  }
  const chunks: Buffer[] = []
  let total = 0
  let tooLarge = false
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > limit) {
      tooLarge = true
      continue
    }
    chunks.push(buffer)
  }
  if (tooLarge) return { ok: false, tooLarge: true }
  return { ok: true, body: Buffer.concat(chunks).toString('utf8') }
}

export function contentTypeFor(file: string): string {
  switch (path.extname(file).toLowerCase()) {
    case '.html':
      return 'text/html; charset=utf-8'
    case '.js':
    case '.mjs':
      return 'text/javascript; charset=utf-8'
    case '.css':
      return 'text/css; charset=utf-8'
    case '.json':
      return 'application/json; charset=utf-8'
    case '.webmanifest':
      return 'application/manifest+json'
    case '.svg':
      return 'image/svg+xml'
    case '.png':
      return 'image/png'
    case '.ico':
      return 'image/x-icon'
    case '.webp':
      return 'image/webp'
    case '.woff2':
      return 'font/woff2'
    case '.txt':
      return 'text/plain; charset=utf-8'
    default:
      return 'application/octet-stream'
  }
}

export function listen(server: Server, port: number, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException): void => {
      server.off('listening', onListening)
      reject(error)
    }
    const onListening = (): void => {
      server.off('error', onError)
      const address = server.address()
      if (typeof address === 'object' && address !== null) resolve(address.port)
      else reject(new Error('Collector did not bind a TCP port'))
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, host)
  })
}

/** Reads one attribution header without trusting its contents. */
export function headerValue(value: string | string[] | undefined): string | null {
  if (value === undefined) return null
  return sanitizeAttribution(Array.isArray(value) ? (value[0] ?? null) : value, 128)
}
