import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Property/invariant suite for the example database initialization
 * (historical fix b566a3f: serialize example DB initialization during
 * builds). Concurrent/locked initialization must retry idempotently and
 * seed exactly once; the module singleton must be stable in dev.
 */

const roots: string[] = []

async function freshDb() {
  const dir = await mkdtemp(path.join(tmpdir(), 'stacknext-example-db-'))
  roots.push(dir)
  process.env.STACKNEXT_EXAMPLE_DATA_DIR = dir
  vi.resetModules()
  delete (globalThis as { __stacknextExampleDatabase?: unknown }).__stacknextExampleDatabase
  const mod = await import('../lib/db')
  return { dir, mod }
}

afterEach(async () => {
  delete (globalThis as { __stacknextExampleDatabase?: unknown }).__stacknextExampleDatabase
  delete process.env.STACKNEXT_EXAMPLE_DATA_DIR
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  )
})

function counts(client: { prepare: (sql: string) => { get: () => unknown } }) {
  const projects = client.prepare('SELECT COUNT(*) AS count FROM projects').get() as {
    count: number
  }
  const tasks = client.prepare('SELECT COUNT(*) AS count FROM tasks').get() as {
    count: number
  }
  return { projects: projects.count, tasks: tasks.count }
}

describe('example database initialization', () => {
  it('seeds exactly once and keeps the dev singleton stable', async () => {
    const { mod } = await freshDb()
    expect(counts(mod.db.$client)).toEqual({ projects: 3, tasks: 10 })

    const again = await import('../lib/db')
    expect(again.db).toBe(mod.db)
    expect(
      (globalThis as { __stacknextExampleDatabase?: unknown }).__stacknextExampleDatabase,
    ).toBe(mod.db)

    mod.resetDemoData()
    expect(counts(mod.db.$client)).toEqual({ projects: 3, tasks: 10 })
    mod.resetDemoData()
    expect(counts(mod.db.$client)).toEqual({ projects: 3, tasks: 10 })
  })

  it('retries initialization while another connection holds the database lock', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'stacknext-example-db-lock-'))
    roots.push(dir)
    process.env.STACKNEXT_EXAMPLE_DATA_DIR = dir
    // The lock holder must be a separate process: initializeDatabase
    // retries with a synchronous sleep, so an in-process timer could
    // never fire to release the lock.
    const { spawn } = await import('node:child_process')
    const holderScript = `
      const Database = require('better-sqlite3')
      const db = new Database(process.argv[1])
      db.exec('BEGIN EXCLUSIVE')
      process.stdout.write('locked')
      setTimeout(() => {
        db.exec('COMMIT')
        db.close()
      }, 400)
    `
    const holder = spawn(process.execPath, ['-e', holderScript, path.join(dir, 'stacknext-demo.db')], {
      cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    await new Promise<void>((resolve) => {
      holder.stdout.on('data', () => resolve())
    })
    vi.resetModules()
    delete (globalThis as { __stacknextExampleDatabase?: unknown }).__stacknextExampleDatabase
    const mod = await import('../lib/db')
    await new Promise((resolve) => holder.once('exit', resolve))
    expect(counts(mod.db.$client)).toEqual({ projects: 3, tasks: 10 })
    mod.resetDemoData()
    expect(counts(mod.db.$client)).toEqual({ projects: 3, tasks: 10 })
  }, 20_000)
})
