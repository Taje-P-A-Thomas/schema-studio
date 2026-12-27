'use client';
// Schema Studio: the Tables tab (column editor) and the side inspector.
import { useEffect, useState } from 'react';
import { Card, Kpi, Empty } from '@pillar/core/ui';
import { TYPES, ddlFor, pkOf, NAME_RE } from '@/lib/sqlgen';
import { rels } from './Erd';

/** @typedef {import('@/lib/types').TableEdits} TableEdits */
/**
 * @param {{ T: Record<string, import('@/lib/types').Table>, sel: string | null, rowsTotal: number, onEdit: () => void }} props
 */
export function Inspector({ T, sel, rowsTotal, onEdit }) {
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

/**
 * @param {{ T: Record<string, import('@/lib/types').Table>, sel: string | null | undefined, setSel: (n: string) => void,
 *   extra?: import('react').ReactNode }} props
 */
export function TablePicker({ T, sel, setSel, extra }) {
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

/**
 * @param {Omit<TableEdits, 'setTable'> & { T: Record<string, import('@/lib/types').Table>, sel: string | null | undefined,
 *   setSel: (n: string) => void }} props
 */
export function TablesTab({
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

/**
 * @param {Pick<TableEdits, 'setCol' | 'dropCol' | 'moveCol'> & { c: import('@/lib/types').Column, i: number,
 *   n: string, last: boolean, others: string[] }} props
 */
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
