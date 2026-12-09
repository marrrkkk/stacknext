import type { Theme } from '../hooks'
import type { IconName } from '../components/Icon'

export interface NavItem {
  label: string
  path: string
  icon: IconName
  match: (path: string) => boolean
}

export interface NavGroup {
  id: string
  label: string
  items: NavItem[]
  collapsible?: boolean
}

const REGRESSION_PATHS = ['/runs', '/baselines', '/comparisons']

export function isRegressionPath(path: string): boolean {
  return REGRESSION_PATHS.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`),
  )
}

function isRequestsView(path: string): boolean {
  return path.startsWith('/traces') && path.includes('view=requests')
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'debug',
    label: 'Debug',
    items: [
      {
        label: 'Overview',
        path: '/',
        icon: 'overview',
        match: (path) => {
          const pathname = path.split(/[?#]/)[0] ?? '/'
          return pathname === '/' || pathname === ''
        },
      },
      {
        label: 'Requests',
        path: '/traces?view=requests',
        icon: 'requests',
        match: isRequestsView,
      },
      {
        label: 'Traces',
        path: '/traces',
        icon: 'traces',
        match: (path) => path.startsWith('/traces') && !isRequestsView(path),
      },
      {
        label: 'Database',
        path: '/database',
        icon: 'database',
        match: (path) => path.startsWith('/database'),
      },
      {
        label: 'Errors',
        path: '/errors',
        icon: 'errors',
        match: (path) => path.startsWith('/errors'),
      },
    ],
  },
  {
    id: 'evidence',
    label: 'Evidence',
    items: [
      {
        label: 'Diagnostics',
        path: '/diagnostics',
        icon: 'pulse',
        match: (path) => path.startsWith('/diagnostics'),
      },
      {
        label: 'Snapshots',
        path: '/snapshots',
        icon: 'layers',
        match: (path) => path.startsWith('/snapshots'),
      },
    ],
  },
  {
    id: 'regression',
    label: 'Regression',
    collapsible: true,
    items: [
      {
        label: 'Test runs',
        path: '/runs',
        icon: 'terminal',
        match: (path) => path.startsWith('/runs'),
      },
      {
        label: 'Baselines',
        path: '/baselines',
        icon: 'flag',
        match: (path) => path.startsWith('/baselines'),
      },
      {
        label: 'Comparisons',
        path: '/comparisons',
        icon: 'compare',
        match: (path) => path.startsWith('/comparisons'),
      },
    ],
  },
  {
    id: 'agents-nav',
    label: 'Agents',
    items: [
      {
        label: 'Agent activity',
        path: '/agents',
        icon: 'terminal',
        match: (path) => path.startsWith('/agents'),
      },
      {
        label: 'Cases',
        path: '/cases',
        icon: 'compare',
        match: (path) => path.startsWith('/cases'),
      },
    ],
  },
  {
    id: 'configure',
    label: 'Configure',
    items: [
      {
        label: 'Settings',
        path: '/settings',
        icon: 'settings',
        match: (path) => path.startsWith('/settings'),
      },
      {
        label: 'MCP server',
        path: '/mcp',
        icon: 'terminal',
        match: (path) => path.startsWith('/mcp'),
      },
    ],
  },
]

export const THEME_ICON: Record<Theme, IconName> = {
  dark: 'moon',
  light: 'sun',
  system: 'monitor',
}

export function nextTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark'
}
