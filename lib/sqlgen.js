// Turns a schema document into Postgres SQL. Used by the browser sandbox and the server validator.
export const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;
export const TYPES = [
  'INT',
  'BIGINT',
  'SMALLINT',
  'SERIAL',
  'DECIMAL(10,2)',
  'DECIMAL(3,2)',
  'NUMERIC',
  'REAL',
  'BOOLEAN',
  'DATE',
  'TIMESTAMP',
  'TEXT',
  'CHAR(2)',
  'CHAR(7)',
  'VARCHAR(3)',
  'VARCHAR(12)',
  'VARCHAR(16)',
  'VARCHAR(20)',
  'VARCHAR(30)',
  'VARCHAR(40)',
  'VARCHAR(60)',
  'VARCHAR(80)',
  'VARCHAR(100)',
  'UUID',
  'JSONB',
];
const TYPE_NAMES =
  'INT|INTEGER|BIGINT|SMALLINT|SERIAL|BIGSERIAL|REAL|DOUBLE PRECISION|NUMERIC|BOOLEAN|DATE|' +
  'TIMESTAMP|TIMESTAMPTZ|TIME|TEXT|UUID|JSONB';
export const TYPE_RE = new RegExp(
  `^(${TYPE_NAMES}|(DECIMAL|NUMERIC)\\(\\d{1,2},\\d{1,2}\\)|(CHAR|VARCHAR)\\(\\d{1,4}\\))$`,
  'i',
);
const CHECK_RE = /^IN \('[^'\;]{0,40}'(,\s?'[^'\;]{0,40}')*\)$|^(>|>=|<|<=) -?\d{1,12}(\.\d+)?$/;

/** @typedef {import('./types.js').Column} Column */
/** What SQL generation reads from a table (not its place on the diagram). */
/** @typedef {Pick<import('./types.js').Table, 'cols' | 'rows'>} Table */
/** @typedef {{ tables: Record<string, Table> }} Doc */
/** @param {Column} c */
export const isPk = (c) => c.key === 'pk' || c.key === 'pkfk';
/** @param {Column} c */
export const isFk = (c) => (c.key === 'fk' || c.key === 'pkfk') && c.ref;
/** The primary key's column names. @param {Pick<Table, 'cols'> | undefined} t @returns {string[]} */
export const pkOf = (t) => (t?.cols || []).filter(isPk).map((c) => c.name);

// Returns a list of problems; an empty list means the document is safe to turn into SQL.
/**
 * @param {unknown} doc a schema document from the browser, not yet trusted
 * @returns {string[]}
 */
export function validate(doc) {
  /** @type {string[]} */
  const errs = [];
  const tables = /** @type {Record<string, Table> | undefined} */ (
    /** @type {Partial<Doc> | null | undefined} */ (doc)?.tables
  );
  if (!tables || typeof tables !== 'object') return ['The schema has no tables object.'];
  const names = Object.keys(tables);
  if (names.length > 40) errs.push('Keep to 40 tables or fewer.');
  const lower = new Set();
  for (const n of names) {
    const t = tables[n];
    if (!NAME_RE.test(n))
      errs.push(`“${n}” is not a valid table name (letters, digits and _ only).`);
    if (lower.has(n.toLowerCase())) errs.push(`Two tables are called ${n}.`);
    lower.add(n.toLowerCase());
    if (!Array.isArray(t.cols) || !t.cols.length) {
      errs.push(`${n} needs at least one column.`);
      continue;
    }
    if (t.cols.length > 40) errs.push(`${n} has more than 40 columns.`);
    const cn = new Set();
    for (const c of t.cols) {
      if (!NAME_RE.test(c.name || '')) errs.push(`${n}: “${c.name}” is not a valid column name.`);
      if (cn.has(String(c.name).toLowerCase())) errs.push(`${n}: column ${c.name} appears twice.`);
      cn.add(String(c.name).toLowerCase());
      if (!TYPE_RE.test(c.type || ''))
        errs.push(`${n}.${c.name}: “${c.type}” is not a supported type.`);
      if (c.check && !CHECK_RE.test(c.check))
        errs.push(`${n}.${c.name}: the check must look like IN ('A','B') or >= 0.`);
      if (isFk(c)) {
        const rt = tables[c.ref];
        if (!rt) errs.push(`${n}.${c.name} points to a table called ${c.ref} that doesn't exist.`);
        else if (pkOf(rt).length !== 1)
          errs.push(
            `${n}.${c.name} points to ${c.ref}, which needs exactly one primary key column.`,
          );
      }
    }
    if (!Array.isArray(t.rows)) errs.push(`${n}: rows must be a list.`);
    else if (t.rows.length > 500) errs.push(`${n}: keep sample data to 500 rows.`);
  }
  return errs;
}

