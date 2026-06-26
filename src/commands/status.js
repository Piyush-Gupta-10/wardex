'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

const cmd = new Command('status')
  .description('Show wardex watch status')
  .action(() => {
    const wardexDir = path.join(process.cwd(), '.wardex');
    if (!fs.existsSync(wardexDir)) {
      console.log(chalk.yellow('wardex not initialized. Run: wardex init'));
      return;
    }
    console.log(chalk.green('wardex is set up in this project.'));
    console.log('  Run `wardex watch` to start monitoring.');
  });

module.exports = cmd;
