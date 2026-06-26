'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { extractSurface } = require('../src/core/extractor');

function tmp(ext) {
  return path.join(os.tmpdir(), `wardex-ext-${process.pid}-${Date.now()}${ext}`);
}

// WASM loads on first parse call (~1-2s); give generous timeout
const TS_TIMEOUT = 10_000;

test('extracts top-level TS functions and exported names', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.ts');
  fs.writeFileSync(file, `
    export function processPayment(amount: number, key: string): boolean { return true; }
    export const formatAmount = (n: number) => n.toFixed(2);
    function internalHelper() {}
  `);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface, 'surface extracted');
  assert.ok(surface.functions.some(f => f.name === 'processPayment'), 'processPayment in functions');
  assert.ok(surface.functions.some(f => f.name === 'formatAmount'), 'formatAmount in functions');
  assert.ok(surface.functions.some(f => f.name === 'internalHelper'), 'internalHelper in functions');
  assert.ok(surface.exports.includes('processPayment'), 'processPayment exported');
  assert.ok(surface.exports.includes('formatAmount'), 'formatAmount exported');
  assert.ok(!surface.exports.includes('internalHelper'), 'internalHelper not exported');
});

test('does NOT extract nested functions', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.ts');
  fs.writeFileSync(file, `
    export function outer(x: number) {
      function nested() { return x * 2; }
      const arrowNested = () => x;
      return nested();
    }
  `);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface.functions.some(f => f.name === 'outer'), 'outer captured');
  assert.ok(!surface.functions.some(f => f.name === 'nested'), 'nested not captured');
  assert.ok(!surface.functions.some(f => f.name === 'arrowNested'), 'arrowNested not captured');
});

test('extracts class methods and not constructor', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.ts');
  fs.writeFileSync(file, `
    export class PaymentService {
      constructor(private key: string) {}
      processPayment(amount: number): boolean { return true; }
      private _validate(x: string) {}
    }
  `);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(!surface.functions.some(f => f.name === 'constructor'), 'no constructor');
  assert.ok(surface.functions.some(f => f.name === 'processPayment'), 'processPayment captured');
  assert.ok(surface.exports.includes('PaymentService'), 'PaymentService exported');
});

test('detects CJS module.exports in JS', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.js');
  fs.writeFileSync(file, `
    function processPayment(amount) { return true; }
    function helper() {}
    module.exports = { processPayment, helper };
    module.exports.validate = function() {};
  `);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface.exports.includes('processPayment'), 'processPayment in CJS exports');
  assert.ok(surface.exports.includes('helper'), 'helper in CJS exports');
  assert.ok(surface.exports.includes('validate'), 'validate (module.exports.x) detected');
});

test('tracks re-exported names from another module', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.ts');
  fs.writeFileSync(file, `
    export { processPayment } from './payment';
    export { formatAmount as format } from './utils';
    export { internalHelper as default } from './helpers';
  `);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface.exports.includes('processPayment'), 're-export tracked');
  assert.ok(surface.exports.includes('format'), 'aliased re-export tracked by alias');
  assert.ok(!surface.exports.includes('formatAmount'), 'original name not in exports');
  assert.ok(surface.exports.includes('default'), 'default re-export tracked');
});

test('Dart regex extraction skips nested calls', { timeout: 2000 }, async () => {
  const file = tmp('.dart');
  fs.writeFileSync(file, `
    String formatPrice(double amount) => amount.toStringAsFixed(2);
    double _internalHelper(double x) => x * 1.1;
    class PaymentService {
      Future<bool> processPayment(double amount) async { return true; }
    }
  `);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface.functions.some(f => f.name === 'formatPrice'), 'formatPrice captured');
  assert.ok(surface.functions.some(f => f.name === 'processPayment'), 'processPayment captured');
  assert.ok(surface.exports.includes('formatPrice'), 'formatPrice public');
  assert.ok(!surface.exports.includes('_internalHelper'), '_internalHelper private');
});

test('Dart handles multi-line parameter lists', { timeout: 2000 }, async () => {
  const file = tmp('.dart');
  fs.writeFileSync(file, `String buildUrl(
  String host,
  int port,
  String basePath,
) {
  return host;
}

Future<bool> processPayment(
  double amount,
  String currency,
) async {
  return true;
}`);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface.functions.some(f => f.name === 'buildUrl'), 'multi-line params captured');
  assert.ok(surface.functions.some(f => f.name === 'processPayment'), 'async multi-line captured');
});

test('export * from barrel file resolves transitive exports', { timeout: TS_TIMEOUT }, async () => {
  const dir = path.join(os.tmpdir(), `wardex-barrel-${process.pid}`);
  fs.mkdirSync(dir, { recursive: true });

  const utilFile = path.join(dir, 'utils.ts');
  const barrelFile = path.join(dir, 'index.ts');

  fs.writeFileSync(utilFile, `
    export function processPayment(amount: number): boolean { return true; }
    export function validateCard(card: string): boolean { return true; }
  `);
  fs.writeFileSync(barrelFile, `export * from './utils';`);

  const surface = await extractSurface(barrelFile);
  fs.rmSync(dir, { recursive: true, force: true });

  assert.ok(surface, 'surface extracted from barrel');
  assert.ok(surface.exports.includes('processPayment'), 'transitive export via * tracked');
  assert.ok(surface.exports.includes('validateCard'), 'transitive export via * tracked');
});

test('Python __all__ overrides _ prefix convention', { timeout: 8000 }, async () => {
  const file = tmp('.py');
  fs.writeFileSync(file, `__all__ = ['public_fn', '_also_public']

def public_fn():
    pass

def _also_public():
    pass

def not_in_all():
    pass
`);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface.exports.includes('public_fn'), 'public_fn in __all__');
  assert.ok(surface.exports.includes('_also_public'), '__all__ overrides _ prefix');
  assert.ok(!surface.exports.includes('not_in_all'), 'not_in_all excluded');
});

test('Go interface method signatures are tracked', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.go');
  fs.writeFileSync(file, `package main

type PaymentProcessor interface {
	ProcessPayment(amount float64) (bool, error)
	ValidateCard(card string) bool
}

func NewProcessor() PaymentProcessor {
	return nil
}
`);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface, 'surface extracted');
  assert.ok(surface.functions.some(f => f.name === 'ProcessPayment'), 'interface method tracked');
  assert.ok(surface.functions.some(f => f.name === 'ValidateCard'), 'interface method tracked');
  assert.ok(surface.functions.some(f => f.name === 'NewProcessor'), 'concrete function tracked');
  assert.ok(surface.exports.includes('ProcessPayment'), 'exported interface method in exports');
});

test('Rust trait method signatures are tracked', { timeout: TS_TIMEOUT }, async () => {
  const file = tmp('.rs');
  fs.writeFileSync(file, `pub trait PaymentProcessor {
    fn process_payment(&self, amount: f64) -> bool;
    fn validate_card(&self, card: &str) -> bool;
}

pub fn create_processor() -> bool {
    true
}
`);
  const surface = await extractSurface(file);
  fs.unlinkSync(file);

  assert.ok(surface, 'surface extracted');
  assert.ok(surface.functions.some(f => f.name === 'process_payment'), 'trait method tracked');
  assert.ok(surface.functions.some(f => f.name === 'validate_card'), 'trait method tracked');
  assert.ok(surface.functions.some(f => f.name === 'create_processor'), 'concrete fn tracked');
  assert.ok(surface.exports.includes('process_payment'), 'pub trait methods exported');
});
