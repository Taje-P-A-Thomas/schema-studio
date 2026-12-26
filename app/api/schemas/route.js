import { handler, str, fail } from '@pillar/core/route';
import { db, insertTemplate, TEMPLATES } from '@/lib/db';
import { listSchemas } from '@/lib/data';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user }) => ({ schemas: await listSchemas(user.id) }));
export const POST = handler(db, async ({ user, body }) => {
  const name = str(body.name, 100);
  if (!name) throw fail(400, 'Give the schema a name.');
  if (body.template) {
    if (!TEMPLATES.some((t) => t.key === body.template)) throw fail(400, 'Unknown template.');
    const id = await db.tx((c) => insertTemplate(c, user.id, body.template, name));
    return { id };
  }
  const doc = {
    tables: {
      CUSTOMER: {
        x: 40,
        y: 40,
        cols: [
          { name: 'customer_id', type: 'INT', key: 'pk', ref: '' },
          { name: 'name', type: 'VARCHAR(80)', key: '', ref: '', notNull: true },
          { name: 'email', type: 'VARCHAR(80)', key: '', ref: '', unique: true },
        ],
        rows: [[1, 'Sample customer', 'sample@example.com']],
      },
    },
  };
  const s = await db.one(
    'INSERT INTO sch_schemas (user_id, name, description, doc) VALUES ($1,$2,$3,$4) RETURNING id',
    [user.id, name, str(body.description, 300), doc],
  );
  return { id: s.id };
});
