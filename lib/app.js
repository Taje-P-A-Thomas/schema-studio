export const APP = {
  id: 'schema-explorer',
  name: 'Schema Studio',
  icon: '🗄️',
  tagline: 'Relational design & SQL sandbox',
  headline: 'Design a relational database and query it, right in the browser.',
  lede:
    'Draw tables and keys on a live diagram, load sample rows, then run real PostgreSQL ' +
    'queries against them in a private in-browser sandbox. Your schemas and saved queries ' +
    'are stored in your account.',
  features: [
    'Drag-and-drop entity relationship diagram with PK/FK links',
    'Column editor with types, keys, checks and generated DDL',
    'Real PostgreSQL in your browser (PGlite) for running queries',
    'Saved queries and a run history for every schema',
    'Two worked examples: a university registrar and an RHD/LHD auto parts store',
  ],
  brand: '#4338ca',
  brand2: '#3730a3',
  soft: '#eef0ff',
  disclaimer: 'Concept app. Sample schemas and rows are fictional.',
  nav: [
    { href: '/', label: 'Schemas', match: ['/schemas'] },
    { href: '/queries', label: 'Saved queries' },
    { href: '/history', label: 'Run history' },
  ],
};
