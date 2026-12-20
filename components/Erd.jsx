'use client';
import { useRef, useState } from 'react';
import { isPk, isFk } from '@/lib/sqlgen';

export const BW = 230, HH = 28, RH = 20;
const box = (t) => ({ x: t.x, y: t.y, w: BW, h: HH + t.cols.length * RH + 6 });
export function rels(tables) {
  const r = [];
  Object.entries(tables).forEach(([n, t]) => t.cols.forEach((c) => { if (isFk(c) && tables[c.ref]) r.push({ from: n, to: c.ref, col: c.name }); }));
  return r;
}
function link(A, B) {
  const ac = [A.x + A.w / 2, A.y + A.h / 2], bc = [B.x + B.w / 2, B.y + B.h / 2];
  let p1, p2, horiz;
  if (Math.abs(ac[0] - bc[0]) > BW * 0.9) { horiz = true; p1 = [ac[0] < bc[0] ? A.x + A.w : A.x, ac[1]]; p2 = [ac[0] < bc[0] ? B.x : B.x + B.w, bc[1]]; }
  else { horiz = false; p1 = [ac[0], ac[1] < bc[1] ? A.y + A.h : A.y]; p2 = [bc[0], ac[1] < bc[1] ? B.y : B.y + B.h]; }
  const m = horiz ? `C${(p1[0] + p2[0]) / 2},${p1[1]} ${(p1[0] + p2[0]) / 2},${p2[1]}` : `C${p1[0]},${(p1[1] + p2[1]) / 2} ${p2[0]},${(p1[1] + p2[1]) / 2}`;
  return { d: `M${p1[0]},${p1[1]}${m} ${p2[0]},${p2[1]}`, p1, p2, horiz };
}

// Interactive diagram. Tables can be dragged; positions are reported through onMove.
export default function Erd({ tables, selected, onSelect, onMove, readOnly }) {
  const svg = useRef(null);
  const [drag, setDrag] = useState(null);
  const names = Object.keys(tables);
  const W = Math.max(900, ...names.map((n) => tables[n].x + BW + 40));
  const H = Math.max(420, ...names.map((n) => box(tables[n]).y + box(tables[n]).h + 40));
  const rs = rels(tables);
  const related = new Set();
  if (selected) rs.forEach((r) => { if (r.from === selected) related.add(r.to); if (r.to === selected) related.add(r.from); });
  const pt = (e) => { const r = svg.current.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
  function down(e, n) {
    onSelect?.(n);
    if (readOnly) return;
    const [x, y] = pt(e);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ n, dx: x - tables[n].x, dy: y - tables[n].y });
  }
  function move(e) {
    if (!drag) return;
    const [x, y] = pt(e);
    onMove?.(drag.n, Math.max(0, Math.round((x - drag.dx) / 10) * 10), Math.max(0, Math.round((y - drag.dy) / 10) * 10));
  }
  return (
    <div className="erd-wrap">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerLeave={() => setDrag(null)} onClick={(e) => e.target === svg.current && onSelect?.(null)} role="img" aria-label="Entity relationship diagram">
        {rs.map((r, i) => {
          const L = link(box(tables[r.from]), box(tables[r.to])); const on = selected && (r.from === selected || r.to === selected);
          const off = (p, s) => (L.horiz ? [p[0] + s, p[1] - 6] : [p[0] + 6, p[1] + s]);
          const a = off(L.p1, L.horiz ? (L.p1[0] < L.p2[0] ? 8 : -14) : (L.p1[1] < L.p2[1] ? 14 : -6));
          const b = off(L.p2, L.horiz ? (L.p1[0] < L.p2[0] ? -14 : 8) : (L.p1[1] < L.p2[1] ? -6 : 14));
          return <g key={i}><path className={'rel' + (on ? ' on' : '')} d={L.d}><title>{`${r.from}.${r.col} → ${r.to}`}</title></path><text className="card-l" x={a[0]} y={a[1]}>N</text><text className="card-l" x={b[0]} y={b[1]}>1</text></g>;
        })}
        {names.map((n) => {
          const t = tables[n]; const B = box(t);
          const cls = 'tb' + (selected === n ? ' on' : '') + (selected && selected !== n && !related.has(n) ? ' dim' : '') + (drag?.n === n ? ' drag' : '');
          return (
            <g key={n} className={cls} transform={`translate(${t.x},${t.y})`} onPointerDown={(e) => down(e, n)}>
              <rect className="b" width={B.w} height={B.h} rx="8" />
              <rect className="h" width={B.w} height={HH} rx="8" /><rect className="h" y={HH - 8} width={B.w} height="8" />
              <text className="hd" x="10" y="19">{n}</text>
              {t.cols.map((c, i) => (
                <g key={c.name + i} transform={`translate(0,${HH + 4 + i * RH})`}>
                  {isPk(c) && <text className="k" x="8" y="14" style={{ fill: '#b45309' }}>PK</text>}
                  {isFk(c) && <text className="k" x={isPk(c) ? 24 : 8} y="14" style={{ fill: 'var(--brand)' }}>FK</text>}
                  <text x="44" y="14" style={{ fontWeight: isPk(c) ? 700 : 400 }}>{c.name}</text>
                  <text x={B.w - 8} y="14" textAnchor="end" style={{ fill: 'var(--ink-3)', fontSize: 11 }}>{c.type.toLowerCase()}</text>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
