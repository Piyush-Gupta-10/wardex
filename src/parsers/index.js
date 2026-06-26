'use strict';

const Parser = require('web-tree-sitter');
const path = require('path');

let initialized = false;
const parserCache = {};

const EXT_MAP = {
  '.ts':   'typescript',
  '.tsx':  'tsx',
  '.js':   'javascript',
  '.jsx':  'javascript',
  '.py':   'python',
  '.go':   'go',
  '.rs':   'rust',
};

// Languages handled via regex (no WASM grammar available at current ABI)
const REGEX_LANGS = new Set(['.dart']);

const WASM_DIR = path.join(
  path.dirname(require.resolve('tree-sitter-wasms/package.json')),
  'out'
);

async function init() {
  if (initialized) return;
  await Parser.init();
  initialized = true;
}

function getLang(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (REGEX_LANGS.has(ext)) return ext.slice(1); // 'dart'
  return EXT_MAP[ext] || null;
}

function isRegexLang(filePath) {
  return REGEX_LANGS.has(path.extname(filePath).toLowerCase());
}

async function getParser(filePath) {
  await init();
  const lang = getLang(filePath);
  if (!lang) return null;
  if (parserCache[lang]) return parserCache[lang];

  const wasmPath = path.join(WASM_DIR, `tree-sitter-${lang}.wasm`);
  const language = await Parser.Language.load(wasmPath);
  const parser = new Parser();
  parser.setLanguage(language);
  parserCache[lang] = parser;
  return parser;
}

function getSupportedExtensions() {
  return [...Object.keys(EXT_MAP), ...REGEX_LANGS];
}

module.exports = { init, getParser, getLang, isRegexLang, getSupportedExtensions };
