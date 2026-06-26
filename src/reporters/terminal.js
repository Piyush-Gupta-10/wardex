'use strict';

const chalk = require('chalk');
const path = require('path');

const RISK_COLOR = { low: chalk.green, medium: chalk.yellow, high: chalk.red };
const RISK_LABEL = { low: 'LOW RISK', medium: 'MEDIUM RISK', high: 'HIGH RISK' };

function reportSave({ filePath, score, diff, dependents }) {
  const rel = path.relative(process.cwd(), filePath);
  const color = RISK_COLOR[score.risk];
  const label = RISK_LABEL[score.risk];

  if (score.risk === 'low' && diff.changed.length === 0 && diff.removed.length === 0) {
    console.log(chalk.green(`  ✓  ${rel} — safe save`));
    for (const name of diff.added) console.log(chalk.green(`     + ${name}() added`));
    return;
  }

  console.log('');
  console.log(color(`⚠️  ${rel} — ${label}`));
  console.log('');
  console.log(`  Change velocity    : ${score.velocity}% of file rewritten`);
  console.log(`  Surface changes    : ${score.fnCount} functions affected`);
  console.log(`  Blast radius       : ${dependents.length} files depend on this`);

  if (diff.changed.length || diff.removed.length || diff.removedExports.length) {
    console.log('');
    console.log('  Breaking changes:');
    for (const c of diff.changed) {
      console.log(chalk.yellow(`  - ${c.name}() signature changed`));
    }
    for (const name of diff.removed) {
      console.log(chalk.red(`  - ${name}() removed`));
    }
    if (diff.removedExports.length) {
      console.log(chalk.red(`  - ${diff.removedExports.length} exports removed: ${diff.removedExports.join(', ')}`));
    }
  }

  if (dependents.length > 0) {
    console.log('');
    console.log('  Files at risk:');
    for (const d of dependents.slice(0, 5)) {
      console.log(`  - ${path.relative(process.cwd(), d)}`);
    }
  }
  console.log('');
}

module.exports = { reportSave };
