'use client';
import { useRef, useState } from 'react';
import { isPk, isFk } from '@/lib/sqlgen';

export const BW = 230,
  HH = 28,
  RH = 20;
/** @typedef {import('@/lib/types').Table} Table */
/** @param {Table} t */
const box = (t) => ({ x: t.x, y: t.y, w: BW, h: HH + t.cols.length * RH + 6 });
/**
 * Every foreign key between tables that exist.
 * @param {Record<string, Table>} tables
 * @returns {{ from: string, to: string, col: string }[]}
 */
export function rels(tables) {
  /** @type {{ from: string, to: string, col: string }[]} */
  const r = [];
  Object.entries(tables).forEach(([n, t]) =>
    t.cols.forEach((c) => {
      if (isFk(c) && tables[c.ref]) r.push({ from: n, to: c.ref, col: c.name });
    }),
  );
  return r;
}
/** @typedef {{ x: number, y: number, w: number, h: number }} Box */
/** @param {Box} A @param {Box} B */
function link(A, B) {
  const ac = [A.x + A.w / 2, A.y + A.h / 2],
    bc = [B.x + B.w / 2, B.y + B.h / 2];
  /** @type {number[]} */
  let p1, p2;
  let horiz;
  if (Math.abs(ac[0] - bc[0]) > BW * 0.9) {
    horiz = true;
    p1 = [ac[0] < bc[0] ? A.x + A.w : A.x, ac[1]];
    p2 = [ac[0] < bc[0] ? B.x : B.x + B.w, bc[1]];
  } else {
    horiz = false;
    p1 = [ac[0], ac[1] < bc[1] ? A.y + A.h : A.y];
    p2 = [bc[0], ac[1] < bc[1] ? B.y : B.y + B.h];
  }
  const m = horiz
    ? `C${(p1[0] + p2[0]) / 2},${p1[1]} ${(p1[0] + p2[0]) / 2},${p2[1]}`
    : `C${p1[0]},${(p1[1] + p2[1]) / 2} ${p2[0]},${(p1[1] + p2[1]) / 2}`;
  return { d: `M${p1[0]},${p1[1]}${m} ${p2[0]},${p2[1]}`, p1, p2, horiz };
}

// Interactive diagram. Tables can be dragged; positions are reported through onMove.
/** @param {{ tables: Record<string, Table>, selected?: string | null, onSelect?: (name: string | null) => void,
 *   onMove?: (name: string, x: number, y: number) => void, readOnly?: boolean }} props
 *   onSelect gets null when the empty canvas is clicked */
