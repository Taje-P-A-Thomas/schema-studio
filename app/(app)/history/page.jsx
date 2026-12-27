import Link from 'next/link';
import { requireUser } from '@pillar/core/auth';
import { PageHead, Card, Kpi, Empty } from '@pillar/core/ui';
import { Chart } from '@pillar/core/charts';
import { F } from '@pillar/core/fmt';
import { db } from '@/lib/db';
import { When } from '@pillar/core/date-format';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  const runs = await db.q(
    `SELECT r.*, s.name AS schema_name, q.title AS query_title FROM sch_runs r JOIN sch_schemas s ON s.id = r.schema_id
    LEFT JOIN sch_queries q ON q.id = r.query_id WHERE s.user_id = $1 ORDER BY r.ran_at DESC LIMIT 100`,
    [user.id],
  );
  const days = await db.q(
    `SELECT to_char(d, 'DD Mon') AS day, (SELECT count(*)::int FROM sch_runs r JOIN sch_schemas s ON s.id = r.schema_id
    WHERE s.user_id = $1 AND r.ran_at::date = d::date) AS n FROM generate_series(current_date - 13, current_date, '1 day') d ORDER BY d`,
    [user.id],
  );
  const ok = runs.filter((r) => !r.error);
  const avg = ok.length ? ok.reduce((a, r) => a + (r.ms || 0), 0) / ok.length : 0;
  return (
    <>
      <PageHead title="Run history" sub="The last 100 queries you ran in any sandbox." />
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <Kpi label="Runs shown" value={runs.length} />
        <Kpi
          label="Errors"
          value={runs.length - ok.length}
          tone={runs.length - ok.length ? 'warn' : ''}
        />
        <Kpi label="Average time" value={avg.toFixed(1) + ' ms'} note="In-browser PostgreSQL" />
      </div>
      <Card title="Queries per day" style={{ marginBottom: 16 }}>
        <div
          className="chart"
          dangerouslySetInnerHTML={{
            __html: Chart.bar({
              labels: days.map((d) => d.day),
              values: days.map((d) => d.n),
              yFmt: (v) => String(Math.round(v)),
              h: 200,
            }),
          }}
        />
      </Card>
      <Card>
        {runs.length ? (
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Schema</th>
                  <th>Query</th>
                  <th>Result</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="note" style={{ whiteSpace: 'nowrap' }}>
                      <When value={r.ran_at} time />
                    </td>
                    <td>
                      <Link href={`/schemas/${r.schema_id}`}>{r.schema_name}</Link>
                    </td>
                    <td>
                      {r.query_title ? (
                        <b>{r.query_title}</b>
                      ) : (
                        <span className="mono" style={{ fontSize: 12 }}>
                          {r.sql.replace(/\s+/g, ' ').slice(0, 90)}
                        </span>
                      )}
                    </td>
                    <td>
                      {r.error ? (
                        <span className="tag bad" title={r.error}>
                          Error
                        </span>
                      ) : (
                        `${r.row_count} rows`
                      )}
                    </td>
                    <td>{r.ms != null ? r.ms.toFixed(1) + ' ms' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No runs yet">Run a query in any schema's SQL sandbox.</Empty>
        )}
      </Card>
    </>
  );
}
