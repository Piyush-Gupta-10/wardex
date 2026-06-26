'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { save, load, list, remove, clearAll } = require('../src/core/snapshot');

const PREFIX = '__wardex_test_';

function name(tag) {
  return `${PREFIX}${tag}_${process.pid}`;
}

function cleanup() {
  for (const n of list().filter(n => n.startsWith(PREFIX))) {
    try { remove(n); } catch (_) {}
  }
}

// Run cleanup before and after to avoid state leakage
cleanup();

test('save and load round-trips surface data', () => {
  const n = name('basic');
  const surface = { functions: [{ name: 'foo', params: '()', returnType: '' }], exports: ['foo'], lineCount: 5 };
  save(n, surface);
  const loaded = load(n);
  assert.ok(loaded, 'entry exists after save');
  assert.equal(loaded.name, n);
  assert.deepEqual(loaded.surface, surface);
  remove(n);
});

test('load returns null for unknown snapshot', () => {
  assert.equal(load('__wardex_nonexistent_xyz'), null);
});

test('list includes saved snapshot, excludes removed', () => {
  const n = name('list');
  save(n, { functions: [], exports: [], lineCount: 1 });
  assert.ok(list().includes(n), 'snapshot appears in list');
  remove(n);
  assert.ok(!list().includes(n), 'snapshot gone after remove');
});

test('clearAll removes all snapshots', () => {
  const names = [name('clear1'), name('clear2'), name('clear3')];
  for (const n of names) save(n, { functions: [], exports: [], lineCount: 0 });
  clearAll();
  for (const n of names) assert.equal(load(n), null, `${n} should be gone`);
});
