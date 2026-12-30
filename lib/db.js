import { createDb } from '@pillar/core/db';
import { OWNED } from './owned.js';
import templates from './templates.json';

/** @type {import('./types.js').Template[]} */
// JSON imports are typed loosely (notes as string[][]), so this states the template shape.
const TEMPLATES = /** @type {import('./types.js').Template[]} */ (
  /** @type {unknown} */ (templates)
);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sch_schemas (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES sch_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  doc JSONB NOT NULL DEFAULT '{"tables":{}}',
  notes JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sch_schemas_user_idx ON sch_schemas(user_id);
CREATE TABLE IF NOT EXISTS sch_queries (
  id SERIAL PRIMARY KEY,
  schema_id INT NOT NULL REFERENCES sch_schemas(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sql TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sch_runs (
  id SERIAL PRIMARY KEY,
  schema_id INT NOT NULL REFERENCES sch_schemas(id) ON DELETE CASCADE,
  query_id INT REFERENCES sch_queries(id) ON DELETE SET NULL,
  sql TEXT NOT NULL,
  row_count INT,
  ms REAL,
  error TEXT,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sch_runs_schema_idx ON sch_runs(schema_id, ran_at DESC);
`;

/**
 * Adds a starter schema and its queries for a person.
 * @param {import('@pillar/core/db').PgClient} c
 * @param {number} uid
 * @param {string} key the template's key
 * @param {string} [name] defaults to the template's name
 * @returns {Promise<number>} the new schema's id
 */
export async function insertTemplate(c, uid, key, name) {
  // Callers pass a key from TEMPLATES.
  const t = /** @type {import('./types.js').Template} */ (TEMPLATES.find((x) => x.key === key));
  const s = (
    await c.query(
      'INSERT INTO sch_schemas (user_id, name, description, doc, notes) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [uid, name || t.name, t.description, t.doc, JSON.stringify(t.notes)],
    )
  ).rows[0];
  for (const [i, q] of t.queries.entries())
    await c.query(
      'INSERT INTO sch_queries (schema_id, title, description, sql, pinned) VALUES ($1,$2,$3,$4,$5)',
      [s.id, q.title, q.explain || q.description, q.sql, i === 0],
    );
  return s.id;
}

/** @type {import('@pillar/core/db').SeedUser} */
export async function seedUser(c, uid) {
  /** @type {number[]} */
  const ids = [];
  for (const t of TEMPLATES) ids.push(await insertTemplate(c, uid, t.key));
  // A little run history so the history page isn't empty.
  const qs = (
    await c.query(
      'SELECT id, schema_id, sql FROM sch_queries WHERE schema_id = ANY($1) ORDER BY id',
      [ids],
    )
  ).rows;
  for (const [i, q] of qs.entries())
    await c.query(
      "INSERT INTO sch_runs (schema_id, query_id, sql, row_count, ms, ran_at) VALUES ($1,$2,$3,$4,$5, now() - ($6 || ' hours')::interval)",
      [
        q.schema_id,
        q.id,
        q.sql,
        [6, 10, 5, 12, 5, 12, 10, 5][i % 8],
        2 + (i % 5) * 1.3,
        String(2 + i * 7),
      ],
    );
}

export const db = createDb({
  app: 'schema-explorer',
  prefix: 'sch_',
  schema: SCHEMA,
  seedUser,
  owned: OWNED,
});
export { TEMPLATES };
