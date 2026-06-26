'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getSupportedExtensions, getLang, isRegexLang } = require('../src/parsers/index');

test('getSupportedExtensions returns all expected extensions', () => {
  const exts = getSupportedExtensions();
  for (const ext of ['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs', '.dart']) {
    assert.ok(exts.includes(ext), `missing ${ext}`);
  }
});

test('getLang maps extensions to language names', () => {
  assert.equal(getLang('foo.ts'),   'typescript');
  assert.equal(getLang('foo.tsx'),  'tsx');
  assert.equal(getLang('foo.js'),   'javascript');
  assert.equal(getLang('foo.jsx'),  'javascript');
  assert.equal(getLang('foo.py'),   'python');
  assert.equal(getLang('foo.go'),   'go');
  assert.equal(getLang('foo.rs'),   'rust');
  assert.equal(getLang('foo.dart'), 'dart');
  assert.equal(getLang('foo.txt'),  null);
});

test('isRegexLang identifies Dart as regex-only', () => {
  assert.equal(isRegexLang('foo.dart'), true);
  assert.equal(isRegexLang('foo.ts'),   false);
  assert.equal(isRegexLang('foo.py'),   false);
});
