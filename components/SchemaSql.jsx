'use client';
// Schema Studio: the SQL tab (run queries in the in-browser sandbox, saved queries and history).
import { useRef, useState } from 'react';
import { Card, Modal } from '@pillar/core/ui';
import { api, toCSV, download } from '@pillar/core/fmt';
import { buildDb, runSql } from './sandbox';

/** @typedef {import('@/lib/types').Query} Query */
/** @typedef {import('@/lib/types').Run} Run */
/** @param {unknown} v */
const cellOut = (v) =>
  v === null ? 'NULL' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/**
 * @param {{ schemaId: number, doc: import('@/lib/types').Doc, problems: string[], queries: Query[],
 *   setQueries: import('react').Dispatch<import('react').SetStateAction<Query[]>>, runs: Run[],
 *   setRuns: import('react').Dispatch<import('react').SetStateAction<Run[]>> }} props
 */
export function SqlTab({ schemaId, doc, problems, queries, setQueries, runs, setRuns }) {
  const [cur, setCur] = useState(/** @type {Query | null} */ (queries[0] || null));
  const [sql, setSql] = useState(queries[0]?.sql || 'SELECT 1;');
  const [res, setRes] = useState(/** @type {import('./sandbox').RunResult | null} */ (null));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [warn, setWarn] = useState(/** @type {string[]} */ ([]));
  // The save-as dialog's fields, or null while it is closed.
  const [saveAs, setSaveAs] = useState(
    /** @type {{ title: string, description: string } | null} */ (null),
  );
  const box = useRef(
    /** @type {{ db: import('./sandbox').PgliteDb | null, key: string }} */ ({ db: null, key: '' }),
  );
  const key = JSON.stringify(doc);

  /** @param {boolean} [force] rebuild even if the schema hasn't changed */
  async function ensure(force) {
    if (!force && box.current.db && box.current.key === key) return box.current.db;
    setBusy('Building your database in the browser…');
    try {
      await box.current.db?.close();
    } catch {}
    const { db, problems: p } = await buildDb(doc);
    box.current = { db, key };
    setWarn(p);
    return db;
  }
  async function run() {
    if (problems.length) {
      setError('Fix the schema problems listed above first.');
      return;
    }
    setError('');
    setRes(null);
    let out = null,
      msg = null;
    try {
      const db = await ensure();
      setBusy('Running…');
      out = await runSql(db, sql);
      setRes(out);
    } catch (e) {
      msg = /** @type {Error} */ (e).message;
      setError(/** @type {Error} */ (e).message);
    } finally {
      setBusy('');
    }
    try {
      const r = await api(`/api/schemas/${schemaId}/runs`, {
        body: {
          sql,
          query_id: cur && cur.sql === sql ? cur.id : null,
          row_count: out?.total ?? 0,
          ms: out?.ms ?? 0,
          error: msg,
        },
      });
      setRuns((xs) => [r.run, ...xs].slice(0, 30));
    } catch {}
  }
  async function update() {
    // Update is offered only for the loaded query.
    const q0 = /** @type {Query} */ (cur);
    try {
      const r = await api(`/api/queries/${q0.id}`, { method: 'PATCH', body: { sql } });
      setQueries((qs) => qs.map((q) => (q.id === q0.id ? r.query : q)));
      setCur(r.query);
    } catch (e) {
      setError(/** @type {Error} */ (e).message);
    }
  }
  /** @param {import('react').FormEvent} e */
  async function create(e) {
    e.preventDefault();
    try {
      const r = await api(`/api/schemas/${schemaId}/queries`, { body: { ...saveAs, sql } });
      setQueries((qs) => [r.query, ...qs]);
      setCur(r.query);
      setSaveAs(null);
    } catch (e) {
      setError(/** @type {Error} */ (e).message);
    }
  }
  /** @param {Query} q */
  async function remove(q) {
    try {
      await api(`/api/queries/${q.id}`, { method: 'DELETE', body: {} });
      setQueries((qs) => qs.filter((x) => x.id !== q.id));
      if (cur?.id === q.id) setCur(null);
    } catch (e) {
      setError(/** @type {Error} */ (e).message);
    }
  }
  /** @param {Query} q */
  async function pin(q) {
    try {
      const r = await api(`/api/queries/${q.id}`, { method: 'PATCH', body: { pinned: !q.pinned } });
      setQueries((qs) =>
        qs
          .map((x) => (x.id === q.id ? r.query : x))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      );
    } catch (e) {
      setError(/** @type {Error} */ (e).message);
    }
  }
  const dirty = cur && cur.sql !== sql;
  return (
    <div className="grid split-l q-split">
      <Card title="Saved queries" sub="Click one to load it.">
        <div className="qlist">
          {queries.map((q) => (
            <div
              key={q.id}
              className={'qi' + (cur?.id === q.id ? ' on' : '')}
              role="button"
              tabIndex={0}
              onClick={() => {
                setCur(q);
                setSql(q.sql);
                setRes(null);
                setError('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.click()}
            >
              <div className="qi-h">
                <b>{q.title}</b>
                <span className="qi-act">
                  <button
                    className={'btn sm ghost ico' + (q.pinned ? ' pinned' : '')}
                    title={q.pinned ? 'Unpin' : 'Pin to top'}
                    aria-label={`${q.pinned ? 'Unpin' : 'Pin'} “${q.title}”`}
                    aria-pressed={!!q.pinned}
                    onClick={(e) => {
                      e.stopPropagation();
                      pin(q);
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    {q.pinned ? '★' : '☆'}
                  </button>
                  <button
                    className="btn sm ghost ico"
                    title="Delete"
                    aria-label={`Delete “${q.title}”`}
                    onClick={(e) => {
                      e.stopPropagation();
                      remove(q);
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    ✕
                  </button>
                </span>
              </div>
              {q.description && <span>{q.description}</span>}
            </div>
          ))}
          {!queries.length && <p className="note">No saved queries yet.</p>}
        </div>
        <h3 style={{ marginTop: 16 }}>Recent runs</h3>
        <div style={{ fontSize: 12.5 }}>
          {runs.slice(0, 8).map((r) => (
            <div
              key={r.id}
              className="list-row"
              style={{ cursor: 'pointer' }}
              onClick={() => setSql(r.sql)}
              title="Load this SQL"
            >
              <div
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: '1 1 0',
                  minWidth: 0,
                }}
                className="mono"
              >
                {r.sql.replace(/\s+/g, ' ')}
              </div>
              <span className={r.error ? 'tag bad' : 'note'} style={{ flex: 'none' }}>
                {r.error ? 'error' : `${r.row_count} rows`}
              </span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <textarea
          className="sql-ed"
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          spellCheck={false}
          aria-label="SQL editor"
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              run();
            }
            if (e.key === 'Tab') {
              e.preventDefault();
              const ta = /** @type {HTMLTextAreaElement} */ (e.target);
              const s = ta.selectionStart;
              setSql(sql.slice(0, s) + '  ' + sql.slice(ta.selectionEnd));
              requestAnimationFrame(() => {
                ta.selectionStart = ta.selectionEnd = s + 2;
              });
            }
          }}
        />
        <div className="row" style={{ gap: 8, margin: '10px 0', flexWrap: 'wrap' }}>
          <button className="btn p" onClick={run} disabled={!!busy}>
            ▶ Run
          </button>
          <span className="note">Ctrl/⌘ + Enter</span>
          {dirty && (
            <button className="btn sm ghost" onClick={update}>
              Save changes to “{cur.title}”
            </button>
          )}
          <button
            className="btn sm ghost"
            onClick={() => setSaveAs({ title: '', description: '' })}
          >
            Save as new query
          </button>
          <span className="sp" />
          <button
            className="btn sm ghost"
            onClick={() =>
              ensure(true)
                .then(() => setBusy(''))
                .catch((e) => {
                  setBusy('');
                  setError(e.message);
                })
            }
            title="Throw away changes made by INSERT, UPDATE or DELETE"
          >
            Reset sandbox data
          </button>
          {res && (
            <button
              className="btn sm ghost"
              onClick={() =>
                download(
                  'query-result.csv',
                  toCSV([res.fields, ...res.rows.map((r) => r.map(cellOut))]),
                  'text/csv',
                )
              }
            >
              Download result
            </button>
          )}
        </div>
        {busy && <p className="note">{busy}</p>}
        {warn.length > 0 && (
          <div className="callout" style={{ marginBottom: 10 }}>
            <b>Integrity check:</b> {warn.length} foreign key{warn.length > 1 ? 's' : ''} could not
            be enforced because sample rows break them.
            <ul style={{ margin: '4px 0 0 18px', padding: 0, fontSize: 12.5 }}>
              {warn.slice(0, 5).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <div className="err" style={{ whiteSpace: 'pre-wrap' }}>
            {error}
          </div>
        )}
        {res && (
          <>
            <p className="note">
              {res.fields.length
                ? `${res.total} row${res.total === 1 ? '' : 's'}${res.total > res.rows.length ? ` (first ${res.rows.length} shown)` : ''}`
                : `Done. ${res.affected} row${res.affected === 1 ? '' : 's'} affected`}{' '}
              · {res.ms.toFixed(1)} ms · {res.statements} statement{res.statements > 1 ? 's' : ''}
            </p>
            {res.fields.length > 0 && (
              <div className="tbl-wrap" style={{ maxHeight: 460 }}>
                <table className="t res">
                  <thead>
                    <tr>
                      {res.fields.map((f, i) => (
                        <th key={i}>{f}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {res.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((v, i) => (
                          <td
                            key={i}
                            className={v === null ? 'null' : typeof v === 'number' ? 'num' : ''}
                          >
                            {cellOut(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <p className="note" style={{ marginTop: 12 }}>
          Queries run in a private copy of PostgreSQL inside your browser, built from this schema
          and its sample rows. Nothing you run touches the server; only the SQL text and row count
          are kept in your history.
        </p>
      </Card>
      <Modal open={!!saveAs} onClose={() => setSaveAs(null)} title="Save query">
        {saveAs && (
          <form className="stack" onSubmit={create}>
            <label className="f">Title</label>
            <input
              value={saveAs.title}
              onChange={(e) => setSaveAs({ ...saveAs, title: e.target.value })}
              required
              maxLength={120}
              autoFocus
            />
            <label className="f">What it shows (optional)</label>
            <textarea
              value={saveAs.description}
              onChange={(e) => setSaveAs({ ...saveAs, description: e.target.value })}
              maxLength={1000}
            />
            <div className="btns">
              <button className="btn">Save</button>
              <button type="button" className="btn ghost" onClick={() => setSaveAs(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
