import { describe, expect, it } from 'vitest'
import { quickstartPlan, type ProjectInfo } from '../src/project.js'

function project(overrides: Partial<ProjectInfo> = {}): ProjectInfo {
  return {
    dir: '/app',
    name: 'app',
    packageJson: {},
    packageManager: 'pnpm',
    scripts: {},
    nextVersion: '16.4.3',
    nextMajor: 16,
    appDir: 'app',
    srcDir: false,
    instrumentationPath: null,
    instrumentationExists: false,
    typescript: true,
    configExists: false,
    hasDrizzle: false,
    hasPrisma: false,
    dependencies: {},
    devDependencies: {},
    ...overrides,
  }
}

describe('quickstartPlan', () => {
  it('produces a single install-and-run command on a fresh project', () => {
    const plan = quickstartPlan(project())
    expect(plan.command).toContain('pnpm add @stacknext/next')
    expect(plan.command).toContain('pnpm add -D @stacknext/cli')
    expect(plan.command).toContain('stacknext init && stacknext dev')
    expect(plan.ready).toBe(false)
    expect(plan.pending.some((step) => step.includes('Install packages'))).toBe(true)
  })

  it('collapses to one command when packages and config are present', () => {
    const plan = quickstartPlan(
      project({
        configExists: true,
        dependencies: { '@stacknext/next': '0.17.0' },
        devDependencies: { '@stacknext/cli': '0.17.0' },
      }),
    )
    expect(plan.command).toBe('stacknext dev')
    expect(plan.ready).toBe(true)
    expect(plan.pending).toEqual([])
  })

  it('reports adapter setup steps for detected ORMs', () => {
    const plan = quickstartPlan(
      project({
        configExists: true,
        hasDrizzle: true,
        dependencies: { '@stacknext/next': '0.17.0', 'drizzle-orm': '0.30.0' },
        devDependencies: { '@stacknext/cli': '0.17.0' },
      }),
    )
    expect(plan.ready).toBe(false)
    expect(plan.pending.some((step) => step.includes('Drizzle'))).toBe(true)
  })
})
