'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const ora = require('ora');
const path = require('path');
const fs = require('fs');
const { save, list } = require('../core/snapshot');
const { extractSurface } = require('../core/extractor');
const { getSupportedExtensions } = require('../parsers/index');

function walkSync(dir, exts, out = []) {
  const IGNORE = new Set(['node_modules', '.git', '.wardex']);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSync(full, exts, out);
    else if (exts.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

const cmd = new Command('snapshot')
  .description('Take a named snapshot of the current behavioral surface')
  .option('--name <name>', 'Snapshot name')
  .action(async (opts) => {
    const name = opts.name || `snap-${Date.now()}`;
    const spinner = ora(`Taking snapshot: ${name}`).start();

    const root = process.cwd();
    const exts = getSupportedExtensions();
    const files = walkSync(root, exts);

    const surface = {};
    let parsed = 0;

    for (const file of files) {
      const result = await extractSurface(file);
      if (result) {
        surface[path.relative(root, file)] = result;
        parsed++;
      }
    }

    save(name, surface);
    spinner.succeed(chalk.green(`✓ Snapshot saved: ${name}`));
    console.log(`  Files captured : ${parsed}`);
    console.log(`  Total snapshots: ${list().length}`);
  });

module.exports = cmd;
