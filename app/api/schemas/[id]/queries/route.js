import { handler, str, int, fail } from '@pillar/core/route';
import { db } from '@/lib/db';
import { ownSchema } from '@/lib/data';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, params, body }) => {
  const sid = int(params.id);
  if (!(await ownSchema(user.id, sid))) throw fail(404, 'Schema not found.');
  const title = str(body.title, 120),
    sql = str(body.sql, 20000);
  if (!title || !sql) throw fail(400, 'A saved query needs a title and some SQL.');
  const n = await db.one('SELECT count(*)::int AS n FROM sch_queries WHERE schema_id = $1', [sid]);
  if (n.n >= 100) throw fail(400, 'Keep to 100 saved queries per schema.');
  const query = await db.one(
    'INSERT INTO sch_queries (schema_id, title, description, sql) VALUES ($1,$2,$3,$4) RETURNING *',
    [sid, title, str(body.description, 1000), sql],
  );
  return { query };
});
