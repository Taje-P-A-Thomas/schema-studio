// Shapes of the records this app reads and sends (type checking only; nothing here runs).

/** @typedef {'' | 'pk' | 'fk' | 'pkfk'} KeyKind primary key, foreign key, both or neither */
/**
 * A column in a designed table.
 * @typedef {object} Column
 * @property {string} name
 * @property {string} type a Postgres type such as INT or VARCHAR(40)
 * @property {KeyKind | string} key
 * @property {string} ref the table a foreign key points to
 * @property {boolean} [notNull]
 * @property {boolean} [unique]
 * @property {string} [check] e.g. IN ('A','B') or >= 0
 */
/** A sample value in a table's data. */
/** @typedef {string | number | boolean | null} Cell */
/**
 * A designed table: where it sits on the diagram, its columns and its sample rows.
 * @typedef {{ x: number, y: number, cols: Column[], rows: Cell[][] }} Table
 */
/** A schema design: its tables by name. */
/** @typedef {{ tables: Record<string, Table> }} Doc */

/** A design note: [title, text]. */
/** @typedef {[string, string]} Note */

/**
 * A saved schema in the list.
 * @typedef {{ id: number, name: string, description: string, updated_at: string, doc: Doc,
 *   n_queries: number, last_run: string | null }} SchemaRow
 */
/**
 * A schema in the list page, with counts in place of its document.
 * @typedef {Omit<SchemaRow, 'doc'> & { tables: number, rows: number, fks: number }} SchemaSummary
 */
/**
 * @typedef {{ id: number, schema_id: number, title: string, description: string, sql: string,
 *   pinned: boolean, created_at: string, updated_at: string }} Query
 */
/**
 * A query run in the browser sandbox, kept for the history.
 * @typedef {{ id: number, query_id: number | null, sql: string, row_count: number | null,
 *   ms: number | null, error: string | null, ran_at: string }} Run
 */
/**
 * One schema with its saved queries and recent runs.
 * @typedef {{ id: number, name: string, description: string, doc: Doc, notes: Note[],
 *   created_at: string, updated_at: string, queries: Query[], runs: Run[] }} Schema
 */
/**
 * A starter schema from templates.json.
 * @typedef {{ key: string, name: string, description: string, doc: Doc, notes: Note[],
 *   queries: { title: string, sql: string, explain?: string, description: string }[] }} Template
 */

/**
 * The editing actions the editor hands to its tabs.
 * @typedef {object} TableEdits
 * @property {(n: string, fn: (t: Table) => Table) => void} setTable
 * @property {(old: string, nu: string) => void} renameTable
 * @property {(n: string) => void} dropTable
 * @property {(n: string, i: number, patch: Partial<Column>) => void} setCol
 * @property {(n: string) => void} addCol
 * @property {(n: string, i: number) => void} dropCol
 * @property {(n: string, i: number, d: number) => void} moveCol move column i up (-1) or down (1)
 * @property {() => void} addTable
 */

export {};
