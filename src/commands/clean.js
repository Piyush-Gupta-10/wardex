'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

const cmd = new Command('clean')
  .description('Clear all snapshots, history, and session data')
  .action(() => {
    const wardexDir = path.join(process.cwd(), '.wardex');
    if (fs.existsSync(wardexDir)) {
      fs.rmSync(wardexDir, { recursive: true, force: true });
      console.log(chalk.green('✓ wardex data cleared'));
    } else {
      console.log(chalk.yellow('Nothing to clean.'));
    }
  });

module.exports = cmd;
