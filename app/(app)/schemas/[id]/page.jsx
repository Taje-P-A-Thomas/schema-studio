import { notFound } from 'next/navigation';
import { requireUser } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { getSchema, plain } from '@/lib/data';
import SchemaEditor from '@/components/SchemaEditor';
export const dynamic = 'force-dynamic';
/** @param {Pick<import('@pillar/core/meta').PageProps, 'params'>} props */
export default async function Page({ params }) {
  const user = await requireUser(db);
  const id = Number.parseInt((await params).id, 10);
  const s = Number.isFinite(id) ? await getSchema(user.id, id) : null;
  if (!s) notFound();
  return <SchemaEditor initial={plain(s)} />;
}
