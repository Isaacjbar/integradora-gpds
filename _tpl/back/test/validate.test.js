const test = require('node:test');
const assert = require('node:assert');
const { validateBody, validateCredentials } = require('../src/validate');
const { tableSql } = require('../src/schema');
const config = require('../src/config');

test('credentials: rejects bad email and short password', () => {
  assert.strictEqual(validateCredentials({ email: 'x', password: '123' }).length, 2);
  assert.strictEqual(validateCredentials({ email: 'a@b.mx', password: '12345678' }).length, 0);
});

test('body: required fields are enforced', () => {
  const fields = [{ name: 'title', type: 'string', required: true }];
  assert.ok(validateBody(fields, {}).errors.length);
  assert.strictEqual(validateBody(fields, { title: ' Hola ' }).clean.title, 'Hola');
});

test('body: types are checked', () => {
  const fields = [{ name: 'n', type: 'int' }, { name: 'd', type: 'date' }, { name: 'e', type: 'enum', options: ['A', 'B'] }];
  assert.strictEqual(validateBody(fields, { n: 'x', d: '2026-1-1', e: 'Z' }).errors.length, 3);
  assert.strictEqual(validateBody(fields, { n: 3, d: '2026-01-01', e: 'A' }).errors.length, 0);
});

test('schema: every resource produces CREATE TABLE and fks point to existing tables', () => {
  const tables = config.resources.map((r) => r.table);
  for (const r of config.resources) {
    assert.match(tableSql(r), /^CREATE TABLE IF NOT EXISTS/);
    for (const f of r.fields.filter((x) => x.type === 'fk')) assert.ok(tables.includes(f.ref));
  }
});
