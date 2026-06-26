'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { diffSurfaces } = require('../src/core/differ');

const base = {
  functions: [
    { name: 'processPayment', params: '(amount, idempotencyKey)', returnType: '' },
    { name: 'validateCard',   params: '(card)',                    returnType: 'boolean' },
    { name: 'formatAmount',   params: '(n)',                       returnType: '' },
  ],
  exports: ['processPayment', 'validateCard', 'formatAmount'],
};

test('no changes returns empty diff', () => {
  const diff = diffSurfaces(base, base);
  assert.equal(diff.added.length, 0);
  assert.equal(diff.removed.length, 0);
  assert.equal(diff.changed.length, 0);
  assert.equal(diff.removedExports.length, 0);
});

test('detects removed function', () => {
  const curr = {
    functions: base.functions.slice(0, 2),
    exports: base.exports.slice(0, 2),
  };
  const diff = diffSurfaces(base, curr);
  assert.deepEqual(diff.removed, ['formatAmount']);
});

test('detects added function', () => {
  const curr = {
    functions: [...base.functions, { name: 'refund', params: '(id)', returnType: '' }],
    exports: base.exports,
  };
  const diff = diffSurfaces(base, curr);
  assert.deepEqual(diff.added, ['refund']);
});

test('detects signature change', () => {
  const curr = {
    functions: [
      { name: 'processPayment', params: '(amount)', returnType: '' }, // removed idempotencyKey
      { name: 'validateCard',   params: '(card)',   returnType: 'boolean' },
      { name: 'formatAmount',   params: '(n)',      returnType: '' },
    ],
    exports: base.exports,
  };
  const diff = diffSurfaces(base, curr);
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.changed[0].name, 'processPayment');
});

test('detects removed exports', () => {
  const curr = {
    functions: base.functions,
    exports: ['processPayment'],
  };
  const diff = diffSurfaces(base, curr);
  assert.ok(diff.removedExports.includes('validateCard'));
  assert.ok(diff.removedExports.includes('formatAmount'));
});
