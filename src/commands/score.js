'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const { load: loadHistory } = require('../core/history');

const cmd = new Command('score')
  .description('Show trust score for every tracked file')
  .action(() => {
    const entries = loadHistory();
    if (entries.length === 0) {
      console.log(chalk.yellow('No history yet. Run: wardex watch'));
      return;
    }

    const byFile = {};
    for (const e of entries) {
      if (!byFile[e.file]) byFile[e.file] = { total: 0, safe: 0 };
      byFile[e.file].total++;
      if (e.risk === 'low') byFile[e.file].safe++;
    }

    for (const [file, stats] of Object.entries(byFile)) {
      const pct = Math.round((stats.safe / stats.total) * 100);
      const bar = '█'.repeat(Math.floor(pct / 10)) + '░'.repeat(10 - Math.floor(pct / 10));
      const color = pct >= 70 ? chalk.green : pct >= 40 ? chalk.yellow : chalk.red;
      const rel = path.relative(process.cwd(), file);
      console.log(`${rel.padEnd(40)} ${color(bar)}  ${pct}% stable`);
    }
  });

module.exports = cmd;
