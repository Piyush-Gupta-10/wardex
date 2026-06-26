'use strict';

const fs = require('fs');
const path = require('path');

const MAX_ENTRIES = 5000;
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function historyFile() {
  return path.join(process.cwd(), '.wardex', 'history.jsonl');
}

let _appends = 0;

function append(filePath, risk, summary) {
  const file = historyFile();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ file: filePath, ts: Date.now(), risk, summary }) + '\n');
    if (++_appends % 100 === 0) _rotate(file);
  } catch (_) {}
}

function _rotate(file) {
  try {
    if (fs.statSync(file).size < MAX_SIZE_BYTES) return;
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    if (lines.length > MAX_ENTRIES) {
      fs.writeFileSync(file, lines.slice(-MAX_ENTRIES).join('\n') + '\n');
    }
  } catch (_) {}
}

function load(opts) {
  const file = historyFile();
  if (!fs.existsSync(file)) return [];
  const now = Date.now();
  const entries = fs.readFileSync(file, 'utf8')
    .split('\n').filter(Boolean)
    .map(l => { try { return JSON.parse(l); } catch { return null; } })
    .filter(Boolean);
  if (opts && opts.sinceMs) return entries.filter(e => now - e.ts < opts.sinceMs);
  if (opts && opts.file) return entries.filter(e => e.file === opts.file);
  return entries;
}

module.exports = { append, load };
