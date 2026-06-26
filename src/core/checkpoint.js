'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_CHECKPOINTS = 20;

function checkpointsDir() {
  return path.join(process.cwd(), '.wardex', 'checkpoints');
}

// sha256 slice — never hits Windows 260-char path limit
function key(filePath) {
  return crypto.createHash('sha256').update(filePath).digest('hex').slice(0, 32) + '.json';
}

function load(filePath) {
  const file = path.join(checkpointsDir(), key(filePath));
  if (!fs.existsSync(file)) return [];
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return []; }
}

function save(filePath, risk) {
  try {
    const dir = checkpointsDir();
    fs.mkdirSync(dir, { recursive: true });
    const content = fs.readFileSync(filePath, 'utf8');
    const cps = load(filePath);
    cps.push({ ts: Date.now(), risk: risk || 'low', content });
    fs.writeFileSync(
      path.join(dir, key(filePath)),
      JSON.stringify(cps.slice(-MAX_CHECKPOINTS), null, 2)
    );
  } catch (_) {}
}

function bestStable(filePath) {
  const cps = load(filePath);
  if (!cps.length) return null;
  for (let i = cps.length - 1; i >= 0; i--) {
    if (cps[i].risk === 'low') return cps[i];
  }
  return cps[0];
}

module.exports = { save, load, bestStable, key, checkpointsDir };
