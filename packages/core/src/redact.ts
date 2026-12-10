const SENSITIVE_KEY_PATTERN =
  /(authorization|proxy[-_]?authorization|cookie|set[-_]?cookie|password|passwd|pwd|secret|api[-_]?key|access[-_]?token|refresh[-_]?token|private[-_]?key|client[-_]?secret|credential|connection[-_]?string|database[-_]?url|dsn|session[-_]?token|(^|[._-])tokens?($|[._-])|auth[-_]?token|x[-_]?auth[-_]?token)/i

const URL_LIKE_KEY_PATTERN =
  /(^|\.)(url|uri|target|href|span_name|route|page|segment|original[-_]?url|request[-_]?url|url\.(?:full|path))$/i
const URL_QUERY_KEY_PATTERN =
  /(^|\.)(url\.(?:query|fragment|search)|http\.(?:query|fragment))$/i
const HEADER_KEY_PATTERN =
  /(^|\.)(headers?|request[-_.]headers?|response[-_.]headers?)(\.|$)/i
const REDACTED = '[redacted]'
const MAX_DEPTH = 8
const MAX_ARRAY_ITEMS = 50
const MAX_STRING_LENGTH = 4_000

const RESOURCE_ALLOWLIST = new Set([
  'service.name',
  'service.version',
  'service.namespace',
  'telemetry.sdk.name',
  'telemetry.sdk.language',
  'telemetry.sdk.version',
  'next.runtime',
  'next.version',
  'deployment.environment',
])

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/(bearer\s+)[a-z0-9._~+/=-]+/gi, `$1${REDACTED}`],
  [/\beyJ[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\b/gi, REDACTED],
  [/\b(gh[pousr]_[a-z0-9]{16,})\b/gi, REDACTED],
  [/\bgithub_pat_[a-z0-9_]{20,}\b/gi, REDACTED],
  [/\b(xox[baprs]-[a-z0-9-]{10,})\b/gi, REDACTED],
  [/\b(AKIA[0-9A-Z]{16})\b/g, REDACTED],
  [/\bsk-[a-z0-9_-]{16,}\b/gi, REDACTED],
  [/\b(pk|rk)_(live|test)_[a-z0-9]{10,}\b/gi, REDACTED],
  [
    /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@?#]+@/gi,
    `$1${REDACTED}@`,
  ],
  [
    /\b(password|passwd|pwd|secret|token|api[_-]?key)\s*[=:]\s*("[^"]*"|'[^']*'|[^\s,;&]+)/gi,
    `$1=${REDACTED}`,
  ],
  // Bare "password <value>" pairs in error text: the credential word and the
  // following value are both removed, so neither the hint nor the secret stays.
  [
    /\b(password|passwd|pwd|secret|api[_-]?key)\s+(?:"[^"]*"|'[^']*'|[^\s,;&]+)/gi,
    `$1 ${REDACTED}`,
  ],
  [/\btoken\s+(?:"[^"]*"|'[^']*'|[^\s,;&]+)/gi, `token ${REDACTED}`],
  // "token=<v> <value>": a bare value right after a redacted credential pair
  // in the same short run is still part of the secret-bearing text.
  [
    /\b((?:password|passwd|pwd|secret|token|api[_-]?key)\s*[=:]\s*(?:"[^"]*"|'[^']*'|[^\s,;&]+))\s+([^\s,;&]+)/gi,
    `$1 ${REDACTED}`,
  ],
]

/**
 * Superset precheck for SECRET_PATTERNS: it matches whenever any real pattern
 * could match, so a miss proves the ten replacements below would all be
 * no-ops. Over-matching is safe (falls through to the exact loop); under-
 * matching would be a leak, so every pattern's trigger tokens appear here.
 */
const SECRET_PRECHECK =
  /(bearer\s|eyJ|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|sk-|(?:pk|rk)_(?:live|test)_|:\/\/|password|passwd|pwd|secret|token|api[_-]?key)/i

export function redactText(value: string, maxLength = MAX_STRING_LENGTH): string {
  let result = value
  if (SECRET_PRECHECK.test(result)) {
    for (const [pattern, replacement] of SECRET_PATTERNS) {
      result = result.replace(pattern, replacement)
    }
  }
  if (result.length > maxLength) {
    return `${result.slice(0, maxLength)}… [truncated]`
  }
  return result
}

/**
 * C0/C1 control characters (except tab and newline), bidi overrides/isolates,
 * zero-width characters and the byte-order mark. Stripping them stops captured
 * text from hiding instructions or changing the direction of displayed evidence.
 */
const UNTRUSTED_CONTROL_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g

/** Upper bound applied to a single captured text field at the MCP boundary. */
export const UNTRUSTED_TEXT_MAX_LENGTH = 64_000

/**
 * Boundary-only sanitizer for captured text that an agent reads as evidence.
 * It removes invisible control/formatting characters and caps length without
 * rewriting words, punctuation or the meaning of the evidence. Stored evidence
 * is untouched; callers apply this only when serializing a tool response.
 */
export function sanitizeUntrustedText(
  value: string,
  maxLength = UNTRUSTED_TEXT_MAX_LENGTH,
): string {
  if (typeof value !== 'string') return ''
  const stripped = value.replace(UNTRUSTED_CONTROL_PATTERN, '')
  return stripped.length > maxLength
    ? `${stripped.slice(0, maxLength)}… [truncated]`
    : stripped
}

/**
 * Removes credentials, query strings and fragments from a URL while preserving
 * enough information to identify the resource. Works with absolute and relative URLs.
 */
const SCHEME_PREFIX = /^[A-Za-z][A-Za-z0-9+.-]*:/

/** Index of the first `?` or `#`, or -1. Matches the legacy split fallback. */
function queryFragmentCut(value: string): number {
  const query = value.indexOf('?')
  const fragment = value.indexOf('#')
  if (query === -1) return fragment
  if (fragment === -1) return query
  return Math.min(query, fragment)
}

const SPECIAL_SCHEME_PORTS: Record<string, number> = {
  http: 80,
  ws: 80,
  https: 443,
  wss: 443,
  ftp: 21,
}
/** Characters whose presence makes WHATWG URL serialization non-trivial. */
const PATH_NEEDS_URL = /[^\x20-\x7E]|["'<>`{|}^\\%]/u
const AUTHORITY_HOST = /^[A-Za-z0-9.-]+$/

/**
 * Manual equivalent of `new URL(value)` + clear userinfo/search/hash +
 * toString() for canonical absolute URLs, or null when the URL parser must
 * decide (non-canonical hosts, dot segments, escapes, opaque schemes...).
 * Returning null always falls back to the real URL parser, so this fast path
 * can only ever reproduce parser output for inputs it fully classifies.
 */
function stripAbsoluteUrlFast(value: string): string | null {
  if (/[\t\n\r]/.test(value)) return null
  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(value)
  if (!schemeMatch) return null
  const scheme = schemeMatch[1]!.toLowerCase()
  const afterScheme = value.slice(schemeMatch[0].length)
  const authorityEnd = afterScheme.search(/[/?#]/)
  const authority = authorityEnd === -1 ? afterScheme : afterScheme.slice(0, authorityEnd)
  const pathAndRest = authorityEnd === -1 ? '' : afterScheme.slice(authorityEnd)
  if (pathAndRest === '' || !pathAndRest.startsWith('/')) return null
  const cut = queryFragmentCut(pathAndRest)
  const path = cut === -1 ? pathAndRest : pathAndRest.slice(0, cut)
  if (path === '' || PATH_NEEDS_URL.test(path)) return null
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) return null

  const hostPort = authority.slice(authority.lastIndexOf('@') + 1)
  if (hostPort === '' || hostPort.includes('[') || hostPort.includes('%')) return null
  let host = hostPort
  let portPart = ''
  const colon = hostPort.indexOf(':')
  if (colon !== -1) {
    host = hostPort.slice(0, colon)
    const portText = hostPort.slice(colon + 1)
    if (portText !== '') {
      if (!/^\d+$/.test(portText)) return null
      const port = Number(portText)
      if (port > 65535) return null
      if (SPECIAL_SCHEME_PORTS[scheme] !== port) portPart = `:${port}`
    }
  }
  if (!AUTHORITY_HOST.test(host)) return null
  const isSpecial = scheme in SPECIAL_SCHEME_PORTS || scheme === 'file'
  if (isSpecial) {
    host = host.toLowerCase()
  } else if (host !== host.toLowerCase()) {
    return null
  }
  return `${scheme}://${host}${portPart}${path}`
}

export function stripUrlQuery(value: string): string {
  if (typeof value !== 'string') return value
  if (!SCHEME_PREFIX.test(value)) {
    // new URL() without a base always throws for scheme-less references, so
    // the legacy catch-branch split is the exact result here.
    const cut = queryFragmentCut(value)
    return cut === -1 ? value : value.slice(0, cut)
  }
  const fast = stripAbsoluteUrlFast(value)
  if (fast !== null) return fast
  try {
    const url = new URL(value)
    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    const cut = queryFragmentCut(value)
    return cut === -1 ? value : value.slice(0, cut)
  }
}

interface KeyFlags {
  redacted: boolean
  urlLike: boolean
}

/**
 * Attribute keys repeat across almost every span, so classify each distinct
 * key once. The patterns are pure functions of the key; the bounded cache
 * only memoizes their result and is cleared wholesale when full.
 */
const MAX_KEY_FLAG_CACHE = 4_096
const keyFlagCache = new Map<string, KeyFlags>()

function keyFlags(key: string): KeyFlags {
  const cached = keyFlagCache.get(key)
  if (cached) return cached
  const flags: KeyFlags = {
    redacted:
      SENSITIVE_KEY_PATTERN.test(key) ||
      HEADER_KEY_PATTERN.test(key) ||
      URL_QUERY_KEY_PATTERN.test(key),
    urlLike: URL_LIKE_KEY_PATTERN.test(key),
  }
  if (keyFlagCache.size >= MAX_KEY_FLAG_CACHE) keyFlagCache.clear()
  keyFlagCache.set(key, flags)
  return flags
}

function sanitizeValue(key: string, value: unknown, depth: number): unknown {
  const flags = keyFlags(key)
  if (flags.redacted) {
    return REDACTED
  }
  if (value === null || value === undefined) return value
  if (typeof value === 'string') {
    const withoutQuery = flags.urlLike ? stripUrlQuery(value) : value
    return redactText(withoutQuery)
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value === 'boolean' || typeof value === 'bigint') {
    return typeof value === 'bigint' ? value.toString() : value
  }
  if (depth >= MAX_DEPTH) return '[max-depth]'
  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeValue(key, item, depth + 1))
  }
  if (typeof value === 'object') {
    const output = Object.create(null) as Record<string, unknown>
    let count = 0
    for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
      if (count >= MAX_ARRAY_ITEMS) break
      output[childKey] = sanitizeValue(childKey, childValue, depth + 1)
      count += 1
    }
    return output
  }
  return String(value)
}

/**
 * Central privacy boundary. Every attribute map that enters StackNext passes
 * through this function, in the application exporter and again in the collector.
 */
export function sanitizeAttributes(
  attributes: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!attributes) return {}
  const output = Object.create(null) as Record<string, unknown>
  let count = 0
  for (const [key, value] of Object.entries(attributes)) {
    if (count >= 100) {
      output['stacknext.truncated_attributes'] = true
      break
    }
    output[key] = sanitizeValue(key, value, 0)
    count += 1
  }
  return output
}

