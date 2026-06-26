'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

const HISTORY_FILE = path.join(process.cwd(), '.wardex', 'history.jsonl');

function loadHistory(filePath) {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  return fs.readFileSync(HISTORY_FILE, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(l => JSON.parse(l))
    .filter(e => e.file === filePath);
}

const cmd = new Command('history')
  .description('Show surface change history of a file')
  .argument('<file>', 'File path')
  .action((file) => {
    const abs = path.resolve(file);
    const entries = loadHistory(abs);
    if (entries.length === 0) {
      console.log(chalk.yellow(`No history for ${file}`));
      return;
    }
    console.log(chalk.cyan(`${file} — ${entries.length} surface changes`));
    for (const e of entries) {
      const ts = new Date(e.ts).toLocaleTimeString();
      const icon = e.risk === 'high' ? chalk.red('🔴') : e.risk === 'medium' ? chalk.yellow('⚠️ ') : chalk.green('✓ ');
      console.log(`  ${ts}  ${icon}  ${e.summary}`);
    }
  });

module.exports = cmd;
