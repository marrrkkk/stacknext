import type { Command } from 'commander'
import type { HealthResponse } from '@stacknext/core'
import { collectorFetch, collectorJson } from '../http.js'
import { printCheck, style } from '../output.js'
import { requireRunningState } from '../session.js'

interface PinOptions {
  json?: boolean
}

const TRACE_PATTERN = /^[0-9a-f]{32}$/i

async function changePin(
  traceId: string,
  pinning: boolean,
  cwd: string,
): Promise<{ traceId: string; pinned: boolean; changed: boolean; count: number }> {
  if (!TRACE_PATTERN.test(traceId)) throw new Error('--trace-id must be 32 hexadecimal characters')
  const state = await requireRunningState(cwd)
  const response = await collectorFetch(
    state.collectorUrl,
    `/api/pins/${traceId}`,
    state.token,
    { method: pinning ? 'POST' : 'DELETE' },
  )
  if (!response.ok) {
    throw new Error(`Collector rejected pin (${response.status})`)
  }
  return (await response.json()) as {
    traceId: string
    pinned: boolean
    changed: boolean
    count: number
  }
}

export function registerPinCommand(program: Command, cwd: string): void {
  const pins = program.command('pin').description('Pin or unpin a trace so it survives retention')

  pins
    .command('add')
    .description('Pin a trace id')
    .argument('<trace-id>', '32-character trace id')
    .option('--json', 'print machine-readable JSON')
    .action(async (traceId: string, options: PinOptions) => {
      const result = await changePin(traceId, true, cwd)
      if (options.json) console.log(JSON.stringify(result, null, 2))
      else printCheck('pass', `Pinned ${result.traceId}`, `${result.count} pinned trace(s)`)
    })

  pins
    .command('remove')
    .description('Unpin a trace id')
    .argument('<trace-id>', '32-character trace id')
    .option('--json', 'print machine-readable JSON')
    .action(async (traceId: string, options: PinOptions) => {
      const result = await changePin(traceId, false, cwd)
      if (options.json) console.log(JSON.stringify(result, null, 2))
      else printCheck('pass', `Unpinned ${result.traceId}`, `${result.count} pinned trace(s)`)
    })

  pins
    .command('list')
    .description('Show the pinned count for the running collector')
    .option('--json', 'print machine-readable JSON')
    .action(async (options: PinOptions) => {
      const state = await requireRunningState(cwd)
      const health = await collectorJson<HealthResponse>(
        state.collectorUrl,
        '/api/health',
        state.token,
      )
      const count = health.store.pinned
      if (options.json) console.log(JSON.stringify({ pinned: count, limit: health.store.limits.maxPinnedTraces }, null, 2))
      else console.log(`${style.bold('Pinned traces')} ${count}`)
    })
}
