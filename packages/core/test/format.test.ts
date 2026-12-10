import { describe, expect, it } from 'vitest'
import { formatRelativeTime } from '../src/format.js'

describe('formatRelativeTime', () => {
  const NOW = 10_000_000_000

  it('renders missing timestamps as an em dash', () => {
    expect(formatRelativeTime(null, NOW)).toBe('—')
    expect(formatRelativeTime(undefined, NOW)).toBe('—')
    expect(formatRelativeTime(0, NOW)).toBe('—')
  })

  it('clamps future timestamps to just now', () => {
    expect(formatRelativeTime(NOW + 60_000, NOW)).toBe('just now')
    expect(formatRelativeTime(NOW, NOW)).toBe('just now')
  })

  it('rolls through seconds, minutes, hours and days at exact boundaries', () => {
    const cases: Array<[number, string]> = [
      [999, 'just now'],
      [1_000, '1s ago'],
      [59_999, '59s ago'],
      [60_000, '1m ago'],
      [3_599_999, '59m ago'],
      [3_600_000, '1h ago'],
      [86_399_999, '23h ago'],
      [86_400_000, '1d ago'],
      [172_800_000, '2d ago'],
    ]
    for (const [delta, expected] of cases) {
      expect(formatRelativeTime(NOW - delta, NOW), `delta=${delta}`).toBe(expected)
    }
  })
})
