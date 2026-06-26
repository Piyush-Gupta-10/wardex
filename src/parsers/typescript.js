'use strict';

const Parser = require('web-tree-sitter');
const path = require('path');

let parser = null;

async function getParser() {
  if (parser) return parser;
  const wasmPath = path.join(
    path.dirname(require.resolve('tree-sitter-wasms/package.json')),
    'out',
    'tree-sitter-typescript.wasm'
  );
  const lang = await Parser.Language.load(wasmPath);
  parser = new Parser();
  parser.setLanguage(lang);
  return parser;
}

module.exports = { getParser };
