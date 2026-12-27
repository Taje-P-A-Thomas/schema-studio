import { db } from './db';
/** @template T @param {T} v @returns {T} */
export const plain = (v) => JSON.parse(JSON.stringify(v));
/** @param {number} uid @returns {Promise<import('./types.js').SchemaRow[]>} */
export const listSchemas = (uid) =>
  db.q(
    `SELECT s.id, s.name, s.description, s.updated_at, s.doc,
  (SELECT count(*)::int FROM sch_queries q WHERE q.schema_id = s.id) AS n_queries,
  (SELECT max(ran_at) FROM sch_runs r WHERE r.schema_id = s.id) AS last_run
  FROM sch_schemas s WHERE s.user_id = $1 ORDER BY s.updated_at DESC`,
    [uid],
  );
/**
 * @param {number} uid
 * @param {number} id
 * @returns {Promise<import('./types.js').Schema | null>}
 */
export const getSchema = async (uid, id) => {
  const s = await db.one('SELECT * FROM sch_schemas WHERE id = $1 AND user_id = $2', [id, uid]);
  if (!s) return null;
  const [queries, runs] = await Promise.all([
    db.q('SELECT * FROM sch_queries WHERE schema_id = $1 ORDER BY pinned DESC, updated_at DESC', [
      id,
    ]),
    db.q(
      'SELECT id, query_id, sql, row_count, ms, error, ran_at FROM sch_runs WHERE schema_id = $1 ORDER BY ran_at DESC LIMIT 30',
      [id],
    ),
  ]);
  return { ...s, queries, runs };
};
/** @param {number} uid @param {number} id @returns {Promise<{ id: number } | null>} */
export const ownSchema = (uid, id) =>
  db.one('SELECT id FROM sch_schemas WHERE id = $1 AND user_id = $2', [id, uid]);
