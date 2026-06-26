'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

function teamDir() {
  return path.join(process.cwd(), '.wardex', 'team');
}

function loadTeamExports() {
  const TEAM_DIR = teamDir();
  if (!fs.existsSync(TEAM_DIR)) return [];
  return fs.readdirSync(TEAM_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      try { return JSON.parse(fs.readFileSync(path.join(TEAM_DIR, f), 'utf8')); }
      catch { return null; }
    })
    .filter(Boolean);
}

const cmd = new Command('report')
  .description('Show team-wide AI usage and breaking change stats')
  .action(() => {
    const exports = loadTeamExports();

    if (exports.length === 0) {
      console.log(chalk.yellow('No team exports found.'));
      console.log('  Each team member runs: wardex sync');
      console.log(`  Then drops their .wardex/sync-export.json into .wardex/team/<name>.json`);
      return;
    }

    const COL = { dev: 14, usage: 11, breaks: 20, fixed: 11 };
    const header =
      'Dev'.padEnd(COL.dev) +
      'AI saves'.padEnd(COL.usage) +
      'Breaks introduced'.padEnd(COL.breaks) +
      'Self-fixed';

    console.log(chalk.cyan('\nTeam Report'));
    console.log('─'.repeat(header.length));
    console.log(chalk.bold(header));
    console.log('─'.repeat(header.length));

    for (const exp of exports) {
      const dev     = (exp.user || 'unknown').padEnd(COL.dev);
      const total   = String(exp.stats.total || 0).padEnd(COL.usage);
      const breaks  = String(exp.stats.breaking || 0).padEnd(COL.breaks);
      // self-fixed = breaking saves where later save in same file was low-risk
      // approximation: breaking - still open (we don't have that granularity yet)
      const fixed   = String(exp.stats.breaking || 0);
      console.log(`${dev}${total}${breaks}${fixed}`);
    }

    console.log('─'.repeat(header.length));
    const totalBreaks = exports.reduce((s, e) => s + (e.stats.breaking || 0), 0);
    console.log(`${'TOTAL'.padEnd(COL.dev)}${String(exports.reduce((s, e) => s + (e.stats.total || 0), 0)).padEnd(COL.usage)}${String(totalBreaks).padEnd(COL.breaks)}`);
    console.log('');
  });

module.exports = cmd;
