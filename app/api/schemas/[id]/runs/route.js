import { handler, str, int, num, fail } from '@pillar/core/route';
import { db } from '@/lib/db';
import { ownSchema } from '@/lib/data';
export const dynamic = 'force-dynamic';
// Queries run in the browser; this records the outcome in the run history.
export const POST = handler(db, async ({ user, params, body }) => {
  const sid = int(params.id);
  if (!(await ownSchema(user.id, sid))) throw fail(404, 'Schema not found.');
  let qid = body.query_id ? int(body.query_id) : null;
  if (
    qid &&
    !(await db.one('SELECT 1 FROM sch_queries WHERE id = $1 AND schema_id = $2', [qid, sid]))
  )
    qid = null;
  const run = await db.one(
    'INSERT INTO sch_runs (schema_id, query_id, sql, row_count, ms, error) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, query_id, sql, row_count, ms, error, ran_at',
    [
      sid,
      qid,
      str(body.sql, 20000),
      body.error ? null : Math.max(0, Math.round(num(body.row_count))),
      Math.max(0, num(body.ms)),
      body.error ? str(body.error, 500) : null,
    ],
  );
  // Keep the last 200 runs per schema.
  await db.q(
    'DELETE FROM sch_runs WHERE schema_id = $1 AND id NOT IN (SELECT id FROM sch_runs WHERE schema_id = $1 ORDER BY ran_at DESC LIMIT 200)',
    [sid],
  );
  return { run };
});
