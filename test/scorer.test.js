'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { scoreChange } = require('../src/core/scorer');

const emptyDiff = { added: [], removed: [], changed: [], removedExports: [] };

test('low risk when velocity < 20% and few changes', () => {
  const score = scoreChange(100, 105, emptyDiff);
  assert.equal(score.risk, 'low');
  assert.equal(score.velocity, 5);
});

test('medium risk when velocity > 20%', () => {
  const score = scoreChange(100, 125, emptyDiff);
  assert.equal(score.risk, 'medium');
});

test('high risk when velocity > 40%', () => {
  const score = scoreChange(100, 150, emptyDiff);
  assert.equal(score.risk, 'high');
});

test('high risk when 10+ functions changed', () => {
  const bigDiff = {
    added: Array(6).fill('fn'),
    removed: Array(5).fill('fn'),
    changed: [],
    removedExports: [],
  };
  const score = scoreChange(100, 102, bigDiff);
  assert.equal(score.risk, 'high');
});

test('medium risk when 5+ functions changed', () => {
  const medDiff = {
    added: Array(3).fill('fn'),
    removed: Array(2).fill('fn'),
    changed: [],
    removedExports: [],
  };
  const score = scoreChange(100, 102, medDiff);
  assert.equal(score.risk, 'medium');
});

test('velocity is based on line delta / max lines', () => {
  const score = scoreChange(200, 210, emptyDiff);
  assert.equal(score.velocity, 5); // 10/200 = 5%
});

test('medium risk when signature changed even at 0% velocity', () => {
  const diff = { added: [], removed: [], changed: ['processPayment'], removedExports: [] };
  const score = scoreChange(100, 100, diff);
  assert.equal(score.risk, 'medium');
});

test('high risk when export removed and dependents exist', () => {
  const diff = { added: [], removed: [], changed: [], removedExports: ['processPayment'] };
  const score = scoreChange(100, 100, diff, ['src/main.tsx']);
  assert.equal(score.risk, 'high');
});

test('medium risk when export removed but no dependents', () => {
  const diff = { added: [], removed: [], changed: [], removedExports: ['processPayment'] };
  const score = scoreChange(100, 100, diff, []);
  assert.equal(score.risk, 'medium');
});
