import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { StackNextApiClient } from './client.js'
import type { HealthCache } from './meta.js'

/**
 * Shared registration context for MCP tool modules. `toolClient(name)`
 * returns the per-tool attributed client view; attribution must never leak
 * between tool callbacks.
 */
export interface ToolRegistrationContext {
  server: McpServer
  toolClient: (name: string) => StackNextApiClient
  healthCache: HealthCache
  /** Pre-converted JSON schemas served by the pinned tools/list handler. */
  listed: Map<
    string,
    {
      title?: string
      description?: string
      inputSchema?: Record<string, unknown>
      outputSchema?: Record<string, unknown>
      annotations?: Record<string, unknown>
      execution?: unknown
      _meta?: Record<string, unknown>
    }
  >
}
