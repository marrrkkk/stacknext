import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { acquireRuntimeLock, runtimeDir } from '../src/runtime.js'

const roots: string[] = []

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  )
})

async function project(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'stacknext-runtime-'))
  roots.push(root)
  return root
}

describe('runtime lock', () => {
  it('serializes startup and reclaims a stale lock', async () => {
    const projectDir = await project()
    const first = await acquireRuntimeLock(projectDir)
    await expect(acquireRuntimeLock(projectDir)).rejects.toThrow(
      /already starting or running/,
    )
    await first.release()

    const stale = path.join(runtimeDir(projectDir), 'dev.lock')
    await writeFile(
      stale,
      `${JSON.stringify({ pid: 999_999, startedAt: 1, token: 'stale' })}\n`,
    )
    const second = await acquireRuntimeLock(projectDir)
    await second.release()
  })

  it('waits for an empty lock before treating it as stale', async () => {
    const projectDir = await project()
    const dir = runtimeDir(projectDir)
    await mkdir(dir, { recursive: true, mode: 0o700 })
    await writeFile(path.join(dir, 'dev.lock'), '')

    const started = Date.now()
    const lock = await acquireRuntimeLock(projectDir)
    expect(Date.now() - started).toBeGreaterThanOrEqual(500)
    await lock.release()
  })

  it('does not release a lock that was replaced by another process', async () => {
    const projectDir = await project()
    const first = await acquireRuntimeLock(projectDir)
    await rm(first.file, { force: true })
    const second = await acquireRuntimeLock(projectDir)

    await first.release()
    expect(await readFile(second.file, 'utf8')).toContain('"token"')

    await second.release()
  })

  it('serializes concurrent startup attempts: exactly one winner (property)', async () => {
    // d6d7c6a invariant: simultaneous `stacknext dev` startups for one
    // project must serialize through the runtime lock — never two holders.
    for (let round = 0; round < 5; round += 1) {
      const projectDir = await project()
      const attempts = await Promise.allSettled(
        Array.from({ length: 6 }, () => acquireRuntimeLock(projectDir)),
      )
      const winners = attempts.filter((attempt) => attempt.status === 'fulfilled')
      const losers = attempts.filter((attempt) => attempt.status === 'rejected')
      expect(winners, `round=${round}`).toHaveLength(1)
      expect(losers).toHaveLength(attempts.length - 1)
      for (const loser of losers) {
        expect(String((loser as PromiseRejectedResult).reason)).toMatch(
          /already starting or running/,
        )
      }
      const winner = (winners[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof acquireRuntimeLock>>>).value
      // While the winner holds the lock, a fresh attempt still loses.
      await expect(acquireRuntimeLock(projectDir)).rejects.toThrow(
        /already starting or running/,
      )
      await winner.release()
      const next = await acquireRuntimeLock(projectDir)
      await next.release()
    }
  })
})
