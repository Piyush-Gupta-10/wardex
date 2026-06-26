'use strict';

const fs = require('fs');
const path = require('path');

function storeDir() {
  return path.join(process.cwd(), '.wardex', 'snapshots');
}

function ensureStore() {
  fs.mkdirSync(storeDir(), { recursive: true });
}

function save(name, surface) {
  ensureStore();
  const entry = { name, ts: Date.now(), surface };
  fs.writeFileSync(path.join(storeDir(), `${name}.json`), JSON.stringify(entry, null, 2));
}

function load(name) {
  const file = path.join(storeDir(), `${name}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function list() {
  ensureStore();
  return fs.readdirSync(storeDir())
    .filter(f => f.endsWith('.json'))
    .map(f => f.replace('.json', ''));
}

function remove(name) {
  const file = path.join(storeDir(), `${name}.json`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

function clearAll() {
  const dir = storeDir();
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = { save, load, list, remove, clearAll };