export function sanitizeResource(
  resource: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!resource) return {}
  const output = Object.create(null) as Record<string, unknown>
  for (const [key, value] of Object.entries(resource)) {
    if (!RESOURCE_ALLOWLIST.has(key)) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      output[key] = sanitizeValue(key, value, 0)
    }
  }
  return output
}

export function redactSql(sql: string): string {
  return redactText(sql, 20_000)
}

export function redactErrorText(value: string): string {
  return redactText(value, 64_000)
}

/**
 * Derives a bounded, project-relative `file:line` hint from an already-redacted
 * stack frame. This is a read-time derivation over captured text, not a new
 * captured field. It fails closed: absolute paths, user home directories and
 * any frame it cannot confidently relativize are dropped. No source body is
 * exposed.
 */
export function redactSourceHint(stack: string | undefined, projectRoot?: string): string | null {
  if (typeof stack !== 'string' || stack.length === 0) return null
  const frame = /(?:at\s+.*?\()?([^\s()]+\.(?:ts|tsx|js|jsx|mjs|cjs)):(\d{1,6})(?::\d{1,6})?\)?/u.exec(
    stack,
  )
  if (!frame) return null
  const rawPath = frame[1]
  const line = frame[2]
  if (!rawPath || !line) return null

  // Reject absolute paths, home directories and Windows drive/UNC paths.
  if (/^(?:\/|[A-Za-z]:[\\/]|\\\\|~)/u.test(rawPath)) {
    if (!projectRoot) return null
    const normalizedRoot = projectRoot.replace(/\\/gu, '/').replace(/\/+$/u, '')
    const normalizedPath = rawPath.replace(/\\/gu, '/')
    const marker = normalizedPath.indexOf(`${normalizedRoot}/`)
    if (marker < 0) return null
    return relativizeSourceHint(normalizedPath.slice(marker + normalizedRoot.length + 1), line)
  }
  return relativizeSourceHint(rawPath, line)
}

function relativizeSourceHint(relative: string, line: string): string | null {
  // Strip a leading ./ and reject traversal or suspicious segments.
  const cleaned = relative.replace(/^\.\//u, '')
  if (
    cleaned.length === 0 ||
    cleaned.length > 300 ||
    cleaned.includes('..') ||
    cleaned.includes('@') ||
    /[\\]/u.test(cleaned)
  ) {
    return null
  }
  // Only keep paths that look like project source, never machine identifiers.
  if (!/^(?:app|src|packages|apps|pages|components|lib|utils|server|middleware)[\\/]/iu.test(cleaned) && !cleaned.includes('/')) {
    return null
  }
  return `${cleaned}:${line}`
}
export function fingerprint(parts: Array<string | null | undefined>): string {
  const input = parts.filter((part): part is string => Boolean(part)).join('\u0000')
  let hash = 0x811c9dc5
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
