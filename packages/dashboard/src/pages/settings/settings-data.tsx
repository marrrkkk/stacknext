import type { HealthResponse } from '@stacknext/core'
import type { RunSummary } from '@stacknext/regression'
import type { ConfigResponse } from '../../api'
import type { RailNavGroup } from '../../components/settings'
import type { Theme } from '../../hooks'

export interface SettingsData {
  config: ConfigResponse
  health: HealthResponse
  latestRun: RunSummary | null
}

export const DRIZZLE_SNIPPET = `import { drizzle } from 'drizzle-orm/better-sqlite3'
import { createStackNextDrizzleLogger } from '@stacknext/drizzle'

export const db = drizzle(client, {
  logger: createStackNextDrizzleLogger({ databaseSystem: 'sqlite' }),
})`

export const PRISMA_SNIPPET = `import { PrismaClient } from '@prisma/client'
import { instrumentPrismaClient } from '@stacknext/prisma'

const prisma = new PrismaClient()
instrumentPrismaClient(prisma, { databaseSystem: 'sqlite' })

export { prisma }`

export const SETTINGS_NAV: RailNavGroup[] = [
  {
    label: 'Preferences',
    items: [
      { id: 'appearance', label: 'Appearance' },
      { id: 'navigation', label: 'Navigation' },
    ],
  },
  {
    label: 'Capture & storage',
    items: [
      { id: 'configuration', label: 'Configuration' },
      { id: 'snapshots', label: 'Snapshots' },
      { id: 'data-safety', label: 'Data safety' },
    ],
  },
  {
    label: 'Connections',
    items: [
      { id: 'collector', label: 'Collector' },
      { id: 'instrumentation', label: 'Instrumentation' },
      { id: 'adapters', label: 'Adapters' },
      { id: 'mcp-server', label: 'MCP server' },
    ],
  },
  {
    label: 'About',
    items: [{ id: 'limitations', label: 'Limitations' }],
  },
]

export const THEME_OPTIONS: Array<{
  value: Theme
  label: string
  icon: 'moon' | 'sun' | 'monitor'
}> = [
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'system', label: 'System', icon: 'monitor' },
]

export const NEXT_THEME: Record<Theme, Theme> = {
  dark: 'light',
  light: 'system',
  system: 'dark',
}

export const THEME_LABEL: Record<Theme, string> = {
  dark: 'Dark',
  light: 'Light',
  system: 'System',
}

export function renderLimitation(text: string): React.ReactNode {
  return text.split(/(withStackNextAction\(\))/g).map((part, index) =>
    part === 'withStackNextAction()' ? (
      <code key={index}>{part}</code>
    ) : (
      part
    ),
  )
}
