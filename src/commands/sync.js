'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const https = require('https');
const url = require('url');

const HISTORY_FILE = path.join(process.cwd(), '.wardex', 'history.jsonl');
const CONFIG_FILE  = path.join(process.cwd(), '.wardex', 'config.json');
const EXPORT_FILE  = path.join(process.cwd(), '.wardex', 'sync-export.json');

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return {};
  return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
}

function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  return fs.readFileSync(HISTORY_FILE, 'utf8')
    .split('\n').filter(Boolean).map(l => JSON.parse(l));
}

function gitUser() {
  try { return execSync('git config user.name', { encoding: 'utf8' }).trim(); }
  catch { return 'unknown'; }
}

function buildPayload() {
  const entries = loadHistory();
  const now = Date.now();
  const today = entries.filter(e => now - e.ts < 86400000);
  return {
    user: gitUser(),
    exportedAt: now,
    stats: {
      total: entries.length,
      today: today.length,
      breaking: entries.filter(e => e.risk !== 'low').length,
      breakingToday: today.filter(e => e.risk !== 'low').length,
    },
    entries,
  };
}

function postPayload(endpoint, payload) {
  return new Promise((resolve, reject) => {
    const parsed = new url.URL(endpoint);
    const body = JSON.stringify(payload);
    const req = https.request({
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, data }));
    });
    req.on('timeout', () => req.destroy(new Error('sync request timed out after 10s')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

const cmd = new Command('sync')
  .description('Export session stats locally or push to a team endpoint')
  .option('--export', 'Write stats to .wardex/sync-export.json')
  .action(async (opts) => {
    const payload = buildPayload();

    // Always write local export
    fs.mkdirSync(path.dirname(EXPORT_FILE), { recursive: true });
    fs.writeFileSync(EXPORT_FILE, JSON.stringify(payload, null, 2));
    console.log(chalk.green(`✓ Stats exported → .wardex/sync-export.json`));
    console.log(`  Total saves   : ${payload.stats.total}`);
    console.log(`  Today's saves : ${payload.stats.today}`);
    console.log(`  Breaking      : ${payload.stats.breaking}`);

    // Push to remote endpoint if configured
    const config = loadConfig();
    const endpoint = config.sync && config.sync.endpoint;
    if (endpoint) {
      try {
        const res = await postPayload(endpoint, payload);
        if (res.status >= 200 && res.status < 300) {
          console.log(chalk.green(`✓ Synced to ${endpoint}`));
        } else {
          console.log(chalk.yellow(`  Remote returned ${res.status}`));
        }
      } catch (err) {
        console.log(chalk.red(`  Remote sync failed: ${err.message}`));
      }
    } else {
      console.log(chalk.dim(`  No remote endpoint configured.`));
      console.log(chalk.dim(`  Set one with: wardex config --set sync.endpoint=https://your-dashboard/api/wardex`));
    }
  });

module.exports = cmd;
