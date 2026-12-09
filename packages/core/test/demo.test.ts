import { describe, expect, it } from 'vitest'
import {
  buildDemoEnvelope,
  DEMO_PROJECT_NAME,
  DEMO_TRACE_COUNT,
  ingestEnvelopeSchema,
} from '../src/index.js'

describe('buildDemoEnvelope', () => {
  const envelope = buildDemoEnvelope()

  it('produces a schema-valid bounded envelope', () => {
    expect(ingestEnvelopeSchema.safeParse(envelope).success).toBe(true)
    expect(envelope.spans.length).toBeLessThanOrEqual(500)
    expect(envelope.errors.length).toBeLessThanOrEqual(25)
    expect(envelope.databaseQueries.length).toBeLessThanOrEqual(100)
    expect(new Set(envelope.spans.map((span) => span.traceId)).size).toBe(DEMO_TRACE_COUNT)
  })

  it('is deterministic', () => {
    expect(buildDemoEnvelope()).toEqual(buildDemoEnvelope())
  })

  it('uses only synthetic, labelled data', () => {
    expect(envelope.instance.projectName).toBe(DEMO_PROJECT_NAME)
    const serialized = JSON.stringify(envelope)
    for (const secret of [
      'demo-url-secret',
      'super-secret-demo-token',
      'hunter2',
      'action-attribute-secret',
      'custom-attribute-secret',
      'custom-url-secret',
      'e2e-url-secret',
    ]) {
      expect(serialized).not.toContain(secret)
    }
  })

  it('keeps SQL shapes redacted (placeholders only)', () => {
    for (const query of envelope.databaseQueries) {
      expect(query.sql).not.toMatch(/=\s*'[^']+'/)
      expect(query.sql).toContain('?')
    }
  })
})
