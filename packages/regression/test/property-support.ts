/**
 * Tiny deterministic property-testing support: seeded PRNG + pickers.
 * No dependency: seeds are fixed per test so failures reproduce exactly
 * (seed printed in assertion messages via the test name/loop).
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export type Rng = () => number

export function int(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

export function pick<T>(rng: Rng, values: readonly T[]): T {
  return values[int(rng, 0, values.length - 1)]!
}

export function chance(rng: Rng, probability: number): boolean {
  return rng() < probability
}

const HEX = '0123456789abcdef'

export function hexId(rng: Rng, length: number): string {
  let out = ''
  for (let index = 0; index < length; index += 1) {
    out += HEX[int(rng, 0, 15)]
  }
  return out
}

export function stringFrom(rng: Rng, alphabet: string, maxLength: number): string {
  const length = int(rng, 0, maxLength)
  let out = ''
  for (let index = 0; index < length; index += 1) {
    out += alphabet[int(rng, 0, alphabet.length - 1)]
  }
  return out
}
