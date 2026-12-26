import { handler, int, fail } from '@pillar/core/route';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, params }) => {
  const id = int(params.id);
  return db.tx(async (c) => {
    const s = (
      await c.query('SELECT * FROM sch_schemas WHERE id = $1 AND user_id = $2', [id, user.id])
    ).rows[0];
    if (!s) throw fail(404, 'Schema not found.');
    const n = (
      await c.query(
        'INSERT INTO sch_schemas (user_id, name, description, doc, notes) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [user.id, s.name + ' (copy)', s.description, s.doc, JSON.stringify(s.notes)],
      )
    ).rows[0];
    await c.query(
      'INSERT INTO sch_queries (schema_id, title, description, sql, pinned) SELECT $1, title, description, sql, pinned FROM sch_queries WHERE schema_id = $2',
      [n.id, id],
    );
    return { id: n.id };
  });
});
