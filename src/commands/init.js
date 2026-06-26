'use strict';

const { Command } = require('commander');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');

const cmd = new Command('init')
  .description('Set up wardex in the current project')
  .action(() => {
    const wardexDir = path.join(process.cwd(), '.wardex');
    fs.mkdirSync(wardexDir, { recursive: true });

    const aiignore = path.join(process.cwd(), '.aiignore');
    if (!fs.existsSync(aiignore)) {
      fs.writeFileSync(aiignore, '# Files AI should not modify\n');
    }

    const config = path.join(wardexDir, 'config.json');
    if (!fs.existsSync(config)) {
      fs.writeFileSync(config, JSON.stringify({
        risk: { threshold: 40 },
        watch: { ignore: ['node_modules', '.git'] },
      }, null, 2));
    }

    console.log(chalk.green('✓ wardex initialized'));
    console.log(`  Config : .wardex/config.json`);
    console.log(`  Ignore : .aiignore`);
  });

module.exports = cmd;
