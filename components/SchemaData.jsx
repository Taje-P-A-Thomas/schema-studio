'use client';
// Schema Studio: the Data tab (sample rows for each table).
import { useState } from 'react';
import { Card, Empty, Modal } from '@pillar/core/ui';
import { toCSV, download } from '@pillar/core/fmt';
import { isPk, isFk } from '@/lib/sqlgen';
import { TablePicker } from './SchemaTables';

/** @typedef {import('@/lib/types').Column} Column */
/** @typedef {import('@/lib/types').Cell} Cell */
/**
 * @param {{ T: Record<string, import('@/lib/types').Table>, sel: string | null | undefined,
 *   setSel: (n: string) => void, setTable: import('@/lib/types').TableEdits['setTable'] }} props
 */
export function DataTab({ T, sel, setSel, setTable }) {
  const [paste, setPaste] = useState(false);
  const [csv, setCsv] = useState('');
  if (!sel)
    return (
      <Card>
        <Empty title="No tables yet">Add a table first.</Empty>
      </Card>
    );
  const t = T[sel];
  const num = (/** @type {Column} */ c) => /INT|SERIAL|DECIMAL|NUMERIC|REAL|DOUBLE/i.test(c.type);
  /** A typed value as the column's kind: number, true/false or text (empty is null). */
  /** @param {Column} c @param {string} v @returns {Cell} */
  const coerce = (c, v) =>
    v === ''
      ? null
      : num(c) && !Number.isNaN(Number(v))
        ? Number(v)
        : /BOOL/i.test(c.type)
          ? /^(t|true|1|yes)$/i.test(v)
          : v;
  /** @param {number} r @param {number} i @param {string} v */
  const setCell = (r, i, v) =>
    setTable(sel, (x) => ({
      ...x,
      rows: x.rows.map((row, j) =>
        j === r ? row.map((c, k) => (k === i ? coerce(x.cols[i], v) : c)) : row,
      ),
    }));
  function importCsv() {
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    /** @param {string} l @returns {string[]} */
    const parse = (l) => {
      /** @type {string[]} */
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
    // The import dialog belongs to the selected table.
    setTable(/** @type {string} */ (sel), (x) => ({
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
