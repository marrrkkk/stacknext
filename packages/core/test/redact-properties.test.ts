import { describe, expect, it } from 'vitest'
import {
  redactText,
  sanitizeAttributes,
  stripUrlQuery,
} from '../src/redact.js'
import { stripUrlQueryInText } from '../src/normalize.js'
import { chance, int, mulberry32, pick, stringFrom } from './property-support.js'

/**
 * Golden oracles: the pre-optimization implementations, copied as spec.
 * The implementations under test must be indistinguishable from these on
 * every generated input; any mismatch is a fast-path counterexample.
 */
function oracleStripUrlQuery(value: string): string {
  try {
    const url = new URL(value)
    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    const withoutFragment = value.split('#', 1)[0] ?? value
    return withoutFragment.split('?', 1)[0] ?? withoutFragment
  }
}

const ABSOLUTE_URL_IN_TEXT =
  /\b([a-z][a-z0-9+.-]*:\/\/[^\s?#"'`<>)}]*)(?:[?#][^\s"'`<>)}]*)?/gi
const PATH_IN_TEXT = /(^|[\s"'`(=:,\[])(\/[^\s?#"'`<>)}]*)(?:[?#][^\s"'`<>)}]*)?/g

function oracleStripUrlQueryInText(value: string): string {
  return value.replace(ABSOLUTE_URL_IN_TEXT, '$1').replace(PATH_IN_TEXT, '$1$2')
}

const URL_FRAGMENTS = [
  'http',
  'HTTPS',
  'https',
  'ftp',
  'ws',
  'custom-scheme',
  'a',
  '://',
  ':',
  '//',
  '/',
  '/path',
  '/a/b',
  '/a/../b',
  '/a/./b',
  '/%2e%2e/x',
  '/a%20b',
  '/a b',
  'example.com',
  'EXAMPLE.COM',
  'ExAmPle.Test',
  'localhost',
  '127.0.0.1',
  '[::1]',
  ':80',
  ':443',
  ':080',
  ':8080',
  ':0',
  ':65535',
  ':65536',
  ':abc',
  ':',
  '@',
  'user@',
  'user:pass@',
  'user:p@ss@',
  '?q=1',
  '?',
  '#frag',
  '#',
  '',
  '.',
  '..',
  '~user',
  'x_y-z',
  'foo:bar',
  'mailto:a@b.test',
  'http:foo',
  'service.name',
  'a[b]',
  'é',
  '\\back',
  '"quoted"',
] as const

function randomUrlLike(rng: () => number): string {
  const parts = int(rng, 1, 6)
  let out = ''
  for (let index = 0; index < parts; index += 1) out += pick(rng, URL_FRAGMENTS)
  return out
}

describe('redact fast-path equivalence (property)', () => {
  it('stripUrlQuery matches the URL-parser oracle on generated inputs', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = mulberry32(seed * 7919)
      for (let iteration = 0; iteration < 250; iteration += 1) {
        const value = randomUrlLike(rng)
        expect(stripUrlQuery(value), `seed=${seed} value=${JSON.stringify(value)}`).toBe(
          oracleStripUrlQuery(value),
        )
      }
    }
  })

  it('stripUrlQueryInText matches the two-regex oracle on generated text', () => {
    const alphabet = 'ab /:?#@.-\n"\'`=(),[]<>xy01'
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = mulberry32(seed * 104729)
      for (let iteration = 0; iteration < 300; iteration += 1) {
        const value = `${stringFrom(rng, alphabet, 40)}${randomUrlLike(rng)}${stringFrom(rng, alphabet, 20)}`
        expect(stripUrlQueryInText(value), `seed=${seed} value=${JSON.stringify(value)}`).toBe(
          oracleStripUrlQueryInText(value),
        )
      }
    }
  })

  it('redactText is idempotent', () => {
    const tokens = [
      'Bearer abc.def-123',
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart',
      'ghp_1234567890abcdefXYZ',
      'github_pat_1234567890abcdefghij',
      'xoxb-1234567890ab',
      'AKIAIOSFODNN7EXAMPLE',
      'sk-1234567890abcdefghij',
      'pk_live_1234567890ab',
      'rk_test_1234567890ab',
      'https://user:hunter2@example.test/path',
      'password = "hunter2"',
      "token: 'abc123'",
      'api_key=zzz999',
      'ordinary text',
      'GET /api/test 200',
      'secret-free words tokenize nicely',
    ]
    for (let seed = 1; seed <= 30; seed += 1) {
      const rng = mulberry32(seed * 31)
      for (let iteration = 0; iteration < 100; iteration += 1) {
        const parts = int(rng, 1, 4)
        const value = Array.from({ length: parts }, () => pick(rng, tokens)).join(' ')
        const once = redactText(value)
        expect(redactText(once), `seed=${seed} value=${JSON.stringify(value)}`).toBe(once)
      }
    }
  })

  it('redactText removes every planted secret shape', () => {
    const secrets: Array<[string, string]> = [
      ['Bearer topsecretvalue', 'topsecretvalue'],
      ['eyJabcdefgh.ijklmnop.qrstuvwx', 'eyJabcdefgh'],
      ['ghp_abcdefghijklmnop', 'ghp_abcdefghijklmnop'],
      ['github_pat_abcdefghijklmnopqrst', 'github_pat_abcdefghijklmnopqrst'],
      ['xoxb-abcdefghijklmnop', 'xoxb-abcdefghijklmnop'],
      ['AKIAIOSFODNN7EXAMPLE', 'AKIAIOSFODNN7EXAMPLE'],
      ['sk-abcdefghijklmnop', 'sk-abcdefghijklmnop'],
      ['pk_live_abcdefghij', 'pk_live_abcdefghij'],
      ['https://user:hunter2@example.test/x', 'hunter2'],
      ['password=hunter2', 'hunter2'],
    ]
    for (const [input, secret] of secrets) {
      expect(redactText(input)).not.toContain(secret)
    }
  })

  it('redactText truncates beyond the cap with the documented suffix', () => {
    for (const length of [0, 1, 3999, 4000, 4001, 5000]) {
      const value = 'a'.repeat(length)
      const result = redactText(value)
      if (length <= 4000) {
        expect(result).toBe(value)
      } else {
        expect(result).toBe(`${'a'.repeat(4000)}… [truncated]`)
      }
    }
  })
})

