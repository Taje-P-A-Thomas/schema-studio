import { requireUser } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { listSchemas, plain } from '@/lib/data';
import SchemaList from '@/components/SchemaList';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  const rows = (await listSchemas(user.id)).map(({ doc, ...s }) => ({
    ...s,
    tables: Object.keys(doc.tables).length,
    rows: Object.values(doc.tables).reduce((a, t) => a + (t.rows?.length || 0), 0),
    fks: Object.values(doc.tables).reduce((a, t) => a + t.cols.filter((c) => c.ref).length, 0),
  }));
  return <SchemaList schemas={plain(rows)} />;
}
