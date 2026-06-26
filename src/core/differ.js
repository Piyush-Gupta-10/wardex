'use strict';

function diffSurfaces(prev, curr) {
  const added = [];
  const removed = [];
  const changed = [];

  const prevMap = new Map(prev.functions.map(f => [f.name, f]));
  const currMap = new Map(curr.functions.map(f => [f.name, f]));

  for (const [name, fn] of currMap) {
    if (!prevMap.has(name)) {
      added.push(name);
    } else {
      const p = prevMap.get(name);
      if (p.params !== fn.params || p.returnType !== fn.returnType) {
        changed.push({ name, prev: p, curr: fn });
      }
    }
  }

  for (const name of prevMap.keys()) {
    if (!currMap.has(name)) removed.push(name);
  }

  const removedExports = prev.exports.filter(e => !curr.exports.includes(e));

  return { added, removed, changed, removedExports };
}

module.exports = { diffSurfaces };
