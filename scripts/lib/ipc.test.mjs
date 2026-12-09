import { describe, expect, it } from 'vitest'
import { sendShutdown } from './ipc.mjs'

describe('IPC shutdown helper (property)', () => {
  it('sends only when connected, always with an error-consuming callback', () => {
    const cases = [
      { connected: true, throws: false },
      { connected: true, throws: true },
      { connected: false, throws: false },
      { connected: undefined, throws: false },
    ]
    for (const { connected, throws } of cases) {
      const sent = []
      const child = {
        connected,
        send(message, callback) {
          sent.push({ message, callback })
          if (throws) callback?.(new Error('channel closed'))
          return true
        },
      }
      let result
      expect(() => {
        result = sendShutdown(child)
      }).not.toThrow()
      if (connected) {
        expect(result).toBe(true)
        expect(sent).toHaveLength(1)
        expect(sent[0].message).toEqual({ type: 'shutdown' })
        expect(typeof sent[0].callback).toBe('function')
        // Invoking the callback with an error must be a safe no-op.
        expect(() => sent[0].callback(new Error('boom'))).not.toThrow()
      } else {
        expect(result).toBe(false)
        expect(sent).toHaveLength(0)
      }
    }
    expect(sendShutdown(null)).toBe(false)
    expect(sendShutdown(undefined)).toBe(false)
  })
})
