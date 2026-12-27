import { handler, str, int, fail } from '@pillar/core/route';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
/** @param {number} uid @param {number} id */
const own = (uid, id) =>
  db.one(
    'SELECT q.* FROM sch_queries q JOIN sch_schemas s ON s.id = q.schema_id WHERE q.id = $1 AND s.user_id = $2',
    [id, uid],
  );
export const PATCH = handler(db, async ({ user, params, body }) => {
  const id = int(params.id);
  const cur = await own(user.id, id);
  if (!cur) throw fail(404, 'Query not found.');
  const query = await db.one(
    'UPDATE sch_queries SET title=$1, description=$2, sql=$3, pinned=$4, updated_at=now() WHERE id=$5 RETURNING *',
    [
      body.title != null ? str(body.title, 120) || cur.title : cur.title,
      body.description != null ? str(body.description, 1000) : cur.description,
      body.sql != null ? str(body.sql, 20000) || cur.sql : cur.sql,
      body.pinned != null ? !!body.pinned : cur.pinned,
      id,
    ],
  );
  return { query };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const id = int(params.id);
  if (!(await own(user.id, id))) throw fail(404, 'Query not found.');
  await db.q('DELETE FROM sch_queries WHERE id = $1', [id]);
  return { ok: true };
});
