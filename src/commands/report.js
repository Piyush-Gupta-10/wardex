'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

const HISTORY_FILE = path.join(process.cwd(), '.wardex', 'history.jsonl');

function loadAll() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  return fs.readFileSync(HISTORY_FILE, 'utf8')
    .split('\n').filter(Boolean).map(l => JSON.parse(l));
}

const cmd = new Command('report')
  .description('Show session summary of AI-assisted changes')
  .option('--today', 'Today only')
  .option('--week', 'This week')
  .option('--file <path>', 'Report for a specific file')
  .action((opts) => {
    let entries = loadAll();
    const now = Date.now();
    if (opts.today) entries = entries.filter(e => now - e.ts < 86400000);
    if (opts.week)  entries = entries.filter(e => now - e.ts < 604800000);
    if (opts.file)  entries = entries.filter(e => e.file === path.resolve(opts.file));

    const total = entries.length;
    const safe = entries.filter(e => e.risk === 'low').length;
    const breaking = entries.filter(e => e.risk !== 'low').length;

    console.log(chalk.cyan('\nSession Summary'));
    console.log('─'.repeat(30));
    console.log(`  Total saves      : ${total}`);
    console.log(`  Safe changes     : ${chalk.green(safe)}`);
    console.log(`  Breaking changes : ${chalk.red(breaking)}`);
    if (entries.length === 0) console.log(chalk.yellow('  No history yet. Run: wardex watch'));
    console.log('');
  });

module.exports = cmd;
