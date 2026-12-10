import {
  type SnapshotDetailResponse,
  type SnapshotListResponse,
  type TraceDetail,
} from '@stacknext/core'
import {
  buildMeta,
} from './meta.js'
import {
  snapshotOutputSchema,
  snapshotsOutputSchema,
  snapshotTraceOutputSchema,
} from './schemas.js'

import type { ToolRegistrationContext } from './tool-context.js'
import {
  traceIdSchema,
  snapshotIdSchema,
  limitSchema,
  offsetSchema,
  readOnly,
  textAndStructured,
  safely,
  detailNotes,
  detailReasons,
} from './tool-helpers.js'
import { z } from 'zod'
import { toListedSchema } from './server.js'

export function registerSnapshotTools(ctx: ToolRegistrationContext): void {
  const { server, toolClient, healthCache, listed } = ctx

  server.registerTool(
    'stacknext_list_snapshots',
    {
      title: 'List StackNext snapshots',
      description:
        'Lists frozen, redacted telemetry snapshots saved under .stacknext/snapshots. Each summary includes the save source, capture time, sample window, counts and file size. Automatic exit/error snapshots rotate; manual and imported snapshots are never auto-deleted. Snapshots are not live telemetry and do not contain diagnostics or coverage.',
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: snapshotsOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(async () => {
        const page: SnapshotListResponse = await toolClient('stacknext_list_snapshots').listSnapshots({
          ...(args.limit !== undefined ? { limit: args.limit } : {}),
          ...(args.offset !== undefined ? { offset: args.offset } : {}),
        })
        const health = await healthCache.get()
        const created = page.items.map((snapshot) => snapshot.createdAt)
        const meta = buildMeta({
          tool: 'stacknext_list_snapshots',
          snapshot: true,
          health,
          firstEventTime: created.length > 0 ? Math.min(...created) : null,
          lastEventTime: created.length > 0 ? Math.max(...created) : null,
          found: page.total,
          returned: page.items.length,
          limit: page.limit,
          offset: page.offset,
          notes: [
            'Snapshots are frozen copies. They do not describe the current live sample.',
            ...(page.invalid > 0
              ? [
                  `${page.invalid} snapshot summary record(s) could not be read and were ignored.`,
                ]
              : []),
          ],
        })
        return textAndStructured({ ...page, meta })
      }),
  )
  listed.set('stacknext_list_snapshots', {
    title: 'List StackNext snapshots',
    description: 'Lists frozen, redacted telemetry snapshots saved under .stacknext/snapshots. Each summary includes the save source, capture time, sample window, counts and file size. Automatic exit/error snapshots rotate; manual and imported snapshots are never auto-deleted. Snapshots are not live telemetry and do not contain diagnostics or coverage.',
    inputSchema: toListedSchema(z.object({
        limit: limitSchema,
        offset: offsetSchema,
      }), 'input'),
    outputSchema: toListedSchema(snapshotsOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_get_snapshot',
    {
      title: 'Get StackNext snapshot',
      description:
        'Returns one frozen snapshot with its summary, captured configuration, limitations and the first 20 traces, errors and database queries. Use stacknext_get_snapshot_trace with a traceId from this response for the full timeline. Snapshot data is evidence from the save time; it has no live diagnostics, coverage or replay.',
      inputSchema: {
        snapshotId: snapshotIdSchema,
      },
      outputSchema: snapshotOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const detail: SnapshotDetailResponse = await toolClient('stacknext_get_snapshot').getSnapshot(args.snapshotId)
          const health = await healthCache.get()
          const reasons: string[] = []
          if (detail.snapshot.sample.firstEventTime === null) {
            reasons.push('The snapshot contains no timestamped events.')
          }
          if (detail.snapshot.stats.requests === 0) {
            reasons.push(
              'The snapshot has no request-root traces; duration comparisons are limited to raw spans.',
            )
          }
          const meta = buildMeta({
            tool: 'stacknext_get_snapshot',
            snapshot: true,
            health,
            firstEventTime: detail.snapshot.sample.firstEventTime,
            lastEventTime: detail.snapshot.sample.lastEventTime,
            found: 1,
            returned: 1,
            identifiers: { snapshotId: detail.snapshot.id },
            reasons,
            notes: [
              'This is a frozen snapshot, not the live sample.',
              ...detail.limitations.slice(0, 4),
            ],
          })
          return textAndStructured({ ...detail, meta })
        },
        {
          404: `No snapshot with id "${args.snapshotId}" was found. Call stacknext_list_snapshots to find a saved snapshot.`,
          400: 'Snapshot ids look like snap-xxxxxxxxxxxxxxxx.',
          413: 'The snapshot exceeds the configured snapshots.maxBytes limit and was not read.',
        },
      ),
  )
  listed.set('stacknext_get_snapshot', {
    title: 'Get StackNext snapshot',
    description: 'Returns one frozen snapshot with its summary, captured configuration, limitations and the first 20 traces, errors and database queries. Use stacknext_get_snapshot_trace with a traceId from this response for the full timeline. Snapshot data is evidence from the save time; it has no live diagnostics, coverage or replay.',
    inputSchema: toListedSchema(z.object({
        snapshotId: snapshotIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(snapshotOutputSchema, 'output'),
    annotations: readOnly,
  })
  server.registerTool(
    'stacknext_get_snapshot_trace',
    {
      title: 'Get a trace inside a StackNext snapshot',
      description:
        'Returns one full trace from a frozen snapshot, including spans, correlated errors, database queries and evidence warnings. The trace is read from the saved snapshot and cannot include live diagnostics. Use stacknext_get_snapshot first to discover trace ids.',
      inputSchema: {
        snapshotId: snapshotIdSchema,
        traceId: traceIdSchema,
      },
      outputSchema: snapshotTraceOutputSchema,
      annotations: readOnly,
    },
    (args) =>
      safely(
        async () => {
          const detail: TraceDetail = await toolClient('stacknext_get_snapshot_trace').getSnapshotTrace(
            args.snapshotId,
            args.traceId,
          )
          const health = await healthCache.get()
          const meta = buildMeta({
            tool: 'stacknext_get_snapshot_trace',
            snapshot: true,
            health,
            firstEventTime: detail.startTime,
            lastEventTime: detail.endTime,
            found: 1,
            returned: 1,
            identifiers: {
              snapshotId: args.snapshotId,
              traceId: detail.traceId,
            },
            reasons: detailNotes(detail),
            notes: [
              'This trace is read from a frozen snapshot, not the live sample.',
              'Snapshot traces do not include live diagnostic references.',
              ...detailReasons(detail),
            ],
          })
          return textAndStructured({ ...detail, meta })
        },
        {
          404: `No trace "${args.traceId}" exists in snapshot "${args.snapshotId}". Call stacknext_get_snapshot to list the snapshot's first traces.`,
          400: 'Snapshot ids look like snap-xxxxxxxxxxxxxxxx and trace ids are 32 hexadecimal characters.',
        },
      ),
  )
  listed.set('stacknext_get_snapshot_trace', {
    title: 'Get a trace inside a StackNext snapshot',
    description: 'Returns one full trace from a frozen snapshot, including spans, correlated errors, database queries and evidence warnings. The trace is read from the saved snapshot and cannot include live diagnostics. Use stacknext_get_snapshot first to discover trace ids.',
    inputSchema: toListedSchema(z.object({
        snapshotId: snapshotIdSchema,
        traceId: traceIdSchema,
      }), 'input'),
    outputSchema: toListedSchema(snapshotTraceOutputSchema, 'output'),
    annotations: readOnly,
  })
}