/** A value as an SQL literal. @param {unknown} v */
const lit = (v) =>
  v === null || v === undefined || v === ''
    ? 'NULL'
    : typeof v === 'number'
      ? String(v)
      : typeof v === 'boolean'
        ? v
          ? 'TRUE'
          : 'FALSE'
        : `'${String(v).replace(/'/g, "''")}'`;

/**
 * @param {string} name
 * @param {Table} t
 * @param {Record<string, Table>} tables
 * @param {{ fks?: boolean }} [opts] include the foreign keys
 */
export function ddlFor(name, t, tables, { fks = true } = {}) {
  const pk = pkOf(t);
  const lines = t.cols.map(
    (c) =>
      `  ${c.name.padEnd(16)} ${c.type.toUpperCase()}` +
      `${isPk(c) && pk.length === 1 ? ' PRIMARY KEY' : ''}` +
      `${c.notNull && !isPk(c) ? ' NOT NULL' : ''}` +
      `${c.unique && !isPk(c) ? ' UNIQUE' : ''}` +
      `${c.check ? ` CHECK (${c.name} ${c.check})` : ''}`,
  );
  if (pk.length > 1) lines.push(`  PRIMARY KEY (${pk.join(', ')})`);
  if (fks)
    for (const c of t.cols.filter(isFk))
      lines.push(`  FOREIGN KEY (${c.name}) REFERENCES ${c.ref}(${pkOf(tables[c.ref])[0]})`);
  return `CREATE TABLE ${name} (\n${lines.join(',\n')}\n);`;
}

// Full build script: tables, data, then foreign keys added one by one so bad data is reported, not fatal.
/** @param {Doc} doc */
export function buildScript(doc) {
  const T = doc.tables;
  const create = Object.entries(T).map(([n, t]) => ddlFor(n, t, T, { fks: false }));
  const inserts = Object.entries(T)
    .filter(([, t]) => t.rows?.length)
    .map(
      ([n, t]) =>
        `INSERT INTO ${n} (${t.cols.map((c) => c.name).join(', ')}) VALUES\n${t.rows.map((r) => '  (' + t.cols.map((_, i) => lit(r[i])).join(', ') + ')').join(',\n')};`,
    );
  const fks = [];
  for (const [n, t] of Object.entries(T))
    for (const c of t.cols.filter(isFk))
      fks.push({
        table: n,
        col: c.name,
        ref: c.ref,
        sql: `ALTER TABLE ${n} ADD CONSTRAINT ${n}_${c.name}_fk FOREIGN KEY (${c.name}) REFERENCES ${c.ref}(${pkOf(T[c.ref])[0]});`,
      });
  return { create, inserts, fks };
}

// Plain DDL for export (tables ordered so referenced tables come first).
/** @param {Doc} doc @returns {string} */
export function exportDDL(doc) {
  const T = doc.tables,
    /** @type {string[]} */
    out = [],
    seen = new Set();
  /** @param {string} n @param {Set<string>} [stack] */
  const visit = (n, stack = new Set()) => {
    if (seen.has(n) || stack.has(n) || !T[n]) return;
    stack.add(n);
    T[n].cols.filter(isFk).forEach((c) => visit(c.ref, stack));
    seen.add(n);
    out.push(n);
  };
  Object.keys(T).forEach((n) => visit(n));
  const ordered = { tables: Object.fromEntries(out.map((n) => [n, T[n]])) };
  return (
    out.map((n) => ddlFor(n, T[n], T)).join('\n\n') +
    '\n\n' +
    buildScript(ordered).inserts.join('\n\n') +
    '\n'
  );
}
