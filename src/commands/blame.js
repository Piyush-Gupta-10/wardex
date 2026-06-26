'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const { load: loadHistory } = require('../core/history');


const cmd = new Command('blame')
  .description('Show which saves introduced breaking changes in a file')
  .argument('<file>', 'File path')
  .action((file) => {
    const abs = path.resolve(file);
    const entries = loadHistory({ file: abs }).filter(e => e.risk !== 'low');

    if (entries.length === 0) {
      console.log(chalk.green(`No breaking saves recorded for ${file}`));
      return;
    }

    console.log(chalk.cyan(`\nBreaking saves in ${file}:`));
    for (const e of entries) {
      const ts = new Date(e.ts).toLocaleString();
      console.log(chalk.red(`  ${ts}  ${e.summary}`));
    }
    console.log('');
  });

module.exports = cmd;
