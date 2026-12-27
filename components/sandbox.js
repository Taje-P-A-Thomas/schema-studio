'use client';
// Real PostgreSQL (PGlite, compiled to WebAssembly) running in the visitor's browser.
// Loaded on first use from a CDN so it stays out of the app bundle.
import { buildScript } from '@/lib/sqlgen';
const CDN = 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.6.3/dist/index.js';
/**
 * The parts of PGlite this app uses (it loads from a CDN, so its own types aren't installed).
 * @typedef {{ rows: unknown[][], fields: { name: string }[], affectedRows?: number }} PgliteResult
 * @typedef {{ exec(sql: string, opts?: { rowMode?: 'array' | 'object' }): Promise<PgliteResult[]>,
 *   close(): Promise<void> }} PgliteDb
 */
/** @type {Promise<{ PGlite: new () => PgliteDb }> | null} */
let modP = null;
const load = () =>
  (modP ||= import(/* webpackIgnore: true */ CDN).catch((e) => {
    modP = null;
    throw new Error(
      'Could not load the in-browser database engine. Check your internet connection and try again.',
    );
  }));

/**
 * A fresh in-browser database with the schema's tables, sample data and foreign keys.
 * @param {import('@/lib/types').Doc} doc
 * @returns {Promise<{ db: PgliteDb, problems: string[] }>}
 */
export async function buildDb(doc) {
  const { PGlite } = await load();
  const db = new PGlite();
  const s = buildScript(doc);
  /** @type {string[]} */
  const problems = [];
  if (s.create.length) await db.exec(s.create.join('\n'));
  for (const ins of s.inserts) {
    try {
      await db.exec(ins);
    } catch (e) {
      problems.push(`Sample data: ${/** @type {Error} */ (e).message}`);
    }
  }
  for (const f of s.fks) {
    try {
      await db.exec(f.sql);
    } catch (e) {
      const err = /** @type {Error & { detail?: string }} */ (e);
      problems.push(`${f.table}.${f.col} → ${f.ref}: ${err.detail || err.message}`);
    }
  }
  return { db, problems };
}

const MAX = 1000;
/** @typedef {Awaited<ReturnType<typeof runSql>>} RunResult */
/** @param {PgliteDb} db @param {string} sql */
export async function runSql(db, sql) {
  const t0 = performance.now();
  const res = await db.exec(sql, { rowMode: 'array' });
  const ms = performance.now() - t0;
  const last = [...res].reverse().find((r) => r.fields?.length) ||
    res[res.length - 1] || { rows: [], fields: [] };
  return {
    fields: (last.fields || []).map((f) => f.name),
    rows: (last.rows || []).slice(0, MAX),
    total: (last.rows || []).length,
    affected: res.reduce((a, r) => a + (r.affectedRows || 0), 0),
    statements: res.length,
    ms,
  };
}
