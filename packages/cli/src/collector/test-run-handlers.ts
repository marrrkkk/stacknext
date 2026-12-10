import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  completeRunRequestSchema,
  createRunRequestSchema,
  submitSampleRequestSchema,
} from '@stacknext/regression'
import type { CollectorContext } from './context.js'
import { MAX_BODY_BYTES } from './context.js'
import { readBody, sendError, sendJson } from './http.js'

export async function handleTestRunWrite(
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

  if (url.pathname === '/api/test-runs') {
    const result = createRunRequestSchema.safeParse(parsed)
    if (!result.success) {
      sendError(
        response,
        422,
        'Test run payload failed validation',
        result.error.issues.map((issue) => issue.path.join('.') || '(root)'),
      )
      return
    }
    const run = ctx.testRuns.create(result.data)
    sendJson(response, 201, { run })
    return
  }

  const sampleMatch = /^\/api\/test-runs\/(run-[0-9a-f]{16})\/samples$/.exec(
    url.pathname,
  )
  if (sampleMatch?.[1]) {
    const result = submitSampleRequestSchema.safeParse(parsed)
    if (!result.success) {
      sendError(
        response,
        422,
        'Captured sample payload failed validation',
        result.error.issues.map((issue) => issue.path.join('.') || '(root)'),
      )
      return
    }
    const submitted = ctx.testRuns.submit(sampleMatch[1], result.data)
    if (!submitted.ok) {
      if (submitted.code === 'not-found') {
        sendError(response, 404, 'Test run not found')
      } else if (submitted.code === 'duplicate-sample') {
        sendError(response, 409, 'Sample id already exists for this scenario')
      } else {
        sendError(response, 409, 'Test run is no longer accepting samples')
      }
      return
    }
    sendJson(response, 200, {
      sample: submitted.sample,
      run: submitted.run,
    })
    return
  }

  const completeMatch = /^\/api\/test-runs\/(run-[0-9a-f]{16})\/complete$/.exec(
    url.pathname,
  )
  if (completeMatch?.[1]) {
    const result = completeRunRequestSchema.safeParse(parsed)
    if (!result.success) {
      sendError(
        response,
        422,
        'Test run completion payload failed validation',
        result.error.issues.map((issue) => issue.path.join('.') || '(root)'),
      )
      return
    }
    const run = ctx.testRuns.complete(completeMatch[1], result.data)
    if (!run) {
      sendError(response, 404, 'Test run not found')
      return
    }
    sendJson(response, 200, { run })
    return
  }

  sendError(response, 404, 'Not found')
}
