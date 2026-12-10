import { describe, expect, it } from 'vitest'
import { disconnectQuietly } from '../src/runtime.js'

/**
 * Property suite for the IPC shutdown guard (historical fix c2968dd):
 * closing a launcher IPC channel during dev shutdown must never throw,
 * whether the launcher already closed it or not.
 */
describe('disconnectQuietly (property)', () => {
  it('never throws and only disconnects when connected', () => {
    const scenarios = [
      { connected: true, disconnect: () => undefined },
      {
        connected: true,
        disconnect: () => {
          throw new Error('channel already closed')
        },
      },
      { connected: false, disconnect: () => undefined },
      { connected: undefined, disconnect: undefined },
      { connected: true, disconnect: undefined },
    ]
    for (const proc of scenarios) {
      let calls = 0
      const counting = {
        connected: proc.connected,
        disconnect: proc.disconnect
          ? () => {
              calls += 1
              proc.disconnect!()
            }
          : undefined,
      }
      expect(() => disconnectQuietly(counting)).not.toThrow()
      expect(calls).toBe(proc.connected && proc.disconnect ? 1 : 0)
    }
    expect(() => disconnectQuietly({})).not.toThrow()
    expect(() =>
      disconnectQuietly({
        get connected(): boolean {
          throw new Error('gone')
        },
        disconnect: () => undefined,
      }),
    ).not.toThrow()
  })
})
