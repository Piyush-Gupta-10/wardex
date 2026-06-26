'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const { load, list } = require('../core/snapshot');
const { diffSurfaces } = require('../core/differ');

const cmd = new Command('diff')
  .description('Compare behavioral surface between two snapshots')
  .option('--from <name>', 'Source snapshot (default: second-to-last)')
  .option('--to <name>', 'Target snapshot (default: last)')
  .action((opts) => {
    const snapshots = list();
    if (snapshots.length < 2 && !opts.from && !opts.to) {
      console.log(chalk.yellow('Need at least 2 snapshots. Run: wardex snapshot'));
      return;
    }

    const fromName = opts.from || snapshots[snapshots.length - 2];
    const toName   = opts.to   || snapshots[snapshots.length - 1];

    const fromSnap = load(fromName);
    const toSnap   = load(toName);

    if (!fromSnap) { console.log(chalk.red(`Snapshot not found: ${fromName}`)); return; }
    if (!toSnap)   { console.log(chalk.red(`Snapshot not found: ${toName}`));   return; }

    const fromSurface = fromSnap.surface;
    const toSurface   = toSnap.surface;

    const allFiles = new Set([...Object.keys(fromSurface), ...Object.keys(toSurface)]);

    let totalChanged = 0;
    let totalAdded = 0;
    let totalRemoved = 0;

    console.log(chalk.cyan(`\nDiff: ${fromName} → ${toName}\n`));

    for (const file of allFiles) {
      const prev = fromSurface[file];
      const curr = toSurface[file];

      if (!prev) {
        console.log(chalk.green(`  + ${file}  (new file)`));
        totalAdded++;
        continue;
      }
      if (!curr) {
        console.log(chalk.red(`  - ${file}  (deleted)`));
        totalRemoved++;
        continue;
      }

      const diff = diffSurfaces(prev, curr);
      const hasChanges =
        diff.added.length || diff.removed.length ||
        diff.changed.length || diff.removedExports.length;

      if (!hasChanges) continue;

      totalChanged++;
      console.log(chalk.yellow(`  ~ ${file}`));

      for (const c of diff.changed) {
        console.log(`      sig changed : ${c.name}()`);
        console.log(`        before    : ${c.prev.params}`);
        console.log(`        after     : ${c.curr.params}`);
      }
      for (const name of diff.removed) {
        console.log(chalk.red(`      removed fn  : ${name}()`));
      }
      for (const name of diff.added) {
        console.log(chalk.green(`      added fn    : ${name}()`));
      }
      if (diff.removedExports.length) {
        console.log(chalk.red(`      exports lost: ${diff.removedExports.join(', ')}`));
      }
    }

    console.log('');
    console.log(`  Files changed : ${totalChanged}`);
    console.log(`  Files added   : ${totalAdded}`);
    console.log(`  Files removed : ${totalRemoved}`);
    if (totalChanged === 0 && totalAdded === 0 && totalRemoved === 0) {
      console.log(chalk.green('  No surface changes between snapshots.'));
    }
    console.log('');
  });

module.exports = cmd;
