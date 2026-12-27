import Link from 'next/link';
import { requireUser } from '@pillar/core/auth';
import { PageHead, Card, Empty } from '@pillar/core/ui';
import { F } from '@pillar/core/fmt';
import { db } from '@/lib/db';
import { When } from '@pillar/core/date-format';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  const qs = await db.q(
    `SELECT q.id, q.title, q.description, q.sql, q.pinned, q.updated_at, s.id AS schema_id, s.name AS schema_name,
    (SELECT count(*)::int FROM sch_runs r WHERE r.query_id = q.id) AS runs
    FROM sch_queries q JOIN sch_schemas s ON s.id = q.schema_id WHERE s.user_id = $1 ORDER BY s.name, q.pinned DESC, q.title`,
    [user.id],
  );
  return (
    <>
      <PageHead
        title="Saved queries"
        sub="Every query you've saved, across all your schemas. Open a schema's SQL sandbox to run one."
      />
      {qs.length ? (
        <Card>
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Query</th>
                  <th>Schema</th>
                  <th>Runs</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {qs.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <b>
                        {q.pinned ? '★ ' : ''}
                        {q.title}
                      </b>
                      <div className="note">{q.description}</div>
                      <pre
                        className="code"
                        style={{ fontSize: 11, maxHeight: 90, overflow: 'auto', margin: '6px 0 0' }}
                      >
                        {q.sql}
                      </pre>
                    </td>
                    <td>
                      <Link href={`/schemas/${q.schema_id}`}>{q.schema_name}</Link>
                    </td>
                    <td>{q.runs}</td>
                    <td className="note">
                      <When value={q.updated_at} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card>
          <Empty title="No saved queries">Save one from a schema's SQL sandbox.</Empty>
        </Card>
      )}
    </>
  );
}
