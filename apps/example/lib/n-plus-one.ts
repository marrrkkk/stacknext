/**
 * The project ids used by the N+1 demonstration route. The "before" path
 * repeats ids so one task query runs per item; the "after" path de-duplicates
 * them so the same route issues one query per distinct project. Both paths run
 * the identical query code, which is what makes a baseline/candidate
 * comparison meaningful: same trace shape, fewer repeated queries.
 */
export const N_PLUS_ONE_PROJECT_IDS = [1, 2, 3, 1, 2, 3, 1, 2] as const

export function nPlusOneProjectIds(fixed: boolean): number[] {
  return fixed
    ? [...new Set(N_PLUS_ONE_PROJECT_IDS)]
    : [...N_PLUS_ONE_PROJECT_IDS]
}

/** `1` enables the batched (after) path; anything else is the before path. */
export function isNPlusOneFixedEnv(value: string | undefined): boolean {
  return value === '1'
}
