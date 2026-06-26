'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');
const { load: loadCheckpoints, bestStable } = require('../core/checkpoint');

const SESSION_FILE = () => path.join(process.cwd(), '.wardex', 'session.json');

function rollbackFile(filePath) {
  const abs = path.resolve(filePath);
  const target = bestStable(abs);
  if (!target) {
    console.log(chalk.yellow(`  No checkpoint for ${filePath}`));
    return false;
  }
  fs.writeFileSync(abs, target.content);
  const ts = new Date(target.ts).toLocaleTimeString();
  console.log(chalk.green(`  ✓ ${filePath}  →  checkpoint from ${ts}`));
  return true;
}

const cmd = new Command('rollback')
  .description('Roll back a file to its last surface-stable checkpoint')
  .argument('[file]', 'File to roll back')
  .option('--session', 'Roll back all files changed this session')
  .option('--list', 'List available checkpoints for a file')
  .action((file, opts) => {
    if (opts.session) {
      const sf = SESSION_FILE();
      if (!fs.existsSync(sf)) {
        console.log(chalk.yellow('No session data found.'));
        return;
      }
      const { files } = JSON.parse(fs.readFileSync(sf, 'utf8'));
      if (!files || files.length === 0) {
        console.log(chalk.yellow('No files recorded in this session.'));
        return;
      }
      console.log(chalk.cyan(`Rolling back ${files.length} session file(s)...\n`));
      let ok = 0;
      for (const f of files) { if (rollbackFile(f)) ok++; }
      console.log(`\n  ${ok}/${files.length} files restored.`);
      return;
    }

    if (!file) {
      console.log(chalk.red('Specify a file or use --session'));
      return;
    }

    const abs = path.resolve(file);

    if (opts.list) {
      const checkpoints = loadCheckpoints(abs);
      if (checkpoints.length === 0) {
        console.log(chalk.yellow(`No checkpoints for ${file}`));
        return;
      }
      console.log(chalk.cyan(`Checkpoints for ${file}:`));
      checkpoints.forEach((c, i) => {
        const ts = new Date(c.ts).toLocaleString();
        const label = i === checkpoints.length - 1 ? chalk.cyan(' (latest)') : '';
        console.log(`  [${i}]  ${ts}  ${c.risk || ''}${label}`);
      });
      return;
    }

    rollbackFile(file);
  });

module.exports = cmd;
