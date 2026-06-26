'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildGraph, updateFileDeps, dependentsOf, loadPathAliases } = require('../src/core/graph');

function mktemp() {
  const dir = path.join(os.tmpdir(), `wardex-graph-${process.pid}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

test('dependentsOf finds a direct require() consumer', () => {
  const base = mktemp();
  const service = path.join(base, 'service.js');
  const consumer = path.join(base, 'consumer.js');
  const unrelated = path.join(base, 'unrelated.js');

  fs.writeFileSync(service, 'module.exports = {};');
  fs.writeFileSync(consumer, "const s = require('./service');");
  fs.writeFileSync(unrelated, 'const x = 1;');

  const graph = buildGraph(base, [service, consumer, unrelated]);
  const deps = dependentsOf(service, graph);

  assert.ok(deps.includes(consumer), 'consumer is a dependent');
  assert.ok(!deps.includes(unrelated), 'unrelated is not a dependent');

  fs.rmSync(base, { recursive: true, force: true });
});

test('dependentsOf finds ES module import consumer', () => {
  const base = mktemp();
  const util = path.join(base, 'util.ts');
  const app = path.join(base, 'app.ts');

  fs.writeFileSync(util, "export function help() {}");
  fs.writeFileSync(app, "import { help } from './util';");

  const graph = buildGraph(base, [util, app]);
  const deps = dependentsOf(util, graph);

  assert.ok(deps.includes(app), 'app is a dependent');

  fs.rmSync(base, { recursive: true, force: true });
});

test('updateFileDeps reflects new imports without full rebuild', () => {
  const base = mktemp();
  const a = path.join(base, 'a.js');
  const b = path.join(base, 'b.js');

  fs.writeFileSync(a, 'const x = 1;');
  fs.writeFileSync(b, 'module.exports = {};');

  const graph = buildGraph(base, [a, b]);
  assert.equal(dependentsOf(b, graph).length, 0, 'no deps initially');

  // Now a imports b
  fs.writeFileSync(a, "const b = require('./b');");
  updateFileDeps(a, graph);

  assert.ok(dependentsOf(b, graph).includes(a), 'a is now a dependent after update');

  fs.rmSync(base, { recursive: true, force: true });
});

test('resolves @/ path aliases from tsconfig.json', () => {
  const base = mktemp();
  const srcDir = path.join(base, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  const utilFile = path.join(srcDir, 'utils.ts');
  const appFile = path.join(srcDir, 'app.ts');
  fs.writeFileSync(utilFile, 'export function help() {}');
  fs.writeFileSync(appFile, "import { help } from '@/utils';");

  fs.writeFileSync(path.join(base, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } },
  }));

  const aliases = loadPathAliases(base);
  assert.ok(Object.keys(aliases).length > 0, 'aliases loaded from tsconfig');

  const graph = buildGraph(base, [utilFile, appFile], aliases);
  const deps = dependentsOf(utilFile, graph);
  assert.ok(deps.includes(appFile), 'app.ts found as dependent via @/ alias');

  fs.rmSync(base, { recursive: true, force: true });
});

test('resolves dynamic import() calls', () => {
  const base = mktemp();
  const lazy = path.join(base, 'lazy.ts');
  const host = path.join(base, 'host.ts');
  fs.writeFileSync(lazy, 'export function heavyCalc() {}');
  fs.writeFileSync(host, "async function load() { const m = await import('./lazy'); }");

  const graph = buildGraph(base, [lazy, host]);
  const deps = dependentsOf(lazy, graph);
  assert.ok(deps.includes(host), 'host found as dependent via dynamic import()');

  fs.rmSync(base, { recursive: true, force: true });
});

test('infers @ alias from vite.config.js when no tsconfig paths', () => {
  const base = mktemp();
  const srcDir = path.join(base, 'src');
  fs.mkdirSync(srcDir, { recursive: true });

  const utilFile = path.join(srcDir, 'utils.ts');
  const appFile = path.join(srcDir, 'app.ts');
  fs.writeFileSync(utilFile, 'export function help() {}');
  fs.writeFileSync(appFile, "import { help } from '@/utils';");
  // vite config present, no tsconfig
  fs.writeFileSync(path.join(base, 'vite.config.ts'), 'export default {}');

  const aliases = loadPathAliases(base);
  assert.ok('@' in aliases, '@ alias inferred from vite.config.ts');
  assert.equal(aliases['@'], path.join(base, 'src'));

  const graph = buildGraph(base, [utilFile, appFile], aliases);
  const deps = dependentsOf(utilFile, graph);
  assert.ok(deps.includes(appFile), 'app.ts resolves @/ via inferred alias');

  fs.rmSync(base, { recursive: true, force: true });
});

test('buildGraph ignores node_modules-style absolute imports', () => {
  const base = mktemp();
  const app = path.join(base, 'app.js');
  fs.writeFileSync(app, "const chalk = require('chalk'); const _ = require('lodash');");

  const graph = buildGraph(base, [app]);
  assert.equal(graph[app].length, 0, 'node_modules deps not stored');

  fs.rmSync(base, { recursive: true, force: true });
});
