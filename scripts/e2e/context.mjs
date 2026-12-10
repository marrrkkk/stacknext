import { spawn, spawnSync } from 'node:child_process'
import { access, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const APP_DIR = path.join(ROOT, 'apps', 'example')
const CLI = path.join(ROOT, 'packages', 'cli', 'dist', 'bin.js')
const RELEASE_VERSION = JSON.parse(
  await readFile(path.join(ROOT, 'packages', 'cli', 'package.json'), 'utf8'),
).version
const RUNTIME_FILE = path.join(APP_DIR, '.stacknext', 'run.json')
const DASHBOARD_INDEX = path.join(ROOT, 'packages', 'dashboard', 'dist', 'index.html')
const APP_URL = 'http://127.0.0.1:4402'

export async function exists(file) {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}

export async function readRuntime() {
  try {
    return JSON.parse(await readFile(RUNTIME_FILE, 'utf8'))
  } catch {
    return null
  }
}

export function processAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export async function fetchJson(url, token, timeoutMs = 8_000) {
  const response = await fetch(url, {
    headers: {
      connection: 'close',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`${url} responded ${response.status}: ${text.slice(0, 400)}`)
  }
  return JSON.parse(text)
}

export async function fetchApp(pathname) {
  const response = await fetch(`${APP_URL}${pathname}`, {
    signal: AbortSignal.timeout(30_000),
    redirect: 'manual',
  })
  await response.arrayBuffer()
  return response.status
}

export function createE2eContext() {
  const ctx = {
    ROOT,
    APP_DIR,
    CLI,
    RELEASE_VERSION,
    RUNTIME_FILE,
    DASHBOARD_INDEX,
    APP_URL,
    passed: 0,
    devLog: '',
    devProcess: null,
    spawned: false,
    runtime: null,
    secrets: [
      'demo-url-secret',
      'super-secret-demo-token',
      'hunter2',
      'e2e-url-secret',
      'action-attribute-secret',
      'custom-attribute-secret',
      'custom-url-secret',
    ],
    ok(label) {
      ctx.passed += 1
      console.log(`  ok   ${label}`)
    },
    assert(condition, message) {
      if (!condition) throw new Error(message)
    },
    appendLog(chunk) {
      ctx.devLog += chunk
    },
  async waitFor(label, check, timeoutMs = 90_000, intervalMs = 400) {
    const deadline = Date.now() + timeoutMs
    let lastError = null
    while (Date.now() < deadline) {
      if (ctx.devProcess && ctx.devProcess.exitCode !== null) {
        throw new Error(
          `stacknext dev exited with code ${ctx.devProcess.exitCode} while waiting for ${label}\n${ctx.devLog}`,
        )
      }
      try {
        const value = await check()
        if (value) return value
      } catch (error) {
        lastError = error
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    }
    throw new Error(
      `Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`,
    )
  },
    async api(pathname) {
      try {
        return await fetchJson(`${ctx.runtime.collectorUrl}${pathname}`, ctx.runtime.token)
      } catch (error) {
        console.error(
          `API request failed: ${pathname}: ${
            error?.cause?.message ?? (error instanceof Error ? error.message : String(error))
          }`,
        )
        throw error
      }
    },
  runCli(args) {
    const result = spawnSync(process.execPath, [CLI, ...args], {
      cwd: APP_DIR,
      encoding: 'utf8',
      timeout: 300_000,
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    })
    if (result.error) throw result.error
    if (result.status !== 0) {
      throw new Error(
        `stacknext ${args.join(' ')} exited ${result.status}\n${result.stdout}\n${result.stderr}`,
      )
    }
    return result.stdout
  },
  
  runCliAllowFailure(args) {
    const result = spawnSync(process.execPath, [CLI, ...args], {
      cwd: APP_DIR,
      encoding: 'utf8',
      timeout: 300_000,
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    })
    if (result.error) throw result.error
    return result
  },
  
  killDevProcess(signal) {
    if (!ctx.devProcess || ctx.devProcess.exitCode !== null) return
    if (process.platform !== 'win32' && ctx.devProcess.pid) {
      try {
        process.kill(-ctx.devProcess.pid, signal)
        return
      } catch {
        // Fall through to killing the direct child.
      }
    }
    try {
      ctx.devProcess.kill(signal)
    } catch {
      // Already gone.
    }
  },
  
  async startDev() {
    const existing = await readRuntime()
    if (existing && processAlive(existing.pid)) {
      await fetchJson(`${existing.collectorUrl}/api/ping`, null)
      throw new Error('Stop the running example before e2e so the suite can start its isolated test database.')
    }
    if (existing) await rm(RUNTIME_FILE, { force: true })
  
    console.log('Starting StackNext and the example app...')
    ctx.devProcess = spawn(process.execPath, [CLI, 'dev', '--quiet'], {
      cwd: APP_DIR,
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: '1',
        STACKNEXT_EXAMPLE_DATA_DIR: path.join(APP_DIR, 'data', 'e2e'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    })
    ctx.spawned = true
    ctx.devProcess.stdout.on('data', (chunk) => ctx.appendLog(chunk.toString()))
    ctx.devProcess.stderr.on('data', (chunk) => ctx.appendLog(chunk.toString()))
  
    const runtime = await ctx.waitFor('the StackNext runtime file', async () => {
      const state = await readRuntime()
      return state && processAlive(state.pid) ? state : null
    })
    await fetchJson(`${runtime.collectorUrl}/api/ping`, null)
    await ctx.waitFor('the Next.js dev server', async () => {
      const status = await fetchApp('/')
      return status >= 200 && status < 500
    })
    return runtime
  },
  }
  ctx.fetchApp = fetchApp
  ctx.fetchJson = fetchJson
  ctx.exists = exists
  return ctx
}
