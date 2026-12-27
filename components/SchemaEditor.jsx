'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { PageHead, Card, Tabs, Empty, Modal, useAutosave, SaveState } from '@pillar/core/ui';
import { api, download } from '@pillar/core/fmt';
import { validate, exportDDL } from '@/lib/sqlgen';
import Erd, { rels } from './Erd';
import { Inspector, TablesTab } from './SchemaTables';
import { DataTab } from './SchemaData';
import { SqlTab } from './SchemaSql';

/** @typedef {import('@/lib/types').Table} Table */
/** @typedef {import('@/lib/types').TableEdits} TableEdits */
/** @returns {import('@/lib/types').Column} */
const blankCol = () => ({ name: 'new_column', type: 'VARCHAR(40)', key: '', ref: '' });

/** @param {{ initial: import('@/lib/types').Schema }} props */
export default function SchemaEditor({ initial }) {
  const router = useRouter();
  const [tab, setTab] = useState('diagram');
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [doc, setDoc] = useState(initial.doc);
  const [notes, setNotes] = useState(initial.notes || []);
  // The selected table's name.
  const [sel, setSel] = useState(/** @type {string | null} */ (null));
  const [queries, setQueries] = useState(initial.queries);
  const [runs, setRuns] = useState(initial.runs);
  const [err, setErr] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const problems = useMemo(() => validate(doc), [doc]);

  const save = useAutosave({ name, description, doc, notes }, async (body) => {
    if (validate(body.doc).length) throw new Error('invalid');
    await api(`/api/schemas/${initial.id}`, { method: 'PATCH', body });
  });

  const T = doc.tables;
  const names = Object.keys(T);
  /** @type {TableEdits['setTable']} */
  const setTable = (n, fn) => setDoc((d) => ({ tables: { ...d.tables, [n]: fn(d.tables[n]) } }));
  const onMove = useCallback(
    (/** @type {string} */ n, /** @type {number} */ x, /** @type {number} */ y) =>
      setTable(n, (t) => ({ ...t, x, y })),
    [],
  );
  function addTable() {
    let i = 1;
    while (T['NEW_TABLE' + (i > 1 ? '_' + i : '')]) i++;
    const n = 'NEW_TABLE' + (i > 1 ? '_' + i : '');
    const maxY = Math.max(0, ...names.map((k) => T[k].y + 60 + T[k].cols.length * 20));
    setDoc((d) => ({
      tables: {
        ...d.tables,
        [n]: {
          x: 40,
          y: names.length ? maxY + 20 : 40,
          cols: [{ name: 'id', type: 'INT', key: 'pk', ref: '' }],
          rows: [],
        },
      },
    }));
    setSel(n);
    setTab('tables');
  }
  /** @type {TableEdits['renameTable']} */
  function renameTable(old, nu) {
    if (!nu || nu === old || T[nu]) return;
    setDoc((d) => {
      /** @type {Record<string, Table>} */
      const out = {};
      for (const [k, t] of Object.entries(d.tables))
        out[k === old ? nu : k] = {
          ...t,
          cols: t.cols.map((c) => (c.ref === old ? { ...c, ref: nu } : c)),
        };
      return { tables: out };
    });
    setSel(nu);
  }
  /** @type {TableEdits['dropTable']} */
  function dropTable(n) {
    setDoc((d) => {
      /** @type {Record<string, Table>} */
      const out = {};
      for (const [k, t] of Object.entries(d.tables))
        if (k !== n)
          out[k] = {
            ...t,
            cols: t.cols.map((c) =>
              c.ref === n ? { ...c, key: c.key === 'pkfk' ? 'pk' : '', ref: '' } : c,
            ),
          };
      return { tables: out };
    });
    setSel(null);
  }
  /** @type {TableEdits['setCol']} */
  const setCol = (n, i, patch) =>
    setTable(n, (t) => ({ ...t, cols: t.cols.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  /** @type {TableEdits['addCol']} */
  const addCol = (n) =>
    setTable(n, (t) => ({
      ...t,
      cols: [...t.cols, blankCol()],
      rows: t.rows.map((r) => [...r, null]),
    }));
  /** @type {TableEdits['dropCol']} */
  const dropCol = (n, i) =>
    setTable(n, (t) => ({
      ...t,
      cols: t.cols.filter((_, j) => j !== i),
      rows: t.rows.map((r) => r.filter((_, j) => j !== i)),
    }));
  /** @type {TableEdits['moveCol']} */
  const moveCol = (n, i, d) =>
    setTable(n, (t) => {
      const j = i + d;
      if (j < 0 || j >= t.cols.length) return t;
      /** @template X @param {X[]} a */
      const sw = (a) => {
        const b = [...a];
        [b[i], b[j]] = [b[j], b[i]];
        return b;
      };
      return { ...t, cols: sw(t.cols), rows: t.rows.map(sw) };
    });

  async function del() {
    try {
      await api(`/api/schemas/${initial.id}`, { method: 'DELETE', body: {} });
      router.push('/');
      router.refresh();
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  async function dup() {
    try {
      const r = await api(`/api/schemas/${initial.id}/duplicate`, { body: {} });
      router.push(`/schemas/${r.id}`);
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  const rowsTotal = names.reduce((a, n) => a + (T[n].rows?.length || 0), 0);

  return (
    <>
      <PageHead
        title={
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Schema name"
            style={{
              font: 'inherit',
              border: 0,
              background: 'transparent',
              padding: 0,
              width: '100%',
            }}
          />
        }
        sub={
          <>
            {names.length} tables · {rels(T).length} foreign keys · {rowsTotal} sample rows ·{' '}
            {problems.length ? (
              <span style={{ color: 'var(--bad)' }}>
                Not saved: fix {problems.length} problem{problems.length > 1 ? 's' : ''}
              </span>
            ) : (
              <SaveState state={save} />
            )}
          </>
        }
      >
        <button
          className="btn ghost"
          onClick={() =>
            download(`${name.replace(/\W+/g, '_').toLowerCase()}.sql`, exportDDL(doc), 'text/plain')
          }
          disabled={!!problems.length}
        >
          Export SQL
        </button>
        <button className="btn ghost" onClick={dup}>
          Duplicate
        </button>
        <button className="btn" onClick={addTable}>
          Add table
        </button>
      </PageHead>
      {err && (
        <div className="err" style={{ marginBottom: 12 }}>
          {err}
        </div>
      )}
      {problems.length > 0 && (
        <div className="probs" style={{ marginBottom: 12 }}>
          <b>Fix these before your changes can save:</b>
          <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
            {problems.slice(0, 6).map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          ['diagram', 'Diagram'],
          ['tables', 'Tables & columns'],
          ['data', 'Sample data'],
          ['sql', 'SQL sandbox'],
          ['notes', 'Design notes'],
        ]}
      />
      {tab === 'diagram' && (
        <div className="grid split">
          <Card>
            <div className="row" style={{ marginBottom: 10 }}>
              <b>Drag tables to arrange them. Click one to inspect it.</b>
              <span className="sp" />
              <span className="note">N = many side · 1 = one side</span>
            </div>
            {names.length ? (
              <Erd tables={T} selected={sel} onSelect={setSel} onMove={onMove} />
            ) : (
              <Empty title="No tables yet">Press Add table to start.</Empty>
            )}
          </Card>
          <Inspector T={T} sel={sel} rowsTotal={rowsTotal} onEdit={() => setTab('tables')} />
        </div>
      )}
      {tab === 'tables' && (
        <TablesTab
          T={T}
          sel={sel && T[sel] ? sel : names[0]}
          setSel={setSel}
          renameTable={renameTable}
          dropTable={dropTable}
          setCol={setCol}
          addCol={addCol}
          dropCol={dropCol}
          moveCol={moveCol}
          addTable={addTable}
        />
      )}
      {tab === 'data' && (
        <DataTab T={T} sel={sel && T[sel] ? sel : names[0]} setSel={setSel} setTable={setTable} />
      )}
      {tab === 'sql' && (
        <SqlTab
          schemaId={initial.id}
          doc={doc}
          problems={problems}
          queries={queries}
          setQueries={setQueries}
          runs={runs}
          setRuns={setRuns}
        />
      )}
      {tab === 'notes' && (
        <Card
          title="Design notes"
          sub="Record why tables are split the way they are. These save with the schema."
        >
          <label className="f">Short description</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            style={{ marginBottom: 14 }}
          />
          <div className="grid g2">
            {notes.map((n, i) => (
              <div key={i} className="kpi">
                <input
                  value={n[0]}
                  onChange={(e) =>
                    setNotes(notes.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))
                  }
                  style={{ fontWeight: 700, marginBottom: 6 }}
                  aria-label="Note title"
                />
                <textarea
                  value={n[1]}
                  onChange={(e) =>
                    setNotes(notes.map((x, j) => (j === i ? [x[0], e.target.value] : x)))
                  }
                  rows={4}
                  aria-label="Note text"
                />
                <button
                  className="btn sm ghost"
                  style={{ marginTop: 6 }}
                  onClick={() => setNotes(notes.filter((_, j) => j !== i))}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <button
            className="btn ghost"
            style={{ marginTop: 12 }}
            onClick={() => setNotes([...notes, ['New design decision', '']])}
          >
            Add a note
          </button>
        </Card>
      )}
      <div className="row" style={{ marginTop: 16 }}>
        <Link className="note" href="/">
          ← All schemas
        </Link>
        <span className="sp" />
        <button
          className="btn sm ghost"
          style={{ color: 'var(--bad)' }}
          onClick={() => setConfirmDel(true)}
        >
          Delete schema
        </button>
      </div>
      <Modal open={confirmDel} onClose={() => setConfirmDel(false)} title="Delete this schema?">
        <p>
          This removes “{name}”, its {queries.length} saved queries and its run history. It can't be
          undone.
        </p>
        <div className="btns">
          <button className="btn" style={{ background: 'var(--bad)' }} onClick={del}>
            Delete
          </button>
          <button className="btn ghost" onClick={() => setConfirmDel(false)}>
            Cancel
          </button>
        </div>
      </Modal>
    </>
  );
}
