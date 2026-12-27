import { handler, str, int, fail } from '@pillar/core/route';
import { db } from '@/lib/db';
import { getSchema } from '@/lib/data';
import { validate } from '@/lib/sqlgen';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user, params }) => {
  const s = await getSchema(user.id, int(params.id));
  if (!s) throw fail(404, 'Schema not found.');
  return { schema: s };
});
export const PATCH = handler(db, async ({ user, params, body }) => {
  const id = int(params.id);
  const cur = await db.one('SELECT * FROM sch_schemas WHERE id = $1 AND user_id = $2', [
    id,
    user.id,
  ]);
  if (!cur) throw fail(404, 'Schema not found.');
  let doc = cur.doc;
  if (body.doc) {
    if (JSON.stringify(body.doc).length > 1_500_000)
      throw fail(413, 'This schema is too large to save (1.5 MB limit).');
    const errs = validate(body.doc);
    if (errs.length) return Response.json({ error: errs[0], problems: errs }, { status: 400 });
    doc = { tables: body.doc.tables };
  }
  let notes = cur.notes;
  if (Array.isArray(body.notes))
    notes = body.notes
      .slice(0, 30)
      .map((/** @type {unknown[]} */ n) => [str(n[0], 120), str(n[1], 2000)])
      .filter((/** @type {string[]} */ n) => n[0] || n[1]);
  const name = body.name != null ? str(body.name, 100) || cur.name : cur.name;
  const r = await db.one(
    'UPDATE sch_schemas SET name=$1, description=$2, doc=$3, notes=$4, updated_at=now() WHERE id=$5 RETURNING updated_at',
    [
      name,
      body.description != null ? str(body.description, 300) : cur.description,
      doc,
      JSON.stringify(notes),
      id,
    ],
  );
  return { ok: true, updated_at: r.updated_at };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const r = await db.q('DELETE FROM sch_schemas WHERE id = $1 AND user_id = $2 RETURNING id', [
    int(params.id),
    user.id,
  ]);
  if (!r.length) throw fail(404, 'Schema not found.');
  return { ok: true };
});
