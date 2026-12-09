import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { detectRunningNextDev } from '../src/next-dev.js'

/**
 * Property suite for the Next.js dev preflight (historical fix f6fafd1:
 * lockless/stale lock handling). The lock-file path is checked against an
 * oracle restated from the documented record contract; the legacy /proc
 * path is gated deterministically by version shape only.
 */

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const roots: string[] = []
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  )
})

async function project(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'stacknext-next-dev-prop-'))
  roots.push(root)
  return root
}

async function deadPid(): Promise<number> {
  const child = fork(process.execPath, ['-e', ''])
  await once(child, 'exit')
  return child.pid!
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

describe('detectRunningNextDev lock oracle (property)', () => {
  it('matches the record contract over randomized lock contents', async () => {
    const dead = await deadPid()
    for (let seed = 1; seed <= 24; seed += 1) {
      const rng = mulberry32(seed * 43)
      const projectDir = await project()
      const alive = rng() < 0.5
      const pidChoices = [process.pid, dead, 0, -1, 1.5, '4402', null, undefined]
      const pid = alive ? process.pid : pidChoices[Math.floor(rng() * pidChoices.length)]
      const record: Record<string, unknown> = {}
      if (pid !== undefined) record.pid = pid
      if (rng() < 0.7) record.port = [4402, 0, -1, 3.5, '4402', null][Math.floor(rng() * 6)]
      if (rng() < 0.6) {
        record.appUrl = ['', '  ', 'http://localhost:4402', 42][Math.floor(rng() * 4)]
      }
      if (rng() < 0.6) record.hostname = ['localhost', '', ' example.test ', 7][Math.floor(rng() * 4)]
      if (rng() < 0.6) record.startedAt = [1_700_000_000_000, 0, -5, 'now'][Math.floor(rng() * 4)]

      const useDevLock = rng() < 0.5
      const lockDir = useDevLock
        ? path.join(projectDir, '.next', 'dev')
        : path.join(projectDir, '.next')
      await mkdir(lockDir, { recursive: true })
      const lockPath = path.join(lockDir, 'lock')
      const malformed = rng() < 0.2
      await writeFile(lockPath, malformed ? 'not json{' : JSON.stringify(record))

      const parsedPid = positiveInteger(record.pid)
      const expectHit = !malformed && pid === process.pid && parsedPid !== undefined
      const result = await detectRunningNextDev(projectDir, null)
      if (!expectHit) {
        expect(result, `seed=${seed}`).toBeNull()
      } else {
        expect(result, `seed=${seed}`).toMatchObject({ pid: process.pid, lockPath })
        expect(result!.port).toBe(positiveInteger(record.port))
        expect(result!.appUrl).toBe(optionalString(record.appUrl))
        expect(result!.hostname).toBe(optionalString(record.hostname))
        expect(result!.startedAt).toBe(positiveInteger(record.startedAt))
      }
    }
  })

  it('ignores a stale primary lock and falls through to the dev lock', async () => {
    const projectDir = await project()
    await mkdir(path.join(projectDir, '.next', 'dev'), { recursive: true })
    await writeFile(
      path.join(projectDir, '.next', 'lock'),
      JSON.stringify({ pid: await deadPid(), port: 1111 }),
    )
    await writeFile(
      path.join(projectDir, '.next', 'dev', 'lock'),
      JSON.stringify({ pid: process.pid, port: 4402 }),
    )
    await expect(detectRunningNextDev(projectDir, null)).resolves.toMatchObject({
      pid: process.pid,
      port: 4402,
    })
  })

  it('legacy detection is gated to exact 15/16 x.y.z versions', async () => {
    const projectDir = await project()
    for (const version of ['', '17.0.0', '16.0', 'v16.4.3', 'abc', '16.4.3.1']) {
      await expect(detectRunningNextDev(projectDir, version), version).resolves.toBeNull()
    }
    await expect(detectRunningNextDev(projectDir, null)).resolves.toBeNull()
    await expect(detectRunningNextDev(projectDir, undefined)).resolves.toBeNull()
  })
})
