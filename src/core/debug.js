'use strict';

function dbg(...args) {
  if (process.env.WARDEX_DEBUG) process.stderr.write('[wardex] ' + args.join(' ') + '\n');
}

module.exports = { dbg };
