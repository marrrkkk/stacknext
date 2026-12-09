import { describe, expect, it } from 'vitest'
import { isNPlusOneFixedEnv, nPlusOneProjectIds } from '../../apps/example/lib/n-plus-one.js'

describe('example N+1 before/after helper', () => {
  it('uses repeated ids in the before path', () => {
    const before = nPlusOneProjectIds(false)
    expect(before).toHaveLength(8)
    expect(new Set(before).size).toBe(3)
  })

  it('de-duplicates ids in the after path', () => {
    const after = nPlusOneProjectIds(true)
    expect(after).toEqual([1, 2, 3])
  })

  it('enables the after path only for the literal value 1', () => {
    expect(isNPlusOneFixedEnv('1')).toBe(true)
    expect(isNPlusOneFixedEnv('true')).toBe(false)
    expect(isNPlusOneFixedEnv(undefined)).toBe(false)
  })
})
