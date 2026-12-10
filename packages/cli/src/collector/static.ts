import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { contentTypeFor, dashboardCsp, securityHeaders, sendError } from './http.js'
import type { CollectorContext } from './context.js'

export async function serveIndex(ctx: CollectorContext, response: ServerResponse, cookies: boolean): Promise<void> {
  if (!ctx.options.dashboardDir) {
    const html =
      '<!doctype html><html><head><meta charset="utf-8"><title>StackNext</title></head><body style="font-family:system-ui;background:#0b0d10;color:#e6e8eb;padding:3rem"><h1>Dashboard build not found</h1><p>Run <code>pnpm build</code>, then restart <code>stacknext dev</code>.</p></body></html>'
    response.writeHead(503, {
      ...securityHeaders(),
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': dashboardCsp(),
    })
    response.end(html)
    return
  }
  const file = path.join(ctx.options.dashboardDir, 'index.html')
  const html = await readFile(file)
  if (cookies) {
    // Set-Cookie is attached by SessionStore.sessionForRequest before this runs.
    response.setHeader('set-cookie', response.getHeader('set-cookie') ?? [])
  }
  response.writeHead(200, {
    ...securityHeaders(),
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'content-security-policy': dashboardCsp(),
    'content-length': html.length,
  })
  response.end(html)
}

export async function serveStatic(
  ctx: CollectorContext,
  pathname: string,
  request: IncomingMessage,
  response: ServerResponse,
  setSession: boolean,
): Promise<boolean> {
  if (!ctx.options.dashboardDir) return false
  if (pathname === '/' || !path.extname(pathname)) {
    if (setSession) ctx.sessionStore.sessionForRequest(request, response)
    await serveIndex(ctx, response, true)
    return true
  }
  const decoded = decodeURIComponent(pathname)
  const relative = decoded.replace(/^\/+/, '')
  const resolved = path.resolve(ctx.options.dashboardDir, relative)
  const root = path.resolve(ctx.options.dashboardDir)
  if (!resolved.startsWith(`${root}${path.sep}`)) {
    sendError(response, 403, 'Forbidden')
    return true
  }
  try {
    const info = await stat(resolved)
    if (!info.isFile()) return false
    const headers: Record<string, string | number> = {
      ...securityHeaders(),
      'content-type': contentTypeFor(resolved),
      'content-length': info.size,
      'cache-control': relative.startsWith('assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-store',
    }
    response.writeHead(200, headers)
    if (request.method === 'HEAD') {
      response.end()
      return true
    }
    const stream = createReadStream(resolved)
    stream.on('error', () => {
      if (!response.headersSent) sendError(response, 500, 'Could not read asset')
      else response.destroy()
    })
    stream.pipe(response)
    return true
  } catch {
    return false
  }
}
