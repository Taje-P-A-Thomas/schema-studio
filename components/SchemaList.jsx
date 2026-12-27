'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHead, Card, Empty, Modal, Seg } from '@pillar/core/ui';
import { api, F } from '@pillar/core/fmt';
import { useDateFormat } from '@pillar/core/date-format';

/** @param {{ schemas: import('@/lib/types').SchemaSummary[] }} props */
export default function SchemaList({ schemas }) {
  const df = useDateFormat();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', template: '', description: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  /** @param {import('react').FormEvent} e */
  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await api('/api/schemas', { body: f });
      router.push(`/schemas/${r.id}`);
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
      setBusy(false);
    }
  }
  return (
    <>
      <PageHead
        title="Your schemas"
        sub="Each schema is a database design with its own diagram, sample rows and saved queries."
      >
        <button className="btn" onClick={() => setOpen(true)}>
          New schema
        </button>
      </PageHead>
      {schemas.length ? (
        <div className="grid g3">
          {schemas.map((s) => (
            <Link key={s.id} href={`/schemas/${s.id}`} className="card schema-card">
              <h2>{s.name}</h2>
              <p className="sub" style={{ minHeight: 38 }}>
                {s.description || 'No description yet.'}
              </p>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className="tag">{s.tables} tables</span>
                <span className="tag">{s.fks} foreign keys</span>
                <span className="tag">{s.rows} rows</span>
                <span className="tag">{s.n_queries} queries</span>
              </div>
              <p className="note" style={{ marginTop: 10, marginBottom: 0 }}>
                Edited {F.d(s.updated_at, df)}
                {s.last_run ? ` · last query ${F.dt(s.last_run, df)}` : ''}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <Empty title="No schemas yet">
            Start from a blank design or one of the worked examples.{' '}
            <div style={{ marginTop: 12 }}>
              <button className="btn" onClick={() => setOpen(true)}>
                New schema
              </button>
            </div>
          </Empty>
        </Card>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New schema">
        <form className="stack" onSubmit={create}>
          <label className="f">Start from</label>
          <Seg
            value={f.template}
            onChange={(v) =>
              setF({
                ...f,
                template: v,
                name:
                  f.name ||
                  (v === 'uni' ? 'University registrar' : v === 'auto' ? 'Auto parts store' : ''),
              })
            }
            options={[
              ['', 'Blank'],
              ['uni', 'University registrar'],
              ['auto', 'Auto parts (RHD/LHD)'],
            ]}
          />
          <label className="f">Name</label>
          <input
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            required
            maxLength={100}
            autoFocus
          />
          {!f.template && (
            <>
              <label className="f">Description (optional)</label>
              <input
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                maxLength={300}
              />
            </>
          )}
          {err && <div className="err">{err}</div>}
          <div className="btns">
            <button className="btn" disabled={busy}>
              {busy ? 'Creating…' : 'Create'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