describe('sanitizeAttributes invariants (property)', () => {
  const SENSITIVE_KEYS = [
    'authorization',
    'cookie',
    'password',
    'api_key',
    'x-auth-token',
    'db.password',
    'session-token',
  ]
  const URL_QUERY_KEYS = ['url.query', 'http.fragment', 'url.search']

  it('always redacts sensitive/header/query keys regardless of value', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const rng = mulberry32(seed * 97)
      for (let iteration = 0; iteration < 50; iteration += 1) {
        const attributes: Record<string, unknown> = {}
        for (const key of [...SENSITIVE_KEYS, ...URL_QUERY_KEYS, 'headers', 'request.headers']) {
          attributes[key] = chance(rng, 0.5) ? 'leak-me' : { nested: 'leak-me' }
        }
        const sanitized = sanitizeAttributes(attributes)
        for (const key of Object.keys(attributes)) {
          expect(sanitized[key], `seed=${seed} key=${key}`).toBe('[redacted]')
        }
      }
    }
  })

  it('bounds attribute count, array length, depth and non-finite numbers', () => {
    const many: Record<string, unknown> = {}
    for (let index = 0; index < 150; index += 1) many[`key-${index}`] = index
    const sanitized = sanitizeAttributes(many)
    expect(sanitized['stacknext.truncated_attributes']).toBe(true)
    expect(Object.keys(sanitized).length).toBeLessThanOrEqual(101)

    const withArray = sanitizeAttributes({ items: Array.from({ length: 80 }, (_, i) => i) })
    expect(withArray['items']).toHaveLength(50)

    let deep: unknown = 'leaf'
    for (let index = 0; index < 20; index += 1) deep = { level: deep }
    const flattened = JSON.stringify(sanitizeAttributes({ root: deep }))
    expect(flattened).toContain('[max-depth]')

    const values = sanitizeAttributes({
      nan: Number.NaN,
      inf: Number.POSITIVE_INFINITY,
      negInf: Number.NEGATIVE_INFINITY,
      finite: 1.5,
    })
    expect(values).toEqual({ nan: null, inf: null, negInf: null, finite: 1.5 })
  })

  it('strips query and fragment from URL-like keys only', () => {
    const sanitized = sanitizeAttributes({
      'http.url': 'https://user:pass@example.test/p?q=secret#frag',
      route: '/api/test?token=secret',
      // `span_name` (underscore) is URL-like by the key pattern; the span
      // *name field* itself is stripped by normalizeSpan, not here.
      span_name: '/a?x=1',
      other: '/keep?this=exactly',
    })
    expect(sanitized['http.url']).toBe('https://example.test/p')
    expect(sanitized['route']).toBe('/api/test')
    expect(sanitized['span_name']).toBe('/a')
    expect(sanitized['other']).toBe('/keep?this=exactly')
  })
})
