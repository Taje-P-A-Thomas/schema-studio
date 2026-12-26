import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate, ddlFor, buildScript, exportDDL, pkOf, TYPES, TYPE_RE } from '../lib/sqlgen.js';

const templates = JSON.parse(
  readFileSync(new URL('../lib/templates.json', import.meta.url), 'utf8'),
);
const doc = {
  tables: {
    ENROLMENT: {
      cols: [
        { name: 'student_id', type: 'INT', key: 'pkfk', ref: 'STUDENT' },
        { name: 'course', type: 'VARCHAR(12)', key: 'pk', ref: '' },
        { name: 'grade', type: 'CHAR(2)', key: '', ref: '', check: "IN ('A','B','C')" },
      ],
      rows: [[1, 'CMP2018', 'A']],
    },
    STUDENT: {
      cols: [
        { name: 'student_id', type: 'INT', key: 'pk', ref: '' },
        { name: 'name', type: 'VARCHAR(60)', key: '', ref: '', notNull: true },
      ],
      rows: [[1, "Kerry-Ann O'Neil"]],
    },
  },
};

test('the built-in templates are valid schemas', () => {
  assert.ok(templates.length >= 2);
  for (const t of templates) assert.deepEqual(validate(t.doc), [], t.name);
});

test('every type offered in the editor passes the type check', () => {
  for (const t of TYPES) assert.match(t, TYPE_RE);
});

test('validate reports bad names, types, checks and keys', () => {
  const bad = {
    tables: {
      'bad name': { cols: [{ name: 'id', type: 'INT', key: 'pk' }], rows: [] },
      T: {
        cols: [
          { name: 'id', type: 'MONEY', key: 'pk' },
          { name: 'x', type: 'INT', check: 'DROP TABLE' },
          { name: 'y', type: 'INT', key: 'fk', ref: 'NOPE' },
        ],
        rows: [],
      },
    },
  };
  const errs = validate(bad);
  assert.equal(errs.length, 4);
  assert.match(errs[0], /not a valid table name/);
  assert.ok(errs.some((e) => /not a supported type/.test(e)));
  assert.ok(errs.some((e) => /the check must look like/.test(e)));
  assert.ok(errs.some((e) => /doesn't exist/.test(e)));
  assert.deepEqual(validate(null), ['The schema has no tables object.']);
});

test('ddlFor writes keys, constraints and composite primary keys', () => {
  const sql = ddlFor('ENROLMENT', doc.tables.ENROLMENT, doc.tables);
  assert.match(sql, /^CREATE TABLE ENROLMENT \(/);
  assert.match(sql, /PRIMARY KEY \(student_id, course\)/);
  assert.match(sql, /grade\s+CHAR\(2\) CHECK \(grade IN \('A','B','C'\)\)/);
  assert.match(sql, /FOREIGN KEY \(student_id\) REFERENCES STUDENT\(student_id\)/);
  assert.match(ddlFor('STUDENT', doc.tables.STUDENT, doc.tables), /student_id\s+INT PRIMARY KEY/);
  assert.deepEqual(pkOf(doc.tables.ENROLMENT), ['student_id', 'course']);
});

test('buildScript escapes text and adds foreign keys last', () => {
  const s = buildScript(doc);
  assert.equal(s.create.length, 2);
  assert.ok(s.inserts.some((x) => x.includes("'Kerry-Ann O''Neil'")));
  assert.deepEqual(s.fks, [
    {
      table: 'ENROLMENT',
      col: 'student_id',
      ref: 'STUDENT',
      sql: 'ALTER TABLE ENROLMENT ADD CONSTRAINT ENROLMENT_student_id_fk FOREIGN KEY (student_id) REFERENCES STUDENT(student_id);',
    },
  ]);
});

test('exportDDL creates referenced tables first', () => {
  const sql = exportDDL(doc);
  assert.ok(sql.indexOf('CREATE TABLE STUDENT') < sql.indexOf('CREATE TABLE ENROLMENT'));
  assert.ok(sql.indexOf('INSERT INTO STUDENT') < sql.indexOf('INSERT INTO ENROLMENT'));
});
