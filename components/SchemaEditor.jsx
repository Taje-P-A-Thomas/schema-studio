'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageHead, Card, Kpi, Tabs, Empty, Modal, useAutosave, SaveState } from '@pillar/core/ui';
import { api, toCSV, download, F } from '@pillar/core/fmt';
import { TYPES, validate, ddlFor, exportDDL, isPk, isFk, pkOf, NAME_RE } from '@/lib/sqlgen';
import Erd, { rels } from './Erd';
import { buildDb, runSql } from './sandbox';

const blankCol = () => ({ name: 'new_column', type: 'VARCHAR(40)', key: '', ref: '' });
const cellOut = (v) =>
  v === null ? 'NULL' : typeof v === 'object' ? JSON.stringify(v) : String(v);

export default function SchemaEditor({ initial }) {
  const router = useRouter();
  const [tab, setTab] = useState('diagram');
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [doc, setDoc] = useState(initial.doc);
  const [notes, setNotes] = useState(initial.notes || []);
  const [sel, setSel] = useState(null);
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
  const setTable = (n, fn) => setDoc((d) => ({ tables: { ...d.tables, [n]: fn(d.tables[n]) } }));
  const onMove = useCallback((n, x, y) => setTable(n, (t) => ({ ...t, x, y })), []);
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
  function renameTable(old, nu) {
    if (!nu || nu === old || T[nu]) return;
    setDoc((d) => {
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
  function dropTable(n) {
    setDoc((d) => {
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
  const setCol = (n, i, patch) =>
    setTable(n, (t) => ({ ...t, cols: t.cols.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  const addCol = (n) =>
    setTable(n, (t) => ({
      ...t,
      cols: [...t.cols, blankCol()],
      rows: t.rows.map((r) => [...r, null]),
    }));
  const dropCol = (n, i) =>
    setTable(n, (t) => ({
      ...t,
      cols: t.cols.filter((_, j) => j !== i),
      rows: t.rows.map((r) => r.filter((_, j) => j !== i)),
    }));
  const moveCol = (n, i, d) =>
    setTable(n, (t) => {
      const j = i + d;
      if (j < 0 || j >= t.cols.length) return t;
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
      setErr(e.message);
    }
  }
  async function dup() {
    try {
      const r = await api(`/api/schemas/${initial.id}/duplicate`, { body: {} });
      router.push(`/schemas/${r.id}`);
    } catch (e) {
      setErr(e.message);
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

function Inspector({ T, sel, rowsTotal, onEdit }) {
  const rs = rels(T);
  if (!sel || !T[sel])
    return (
      <Card title="Inspector" sub="Click a table in the diagram.">
        <div className="grid g2">
          <Kpi label="Tables" value={Object.keys(T).length} />
          <Kpi label="Foreign keys" value={rs.length} />
          <Kpi label="Sample rows" value={rowsTotal} />
          <Kpi
            label="Junction tables"
            value={
              Object.values(T).filter((t) => t.cols.filter((c) => c.key === 'pkfk').length >= 2)
                .length
            }
          />
        </div>
      </Card>
    );
  const t = T[sel];
  const out = rs.filter((r) => r.from === sel),
    inc = rs.filter((r) => r.to === sel);
  const pk = pkOf(t);
  return (
    <Card
      title={sel}
      right={
        <button className="btn sm ghost" onClick={onEdit}>
          Edit
        </button>
      }
    >
      <p className="sub" style={{ marginTop: 0 }}>
        {pk.length > 1
          ? `Composite primary key (${pk.join(', ')}). This table links ${out.map((r) => r.to).join(' and ')}.`
          : pk.length
            ? `Primary key: ${pk[0]}.`
            : 'No primary key yet.'}{' '}
        {t.rows?.length || 0} sample rows.
      </p>
      {out.length > 0 && (
        <>
          <h3>References</h3>
          <ul style={{ margin: '4px 0 10px 18px', padding: 0, fontSize: 13 }}>
            {out.map((r) => (
              <li key={r.col}>
                <b>{r.col}</b> → {r.to}
              </li>
            ))}
          </ul>
        </>
      )}
      {inc.length > 0 && (
        <>
          <h3>Referenced by</h3>
          <ul style={{ margin: '4px 0 10px 18px', padding: 0, fontSize: 13 }}>
            {inc.map((r) => (
              <li key={r.from + r.col}>
                {r.from}.{r.col}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>DDL</h3>
      <pre className="code" style={{ fontSize: 11.5, whiteSpace: 'pre-wrap' }}>
        {ddlFor(sel, t, T)}
      </pre>
    </Card>
  );
}

function TablePicker({ T, sel, setSel, extra }) {
  return (
    <div className="row" style={{ marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
      <select
        value={sel || ''}
        onChange={(e) => setSel(e.target.value)}
        style={{ width: 'auto', minWidth: 220 }}
        aria-label="Table"
      >
        {Object.keys(T).map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      <span className="sp" />
      {extra}
    </div>
  );
}

function TablesTab({
  T,
  sel,
  setSel,
  renameTable,
  dropTable,
  setCol,
  addCol,
  dropCol,
  moveCol,
  addTable,
}) {
  const [nm, setNm] = useState(sel || '');
  useEffect(() => setNm(sel || ''), [sel]);
  if (!sel)
    return (
      <Card>
        <Empty title="No tables yet">
          <button className="btn" onClick={addTable}>
            Add table
          </button>
        </Empty>
      </Card>
    );
  const t = T[sel];
  const others = Object.keys(T).filter((n) => n !== sel);
  return (
    <Card>
      <TablePicker
        T={T}
        sel={sel}
        setSel={setSel}
        extra={
          <button
            className="btn sm ghost"
            style={{ color: 'var(--bad)' }}
            onClick={() => dropTable(sel)}
          >
            Delete table
          </button>
        }
      />
      <label className="f">Table name</label>
      <div className="row" style={{ gap: 8, marginBottom: 14 }}>
        <input
          value={nm}
          onChange={(e) => setNm(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
          onBlur={() => (NAME_RE.test(nm) && !T[nm] ? renameTable(sel, nm) : setNm(sel))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          style={{ maxWidth: 320 }}
        />
      </div>
      <div className="colgrid">
        <div className="h">Column</div>
        <div className="h">Type</div>
        <div className="h">Key</div>
        <div className="h">References</div>
        <div className="h">Not null</div>
        <div className="h">Unique</div>
        <div className="h">Check</div>
        <div className="h"></div>
        {t.cols.map((c, i) => (
          <ColRow
            key={i}
            c={c}
            i={i}
            n={sel}
            last={i === t.cols.length - 1}
            others={others}
            setCol={setCol}
            dropCol={dropCol}
            moveCol={moveCol}
          />
        ))}
      </div>
      <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => addCol(sel)}>
        Add column
      </button>
      <p className="note" style={{ marginTop: 12 }}>
        A key of PK + FK makes the column part of a composite primary key and a foreign key, which
        is how junction tables (like ENROLLMENT or FITMENT) resolve many-to-many links. Checks
        accept forms like <code>IN ('RHD','LHD')</code> or <code>&gt;= 0</code>.
      </p>
    </Card>
  );
}
function ColRow({ c, i, n, last, others, setCol, dropCol, moveCol }) {
  const fk = c.key === 'fk' || c.key === 'pkfk';
  return (
    <>
      <div className="row" style={{ gap: 4 }}>
        <input
          value={c.name}
          onChange={(e) => setCol(n, i, { name: e.target.value.replace(/[^A-Za-z0-9_]/g, '_') })}
          aria-label="Column name"
        />
      </div>
      <input
        list="types"
        value={c.type}
        onChange={(e) => setCol(n, i, { type: e.target.value.toUpperCase() })}
        aria-label="Type"
      />
      <select
        value={c.key}
        onChange={(e) =>
          setCol(n, i, {
            key: e.target.value,
            ref: e.target.value.includes('fk') ? c.ref || others[0] || '' : '',
          })
        }
        aria-label="Key"
      >
        <option value="">None</option>
        <option value="pk">PK</option>
        <option value="fk">FK</option>
        <option value="pkfk">PK + FK</option>
      </select>
      <select
        value={c.ref}
        disabled={!fk}
        onChange={(e) => setCol(n, i, { ref: e.target.value })}
        aria-label="References"
      >
        <option value="">{fk ? 'Choose a table' : '–'}</option>
        {others.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <input
        type="checkbox"
        checked={!!c.notNull}
        disabled={c.key.includes('pk')}
        onChange={(e) => setCol(n, i, { notNull: e.target.checked })}
        aria-label="Not null"
      />
      <input
        type="checkbox"
        checked={!!c.unique}
        disabled={c.key.includes('pk')}
        onChange={(e) => setCol(n, i, { unique: e.target.checked })}
        aria-label="Unique"
      />
      <input
        value={c.check || ''}
        placeholder="optional"
        onChange={(e) => setCol(n, i, { check: e.target.value })}
        aria-label="Check"
      />
      <div className="row" style={{ gap: 2 }}>
        <button
          className="btn sm ghost"
          title="Move up"
          onClick={() => moveCol(n, i, -1)}
          disabled={i === 0}
        >
          ↑
        </button>
        <button className="btn sm ghost" title="Remove column" onClick={() => dropCol(n, i)}>
          ✕
        </button>
      </div>
      {i === 0 && (
        <datalist id="types">
          {TYPES.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      )}
    </>
  );
}

function DataTab({ T, sel, setSel, setTable }) {
  const [paste, setPaste] = useState(false);
  const [csv, setCsv] = useState('');
  if (!sel)
    return (
      <Card>
        <Empty title="No tables yet">Add a table first.</Empty>
      </Card>
    );
  const t = T[sel];
  const num = (c) => /INT|SERIAL|DECIMAL|NUMERIC|REAL|DOUBLE/i.test(c.type);
  const coerce = (c, v) =>
    v === ''
      ? null
      : num(c) && !Number.isNaN(Number(v))
        ? Number(v)
        : /BOOL/i.test(c.type)
          ? /^(t|true|1|yes)$/i.test(v)
          : v;
  const setCell = (r, i, v) =>
    setTable(sel, (x) => ({
      ...x,
      rows: x.rows.map((row, j) =>
        j === r ? row.map((c, k) => (k === i ? coerce(x.cols[i], v) : c)) : row,
      ),
    }));
  function importCsv() {
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    const parse = (l) => {
      const out = [];
      let cur = '',
        q = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (q) {
          if (ch === '"' && l[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === ',') {
          out.push(cur);
          cur = '';
        } else cur += ch;
      }
      out.push(cur);
      return out;
    };
    let rows = lines.map(parse);
    if (
      rows[0] &&
      rows[0].every((h, i) => h.trim().toLowerCase() === t.cols[i]?.name.toLowerCase())
    )
      rows = rows.slice(1);
    setTable(sel, (x) => ({
      ...x,
      rows: [
        ...x.rows,
        ...rows
          .slice(0, 500 - x.rows.length)
          .map((r) => x.cols.map((c, i) => coerce(c, (r[i] ?? '').trim()))),
      ],
    }));
    setPaste(false);
    setCsv('');
  }
  return (
    <Card>
      <TablePicker
        T={T}
        sel={sel}
        setSel={setSel}
        extra={
          <>
            <span className="note">{t.rows.length} rows (500 max)</span>
            <button className="btn sm ghost" onClick={() => setPaste(true)}>
              Paste CSV
            </button>
            <button
              className="btn sm ghost"
              onClick={() =>
                download(
                  `${sel.toLowerCase()}.csv`,
                  toCSV([t.cols.map((c) => c.name), ...t.rows]),
                  'text/csv',
                )
              }
            >
              Download CSV
            </button>
            <button
              className="btn sm"
              onClick={() =>
                setTable(sel, (x) => ({ ...x, rows: [...x.rows, x.cols.map(() => null)] }))
              }
              disabled={t.rows.length >= 500}
            >
              Add row
            </button>
          </>
        }
      />
      <div className="tbl-wrap" style={{ maxHeight: 520 }}>
        <table className="t grid-ed">
          <thead>
            <tr>
              {t.cols.map((c) => (
                <th key={c.name}>
                  {c.name}
                  <div className="note" style={{ fontWeight: 400 }}>
                    {c.type.toLowerCase()}
                    {isPk(c) ? ' · PK' : ''}
                    {isFk(c) ? ' · FK' : ''}
                  </div>
                </th>
              ))}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, j) => (
              <tr key={j}>
                {t.cols.map((c, i) => (
                  <td key={i}>
                    <input
                      value={r[i] == null ? '' : String(r[i])}
                      placeholder="NULL"
                      onChange={(e) => setCell(j, i, e.target.value)}
                      aria-label={`${c.name} row ${j + 1}`}
                    />
                  </td>
                ))}
                <td>
                  <button
                    className="btn sm ghost"
                    aria-label="Delete row"
                    onClick={() =>
                      setTable(sel, (x) => ({ ...x, rows: x.rows.filter((_, k) => k !== j) }))
                    }
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!t.rows.length && <Empty title="No rows">Add rows one at a time or paste CSV.</Empty>}
      <Modal open={paste} onClose={() => setPaste(false)} title={`Paste CSV into ${sel}`}>
        <p className="sub">
          Columns in this order: {t.cols.map((c) => c.name).join(', ')}. A matching header row is
          skipped.
        </p>
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={10}
          style={{ fontFamily: 'monospace', fontSize: 12 }}
        />
        <div className="btns" style={{ marginTop: 10 }}>
          <button className="btn" onClick={importCsv} disabled={!csv.trim()}>
            Add rows
          </button>
          <button className="btn ghost" onClick={() => setPaste(false)}>
            Cancel
          </button>
        </div>
      </Modal>
    </Card>
  );
}

function SqlTab({ schemaId, doc, problems, queries, setQueries, runs, setRuns }) {
  const [cur, setCur] = useState(queries[0] || null);
  const [sql, setSql] = useState(queries[0]?.sql || 'SELECT 1;');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [warn, setWarn] = useState([]);
  const [saveAs, setSaveAs] = useState(null);
  const box = useRef({ db: null, key: '' });
  const key = JSON.stringify(doc);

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
      msg = e.message;
      setError(e.message);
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
    try {
      const r = await api(`/api/queries/${cur.id}`, { method: 'PATCH', body: { sql } });
      setQueries((qs) => qs.map((q) => (q.id === cur.id ? r.query : q)));
      setCur(r.query);
    } catch (e) {
      setError(e.message);
    }
  }
  async function create(e) {
    e.preventDefault();
    try {
      const r = await api(`/api/schemas/${schemaId}/queries`, { body: { ...saveAs, sql } });
      setQueries((qs) => [r.query, ...qs]);
      setCur(r.query);
      setSaveAs(null);
    } catch (e) {
      setError(e.message);
    }
  }
  async function remove(q) {
    try {
      await api(`/api/queries/${q.id}`, { method: 'DELETE', body: {} });
      setQueries((qs) => qs.filter((x) => x.id !== q.id));
      if (cur?.id === q.id) setCur(null);
    } catch (e) {
      setError(e.message);
    }
  }
  async function pin(q) {
    try {
      const r = await api(`/api/queries/${q.id}`, { method: 'PATCH', body: { pinned: !q.pinned } });
      setQueries((qs) =>
        qs.map((x) => (x.id === q.id ? r.query : x)).sort((a, b) => b.pinned - a.pinned),
      );
    } catch (e) {
      setError(e.message);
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
              const s = e.target.selectionStart;
              setSql(sql.slice(0, s) + '  ' + sql.slice(e.target.selectionEnd));
              requestAnimationFrame(() => {
                e.target.selectionStart = e.target.selectionEnd = s + 2;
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
