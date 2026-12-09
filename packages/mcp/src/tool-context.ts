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
}
