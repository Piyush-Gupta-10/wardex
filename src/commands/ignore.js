'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

const cmd = new Command('ignore')
  .description('Add a file to .aiignore')
  .argument('<file>', 'File to ignore')
  .action((file) => {
    const aiignore = path.join(process.cwd(), '.aiignore');
    const line = path.relative(process.cwd(), path.resolve(file));
    fs.appendFileSync(aiignore, `${line}\n`);
    console.log(chalk.green(`✓ Added to .aiignore: ${line}`));
  });

module.exports = cmd;
