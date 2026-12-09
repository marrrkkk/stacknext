import type { Command } from 'commander'
import { buildDemoEnvelope, DEMO_PROJECT_NAME } from '@stacknext/core'
import { loadConfig } from '@stacknext/core/config-file'
import { generateToken } from '../runtime.js'
import { resolveDashboardDir, startCollector } from '../collector/server.js'
import { printBanner, style } from '../output.js'
import { detectProject } from '../project.js'
import { CLI_VERSION } from '../version.js'

interface DemoOptions {
  port?: string
  quiet?: boolean
}

/**
 * Starts a dedicated, loopback-only collector seeded with a bounded synthetic
 * sample. Demo data is ingested into this ephemeral collector's in-memory store
 * only — it is never written to a live project's records or replayed into a
 * running `stacknext dev` collector.
 */
async function runDemo(options: DemoOptions, cwd = process.cwd()): Promise<number> {
  const project = await detectProject(cwd)
  const config = await loadConfig(project.dir)
  const dashboardDir = await resolveDashboardDir()
  if (!dashboardDir) {
    console.error(
      style.red('Dashboard assets are not built. Run `pnpm build` (or build @stacknext/dashboard) first.'),
    )
    return 1
  }
  const parsedPort = options.port === undefined ? 0 : Number(options.port)
  if (!Number.isInteger(parsedPort) || parsedPort < 0 || parsedPort > 65535) {
    throw new Error('--port must be between 0 and 65535 (0 picks a free port)')
  }

  const collector = await startCollector({
    port: parsedPort,
    autoPort: parsedPort === 0,
    token: generateToken(),
    projectName: DEMO_PROJECT_NAME,
    config,
    dashboardDir,
    projectDir: project.dir,
    version: CLI_VERSION,
  })

  collector.store.ingest(buildDemoEnvelope())

  if (!options.quiet) {
    printBanner(CLI_VERSION)
    console.log(style.bold('Demo sample ready'))
    console.log(style.dim('Synthetic, redacted example data — not your app telemetry.'))
    console.log(`Dashboard ${style.cyan(collector.health().dashboardUrl)}`)
    console.log(`Ingestion ${style.cyan(`${collector.url}/__stacknext/v1/ingest`)}`)
    console.log(style.dim('Press Ctrl+C to stop. Nothing is saved to .stacknext.'))
  }

  let closing = false
  const shutdown = async (): Promise<void> => {
    if (closing) return
    closing = true
    await collector.close()
  }
  process.once('SIGINT', () => {
    void shutdown()
  })
  process.once('SIGTERM', () => {
    void shutdown()
  })

  await new Promise<void>((resolve) => {
    const check = (): void => {
      if (closing) resolve()
      else setTimeout(check, 200)
    }
    check()
  })
  return 0
}

export function registerDemoCommand(program: Command, cwd: string): void {
  program
    .command('demo')
    .description('Serve a bounded synthetic sample so the dashboard is populated on first run')
    .option('--port <number>', 'collector port (0 picks a free port)')
    .option('--quiet', 'suppress startup output')
    .action(async (options: DemoOptions) => {
      const code = await runDemo(options, cwd)
      if (code !== 0) process.exitCode = code
    })
}
