'use strict';

function scoreChange(prevLines, currLines, diff, dependents = []) {
  const base = Math.max(prevLines, 1);
  const delta = Math.abs(currLines - prevLines);
  const velocity = Math.round((delta / base) * 100);

  const fnCount = diff.added.length + diff.removed.length + diff.changed.length;

  // export removal only matters if someone actually imports this file
  const hasExportRemoval = diff.removedExports.length > 0 && dependents.length > 0;
  const hasSignatureChange = diff.changed.length > 0;

  let risk = 'low';
  if (velocity > 40 || fnCount >= 10 || hasExportRemoval) risk = 'high';
  else if (velocity > 20 || fnCount >= 5 || hasSignatureChange || diff.removedExports.length > 0) risk = 'medium';

  return { velocity, fnCount, risk };
}

module.exports = { scoreChange };
