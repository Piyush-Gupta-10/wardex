'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const { execSync } = require('child_process');

const cmd = new Command('upgrade')
  .description('Check for and install the latest version of wardex')
  .action(() => {
    try {
      const latest = execSync('npm show wardex version', { encoding: 'utf8' }).trim();
      const current = require('../../package.json').version;
      if (latest === current) {
        console.log(chalk.green(`wardex is up to date (${current})`));
      } else {
        console.log(chalk.yellow(`Update available: ${current} → ${latest}`));
        console.log('  Run: npm install -g wardex');
      }
    } catch {
      console.log(chalk.red('Could not check for updates (npm registry unreachable)'));
    }
  });

module.exports = cmd;
