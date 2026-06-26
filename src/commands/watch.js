'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const ora = require('ora');
const path = require('path');
const fs = require('fs');
const { createWatcher } = require('../core/watcher');
const { extractSurface } = require('../core/extractor');
const { diffSurfaces } = require('../core/differ');
const { scoreChange } = require('../core/scorer');
const { reportSave } = require('../reporters/terminal');
const { save: saveCheckpoint } = require('../core/checkpoint');
const { append: appendHistory } = require('../core/history');
const { buildGraph, updateFileDeps, dependentsOf, loadPathAliases } = require('../core/graph');
const { getSupportedExtensions } = require('../parsers/index');
const { dbg } = require('../core/debug');

const SESSION_FILE = () => path.join(process.cwd(), '.wardex', 'session.json');

const surfaceCache = new Map();

function recordSession(filePath) {
  try {
    const sf = SESSION_FILE();
    let session = { files: [] };
    if (fs.existsSync(sf)) {
      session = JSON.parse(fs.readFileSync(sf, 'utf8'));
    }
    if (!session.files.includes(filePath)) {
      session.files.push(filePath);
      session.start = session.start || Date.now();
      fs.mkdirSync(path.dirname(sf), { recursive: true });
      fs.writeFileSync(sf, JSON.stringify(session, null, 2));
    }
  } catch (err) { dbg('recordSession', err.message); }
}

const cmd = new Command('watch')
  .description('Watch for file changes and report breaking surface changes')
  .option('--json', 'Output reports as JSON')
  .action(async (opts) => {
    const spinner = ora('Starting wardex watch...').start();
    const root = process.cwd();

    // Reset session tracking
    try {
      const sf = SESSION_FILE();
      fs.mkdirSync(path.dirname(sf), { recursive: true });
      fs.writeFileSync(sf, JSON.stringify({ files: [], start: Date.now() }, null, 2));
    } catch (err) { dbg('session reset', err.message); }

    // Build dependency graph once on startup (tsconfig/jsconfig aliases resolved)
    const exts = getSupportedExtensions();
    const allFiles = walkSync(root, exts);
    const aliases = loadPathAliases(root);
    // ponytail: one-time O(n) graph build; from here every save is O(1) per file
    const depGraph = buildGraph(root, allFiles, aliases);

    const watcher = createWatcher(root, async (filePath) => {
      // Update this file's deps in the cached graph (aliases already loaded)
      updateFileDeps(filePath, depGraph, aliases);

      const prev = surfaceCache.get(filePath);
      const curr = await extractSurface(filePath);
      if (!curr) return;

      if (!prev) {
        saveCheckpoint(filePath, 'low');
        surfaceCache.set(filePath, curr);
        recordSession(filePath);
        return;
      }

      const diff = diffSurfaces(prev, curr);
      const deps = dependentsOf(filePath, depGraph);
      const score = scoreChange(prev.lineCount, curr.lineCount, diff, deps);

      saveCheckpoint(filePath, score.risk);
      surfaceCache.set(filePath, curr);
      recordSession(filePath);

      const summary = buildSummary(diff, score);
      appendHistory(filePath, score.risk, summary);

      if (opts.json) {
        require('../reporters/json').reportSave({ filePath, score, diff, dependents: deps });
      } else {
        reportSave({ filePath, score, diff, dependents: deps });
      }
    });

    spinner.succeed(chalk.green('wardex is watching. Press Ctrl+C to stop.'));
    console.log(`  Root: ${root}\n`);

    process.on('SIGINT', () => {
      watcher.close();
      console.log(chalk.yellow('\nwardex stopped.'));
      process.exit(0);
    });
  });

function buildSummary(diff, score) {
  const parts = [];
  if (diff.changed.length)       parts.push(`${diff.changed.length} signature(s) changed`);
  if (diff.removed.length)       parts.push(`${diff.removed.length} function(s) removed`);
  if (diff.added.length)         parts.push(`${diff.added.length} function(s) added`);
  if (diff.removedExports.length) parts.push(`${diff.removedExports.length} export(s) removed`);
  return parts.length ? parts.join(', ') : `${score.velocity}% velocity change`;
}

function walkSync(dir, exts, out = []) {
  const IGNORE = new Set(['node_modules', '.git', '.wardex']);
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkSync(full, exts, out);
      else if (exts.includes(path.extname(entry.name))) out.push(full);
    }
  } catch (err) { dbg('walkSync', dir, err.message); }
  return out;
}

module.exports = cmd;
