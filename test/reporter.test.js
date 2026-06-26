'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { reportSave: terminalReport } = require('../src/reporters/terminal');
const { reportSave: jsonReport } = require('../src/reporters/json');

const stripAnsi = str => str.replace(/\x1B\[[0-9;]*m/g, '');

function captureLog(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (...args) => lines.push(args.map(a => stripAnsi(String(a))).join(' '));
  try { fn(); } finally { console.log = orig; }
  return lines.join('\n');
}

const BASE_PAYLOAD = {
  filePath: path.join(process.cwd(), 'src', 'api.ts'),
  score: { risk: 'high', velocity: 55, fnCount: 3 },
  diff: {
    changed: [{ name: 'processPayment', params: '(amount)', prevParams: '(amount, key)' }],
    removed: ['validateCard'],
    added: [],
    removedExports: ['validateCard'],
  },
  dependents: [
    path.join(process.cwd(), 'src', 'checkout.ts'),
    path.join(process.cwd(), 'src', 'cart.ts'),
  ],
};

test('terminal reporter shows HIGH RISK label for high-risk save', () => {
  const out = captureLog(() => terminalReport(BASE_PAYLOAD));
  assert.ok(out.includes('HIGH RISK'), 'risk label present');
  assert.ok(out.includes('processPayment'), 'changed function listed');
  assert.ok(out.includes('validateCard'), 'removed function listed');
  assert.ok(out.includes('checkout.ts'), 'dependent file listed');
});

test('terminal reporter shows safe save for low-risk no-change save', () => {
  const out = captureLog(() => terminalReport({
    filePath: path.join(process.cwd(), 'src', 'utils.ts'),
    score: { risk: 'low', velocity: 5, fnCount: 0 },
    diff: { changed: [], removed: [], added: [], removedExports: [] },
    dependents: [],
  }));
  assert.ok(out.includes('safe save'), 'shows safe save message');
  assert.ok(!out.includes('Breaking'), 'no breaking changes section');
});

test('terminal reporter shows added functions on safe save', () => {
  const out = captureLog(() => terminalReport({
    filePath: path.join(process.cwd(), 'src', 'utils.ts'),
    score: { risk: 'low', velocity: 5, fnCount: 1 },
    diff: { changed: [], removed: [], added: ['processPayment'], removedExports: [] },
    dependents: [],
  }));
  assert.ok(out.includes('safe save'), 'still shows safe save');
  assert.ok(out.includes('processPayment'), 'added function is mentioned');
  assert.ok(out.includes('+'), 'addition marker present');
});

test('terminal reporter caps dependents list at 5', () => {
  const many = Array.from({ length: 10 }, (_, i) =>
    path.join(process.cwd(), `src/consumer${i}.ts`)
  );
  const out = captureLog(() => terminalReport({
    ...BASE_PAYLOAD,
    dependents: many,
  }));
  // Only 5 shown
  const depLines = out.split('\n').filter(l => l.includes('consumer'));
  assert.ok(depLines.length <= 5, 'at most 5 dependents shown');
});

test('json reporter outputs valid parseable JSON', () => {
  let captured = '';
  const orig = console.log;
  console.log = str => { captured += str; };
  try { jsonReport(BASE_PAYLOAD); } finally { console.log = orig; }

  let parsed;
  assert.doesNotThrow(() => { parsed = JSON.parse(captured); }, 'output is valid JSON');
  assert.equal(parsed.score.risk, 'high');
  assert.equal(parsed.diff.changed.length, 1);
  assert.equal(parsed.diff.removed.length, 1);
});

test('json reporter includes dependents array', () => {
  let captured = '';
  const orig = console.log;
  console.log = str => { captured += str; };
  try { jsonReport(BASE_PAYLOAD); } finally { console.log = orig; }

  const parsed = JSON.parse(captured);
  assert.ok(Array.isArray(parsed.dependents), 'dependents is an array');
  assert.equal(parsed.dependents.length, 2);
});
