import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { isNPlusOneFixedEnv, nPlusOneProjectIds } from '@/lib/n-plus-one'
import { projects, tasks } from '@/lib/schema'

export const dynamic = 'force-dynamic'

/**
 * Deliberately runs one task query per item. The project ids repeat so the demo
 * reliably crosses the repeated-query threshold even with a small seed data set.
 * Set STACKNEXT_EXAMPLE_N_PLUS_ONE_FIXED=1 to de-duplicate the ids and run the
 * "after" path through the same query code for a baseline/candidate comparison.
 */
export function GET(): Response {
  const projectRows = db.select().from(projects).all()
  const projectIds = nPlusOneProjectIds(
    isNPlusOneFixedEnv(process.env.STACKNEXT_EXAMPLE_N_PLUS_ONE_FIXED),
  )
  const groups = projectIds.map((projectId) => ({
    projectId,
    tasks: db.select().from(tasks).where(eq(tasks.projectId, projectId)).all(),
  }))
  return Response.json(
    {
      project: 'stacknext-example',
      mode: isNPlusOneFixedEnv(process.env.STACKNEXT_EXAMPLE_N_PLUS_ONE_FIXED)
        ? 'n-plus-one-deduped'
        : 'n-plus-one',
      projects: projectRows.length,
      taskQueries: groups.length,
      groups,
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}