export default function Erd({ tables, selected, onSelect, onMove, readOnly }) {
  const svg = useRef(/** @type {SVGSVGElement | null} */ (null));
  const [drag, setDrag] = useState(
    /** @type {{ n: string, dx: number, dy: number } | null} */ (null),
  );
  const [fit, setFit] = useState(true);
  const frozen = useRef(/** @type {Box | null} */ (null));
  const names = Object.keys(tables);
  // The canvas always covers every table. "Fit" scales the whole diagram to the card's width;
  // "Actual size" keeps text full size and scrolls. While a table is dragged the frame holds still.
  const PAD = 30;
  const minX = Math.min(...names.map((n) => tables[n].x)),
    minY = Math.min(...names.map((n) => tables[n].y));
  const maxX = Math.max(...names.map((n) => tables[n].x + BW)),
    maxY = Math.max(...names.map((n) => box(tables[n]).y + box(tables[n]).h));
  const live = fit
    ? {
        x: Math.max(0, minX - PAD),
        y: Math.max(0, minY - PAD),
        w: Math.max(480, maxX + PAD - Math.max(0, minX - PAD)),
        h: Math.max(240, maxY + PAD - Math.max(0, minY - PAD)),
      }
    : { x: 0, y: 0, w: Math.max(900, maxX + 40), h: Math.max(420, maxY + 40) };
  const vb = drag && frozen.current ? frozen.current : live;
  const W = vb.w,
    H = vb.h;
  const rs = rels(tables);
  const related = new Set();
  if (selected)
    rs.forEach((r) => {
      if (r.from === selected) related.add(r.to);
      if (r.to === selected) related.add(r.from);
    });
  const pt = (/** @type {import('react').PointerEvent} */ e) => {
    const r = /** @type {SVGSVGElement} */ (svg.current).getBoundingClientRect();
    return [
      vb.x + (e.clientX - r.left) * (W / r.width),
      vb.y + (e.clientY - r.top) * (H / r.height),
    ];
  };
  /** @param {import('react').PointerEvent<Element>} e @param {string} n */
  function down(e, n) {
    onSelect?.(n);
    if (readOnly) return;
    const [x, y] = pt(e);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    frozen.current = vb;
    setDrag({ n, dx: x - tables[n].x, dy: y - tables[n].y });
  }
  /** @param {import('react').PointerEvent} e */
  function move(e) {
    if (!drag) return;
    const [x, y] = pt(e);
    onMove?.(
      drag.n,
      Math.max(0, Math.round((x - drag.dx) / 10) * 10),
      Math.max(0, Math.round((y - drag.dy) / 10) * 10),
    );
  }
  return (
    <>
      <div className="erd-tools">
        <div className="seg" role="group" aria-label="Diagram size">
          <button
            type="button"
            aria-pressed={fit}
            className={fit ? 'on' : ''}
            onClick={() => setFit(true)}
          >
            Fit to width
          </button>
          <button
            type="button"
            aria-pressed={!fit}
            className={!fit ? 'on' : ''}
            onClick={() => setFit(false)}
          >
            Actual size
          </button>
        </div>
        {!fit && <span className="note">Scroll the canvas to see every table.</span>}
      </div>
      <div className={'erd-wrap' + (fit ? ' fit' : '')}>
        <svg
          ref={svg}
          viewBox={`${vb.x} ${vb.y} ${W} ${H}`}
          width={fit ? '100%' : W}
          height={fit ? undefined : H}
          preserveAspectRatio="xMinYMin meet"
          onPointerMove={move}
          onPointerUp={() => {
            setDrag(null);
            frozen.current = null;
          }}
          onPointerLeave={() => {
            setDrag(null);
            frozen.current = null;
          }}
          onClick={(e) => e.target === svg.current && onSelect?.(null)}
          role="img"
          aria-label="Entity relationship diagram"
        >
          {rs.map((r, i) => {
            const L = link(box(tables[r.from]), box(tables[r.to]));
            const on = selected && (r.from === selected || r.to === selected);
            const off = (/** @type {number[]} */ p, /** @type {number} */ s) =>
              L.horiz ? [p[0] + s, p[1] - 6] : [p[0] + 6, p[1] + s];
            const a = off(
              L.p1,
              L.horiz ? (L.p1[0] < L.p2[0] ? 8 : -14) : L.p1[1] < L.p2[1] ? 14 : -6,
            );
            const b = off(
              L.p2,
              L.horiz ? (L.p1[0] < L.p2[0] ? -14 : 8) : L.p1[1] < L.p2[1] ? -6 : 14,
            );
            return (
              <g key={i}>
                <path className={'rel' + (on ? ' on' : '')} d={L.d}>
                  <title>{`${r.from}.${r.col} → ${r.to}`}</title>
                </path>
                <text className="card-l" x={a[0]} y={a[1]}>
                  N
                </text>
                <text className="card-l" x={b[0]} y={b[1]}>
                  1
                </text>
              </g>
            );
          })}
          {names.map((n) => {
            const t = tables[n];
            const B = box(t);
            const cls =
              'tb' +
              (selected === n ? ' on' : '') +
              (selected && selected !== n && !related.has(n) ? ' dim' : '') +
              (drag?.n === n ? ' drag' : '');
            return (
              <g
                key={n}
                className={cls}
                transform={`translate(${t.x},${t.y})`}
                onPointerDown={(e) => down(e, n)}
              >
                <rect className="b" width={B.w} height={B.h} rx="8" />
                <rect className="h" width={B.w} height={HH} rx="8" />
                <rect className="h" y={HH - 8} width={B.w} height="8" />
                <text className="hd" x="10" y="19">
                  {n}
                </text>
                {t.cols.map((c, i) => (
                  <g key={c.name + i} transform={`translate(0,${HH + 4 + i * RH})`}>
                    {isPk(c) && (
                      <text className="k" x="8" y="14" style={{ fill: '#b45309' }}>
                        PK
                      </text>
                    )}
                    {isFk(c) && (
                      <text
                        className="k"
                        x={isPk(c) ? 24 : 8}
                        y="14"
                        style={{ fill: 'var(--brand)' }}
                      >
                        FK
                      </text>
                    )}
                    <text x="44" y="14" style={{ fontWeight: isPk(c) ? 700 : 400 }}>
                      {c.name}
                    </text>
                    <text
                      x={B.w - 8}
                      y="14"
                      textAnchor="end"
                      style={{ fill: 'var(--ink-3)', fontSize: 11 }}
                    >
                      {c.type.toLowerCase()}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </>
  );
}
