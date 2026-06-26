'use strict';

const { Command } = require('commander');
const chalk = require('chalk');
const path = require('path');
const fs = require('fs');

const CONFIG_FILE = path.join(process.cwd(), '.wardex', 'config.json');

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return {};
  return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
}

function saveConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
}

const cmd = new Command('config')
  .description('View or set wardex configuration')
  .option('--set <key=value>', 'Set a config value')
  .action((opts) => {
    const cfg = loadConfig();
    if (opts.set) {
      const [key, val] = opts.set.split('=');
      const keys = key.split('.');
      let obj = cfg;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!obj[keys[i]]) obj[keys[i]] = {};
        obj = obj[keys[i]];
      }
      obj[keys[keys.length - 1]] = isNaN(val) ? val : Number(val);
      saveConfig(cfg);
      console.log(chalk.green(`✓ ${key} = ${val}`));
    } else {
      console.log(JSON.stringify(cfg, null, 2));
    }
  });

module.exports = cmd;
