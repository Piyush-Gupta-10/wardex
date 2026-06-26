'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { extractSurface } = require('../src/core/extractor');
const { diffSurfaces } = require('../src/core/differ');
const { scoreChange } = require('../src/core/scorer');

const TIMEOUT = 15_000; // first test loads WASM

function tmpTs() {
  return path.join(os.tmpdir(), `wardex-integ-${process.pid}-${Date.now()}.ts`);
}

test('signature change is detected as breaking', { timeout: TIMEOUT }, async () => {
  const file = tmpTs();

  fs.writeFileSync(file, `
    export function processPayment(amount: number, idempotencyKey: string): boolean {
      return true;
    }
    export const formatAmount = (n: number) => n.toFixed(2);
  `);
  const v1 = await extractSurface(file);

  fs.writeFileSync(file, `
    export function processPayment(amount: number): boolean {
      return true;
    }
    export const formatAmount = (n: number) => n.toFixed(2);
  `);
  const v2 = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(v1 && v2, 'both surfaces extracted');
  const diff = diffSurfaces(v1, v2);
  assert.ok(diff.changed.some(c => c.name === 'processPayment'), 'signature change detected');
  assert.equal(diff.removed.length, 0);
});

test('removed export is flagged', { timeout: TIMEOUT }, async () => {
  const file = tmpTs();

  fs.writeFileSync(file, `
    export function foo() {}
    export function bar() {}
    export function baz() {}
  `);
  const v1 = await extractSurface(file);

  fs.writeFileSync(file, `
    export function foo() {}
  `);
  const v2 = await extractSurface(file);
  fs.unlinkSync(file);

  const diff = diffSurfaces(v1, v2);
  assert.ok(diff.removed.includes('bar'), 'bar removed');
  assert.ok(diff.removed.includes('baz'), 'baz removed');
  assert.ok(diff.removedExports.includes('bar'), 'bar in removedExports');
  assert.ok(diff.removedExports.includes('baz'), 'baz in removedExports');
});

test('10 signature changes scores as high risk', { timeout: TIMEOUT }, async () => {
  const file = tmpTs();

  const v1Src = Array.from({ length: 10 }, (_, i) =>
    `export function fn${i}(x: number): number { return x; }`
  ).join('\n');
  const v2Src = Array.from({ length: 10 }, (_, i) =>
    `export function fn${i}(x: string): string { return x; }`
  ).join('\n');

  fs.writeFileSync(file, v1Src);
  const v1 = await extractSurface(file);
  fs.writeFileSync(file, v2Src);
  const v2 = await extractSurface(file);
  fs.unlinkSync(file);

  const diff = diffSurfaces(v1, v2);
  const score = scoreChange(v1.lineCount, v2.lineCount, diff);

  assert.equal(diff.changed.length, 10);
  assert.equal(score.risk, 'high');
});

test('no diff on identical content returns empty diff', { timeout: TIMEOUT }, async () => {
  const file = tmpTs();
  const src = `export function stable(x: number): number { return x * 2; }`;

  fs.writeFileSync(file, src);
  const v1 = await extractSurface(file);
  const v2 = await extractSurface(file);
  fs.unlinkSync(file);

  const diff = diffSurfaces(v1, v2);
  assert.equal(diff.added.length, 0);
  assert.equal(diff.removed.length, 0);
  assert.equal(diff.changed.length, 0);
  assert.equal(diff.removedExports.length, 0);
});
