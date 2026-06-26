'use strict';

const fs = require('fs');
const path = require('path');

// require(), ES import from, dynamic import()
const IMPORT_RE = /(?:require\(['"]([^'"]+)['"]\)|from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\))/g;
const RESOLVABLE_EXTS = ['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs', '.dart'];

// ─── Path alias loading (tsconfig.json / jsconfig.json) ───────────────────

function _parseJsonc(str) {
  // tsconfig allows comments and trailing commas; strip them before JSON.parse
  return JSON.parse(
    str
      .replace(/\/\*[\s\S]*?\*\//g, '')  // /* block comments */
      .replace(/\/\/.*/g, '')             // // line comments
      .replace(/,\s*([}\]])/g, '$1')      // trailing commas
  );
}

function loadPathAliases(rootDir) {
  const aliases = {}; // prefix → absolute resolved target dir
  for (const cfgFile of ['tsconfig.json', 'jsconfig.json']) {
    const cfgPath = path.join(rootDir, cfgFile);
    if (!fs.existsSync(cfgPath)) continue;
    try {
      const cfg = _parseJsonc(fs.readFileSync(cfgPath, 'utf8'));
      const opts = cfg.compilerOptions || {};
      const baseDir = opts.baseUrl ? path.resolve(rootDir, opts.baseUrl) : rootDir;
      for (const [pattern, targets] of Object.entries(opts.paths || {})) {
        if (!targets || !targets.length) continue;
        // "@/*": ["src/*"] → prefix="@", targetDir=<abs>/src
        const prefix = pattern.replace(/\/\*$/, '');
        const targetDir = path.resolve(baseDir, targets[0].replace(/\/\*$/, ''));
        aliases[prefix] = targetDir;
      }
    } catch (_) {}
    break; // use first config file found
  }
  // Vite / webpack / Next.js / CRA: infer @ → src/ when a bundler config is present
  // and tsconfig didn't already define the alias
  if (!('@' in aliases) && fs.existsSync(path.join(rootDir, 'src'))) {
    const bundlerConfigs = [
      'vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs',
      'webpack.config.js', 'webpack.config.ts',
      'next.config.js', 'next.config.ts', 'next.config.mjs',
      'craco.config.js',
    ];
    if (bundlerConfigs.some(f => fs.existsSync(path.join(rootDir, f)))) {
      aliases['@'] = path.join(rootDir, 'src');
    }
  }
  return aliases;
}

// ─── Import resolution ────────────────────────────────────────────────────

function _tryExtensions(abs) {
  if (path.extname(abs)) return abs; // already has extension
  for (const ext of RESOLVABLE_EXTS) {
    if (fs.existsSync(abs + ext)) return abs + ext;
    const idx = path.join(abs, 'index' + ext);
    if (fs.existsSync(idx)) return idx;
  }
  return abs; // unresolved — store as-is
}

function resolveImport(raw, fromDir, aliases) {
  if (raw.startsWith('.')) {
    return _tryExtensions(path.resolve(fromDir, raw));
  }
  // Check path aliases (e.g. @/utils, ~lib/foo)
  for (const [prefix, targetDir] of Object.entries(aliases || {})) {
    if (raw === prefix || raw.startsWith(prefix + '/')) {
      const rest = raw.slice(prefix.length).replace(/^\//, '');
      return _tryExtensions(rest ? path.join(targetDir, rest) : targetDir);
    }
  }
  return null; // node_modules — skip
}

// ─── Graph API ────────────────────────────────────────────────────────────

function getFileDeps(filePath, aliases) {
  const deps = [];
  let src;
  try { src = fs.readFileSync(filePath, 'utf8'); }
  catch { return deps; }
  IMPORT_RE.lastIndex = 0;
  let m;
  while ((m = IMPORT_RE.exec(src)) !== null) {
    const resolved = resolveImport(m[1] || m[2] || m[3], path.dirname(filePath), aliases);
    if (resolved) deps.push(resolved);
  }
  return deps;
}

function buildGraph(rootDir, files, aliases) {
  const graph = {};
  for (const file of files) graph[file] = getFileDeps(file, aliases);
  return graph;
}

function updateFileDeps(filePath, graph, aliases) {
  graph[filePath] = getFileDeps(filePath, aliases);
}

function dependentsOf(filePath, graph) {
  return Object.entries(graph)
    .filter(([, deps]) => deps.some(d => d === filePath || d.startsWith(filePath + '.')))
    .map(([f]) => f);
}

module.exports = { buildGraph, updateFileDeps, dependentsOf, loadPathAliases };
