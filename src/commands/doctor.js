'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');
const os = require('os');

const cmd = new Command('doctor')
  .description('Validate wardex setup')
  .action(async () => {
    const checks = [
      ['.wardex/config.json', 'Config file'],
      ['.aiignore', '.aiignore file'],
    ];

    let allOk = true;

    for (const [rel, label] of checks) {
      const exists = fs.existsSync(path.join(process.cwd(), rel));
      if (exists) {
        console.log(chalk.green(`  ✓ ${label}`));
      } else {
        console.log(chalk.red(`  ✗ ${label} missing — run: wardex init`));
        allOk = false;
      }
    }

    // Check web-tree-sitter package is installed
    try {
      require('web-tree-sitter');
      console.log(chalk.green('  ✓ web-tree-sitter installed'));
    } catch {
      console.log(chalk.red('  ✗ web-tree-sitter missing — run: npm install'));
      allOk = false;
    }

    // Actually attempt a parse to verify WASM loads and extraction works
    try {
      const { extractSurface } = require('../core/extractor');
      const tmpFile = path.join(os.tmpdir(), `__wardex_doctor_${process.pid}__.js`);
      fs.writeFileSync(tmpFile, 'function hello(x) { return x; }\n');
      const surface = await extractSurface(tmpFile);
      fs.unlinkSync(tmpFile);
      if (!surface || surface.functions.length === 0) throw new Error('no functions extracted');
      console.log(chalk.green('  ✓ Parser operational (WASM loaded, extraction works)'));
    } catch (err) {
      console.log(chalk.red(`  ✗ Parser test failed: ${err.message}`));
      allOk = false;
    }

    if (allOk) console.log(chalk.green('\nEverything looks good!'));
    else console.log(chalk.yellow('\nFix the issues above and re-run wardex doctor.'));
  });

module.exports = cmd;
