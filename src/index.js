#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const program = new Command();

program
  .name('wardex')
  .description('Real-time behavioral surface monitor for AI-assisted development')
  .version('1.0.0');

// Setup commands
program.addCommand(require('./commands/init'));
program.addCommand(require('./commands/doctor'));
program.addCommand(require('./commands/config'));
program.addCommand(require('./commands/ignore'));

// Watching commands
program.addCommand(require('./commands/watch'));
program.addCommand(require('./commands/status'));

// Snapshot & diff commands
program.addCommand(require('./commands/snapshot-cmd'));
program.addCommand(require('./commands/diff'));
program.addCommand(require('./commands/history'));

// Recovery commands
program.addCommand(require('./commands/rollback'));
program.addCommand(require('./commands/clean'));

// Reporting commands
program.addCommand(require('./commands/report'));
program.addCommand(require('./commands/score'));
program.addCommand(require('./commands/blame'));

// Team commands
program.addCommand(require('./commands/sync'));
program.addCommand(require('./commands/pr-summary'));

const team = new Command('team').description('Team-wide reporting commands');
team.addCommand(require('./commands/team-report'));
program.addCommand(team);

// Meta
program.addCommand(require('./commands/upgrade'));

program.parse(process.argv);
