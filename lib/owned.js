// The tables that hold each account's own records: used for "Download my data" and the
// owner view's record counts (see @pillar/core/account and @pillar/core/admin).
/** @type {import('@pillar/core/db').OwnedTable[]} */
export const OWNED = [
  { key: 'schemas', label: 'Schemas', table: 'sch_schemas' },
  {
    key: 'queries',
    label: 'Saved queries',
    table: 'sch_queries',
    via: { column: 'schema_id', parent: 'sch_schemas' },
  },
  {
    key: 'runs',
    label: 'Query runs',
    table: 'sch_runs',
    via: { column: 'schema_id', parent: 'sch_schemas' },
  },
];
