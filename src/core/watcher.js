'use strict';

const chokidar = require('chokidar');
const { getSupportedExtensions } = require('../parsers/index');

function createWatcher(rootDir, onChange) {
  const exts = getSupportedExtensions().join(',');
  const pattern = `${rootDir}/**/*{${exts}}`;

  const watcher = chokidar.watch(pattern, {
    ignored: /(^|[/\\])(\.git|node_modules)[/\\]/,
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 50 },
  });

  watcher.on('change', (filePath) => onChange(filePath));
  return watcher;
}

module.exports = { createWatcher };
