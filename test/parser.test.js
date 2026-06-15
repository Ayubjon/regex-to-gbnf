import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parser.js';

test('parses a single literal char', () => {
  assert.deepEqual(parse('a'), { type: 'char', value: 'a' });
});

test('parses a concatenation of literals', () => {
  assert.deepEqual(parse('ab'), {
    type: 'concat',
    parts: [
      { type: 'char', value: 'a' },
      { type: 'char', value: 'b' },
    ],
  });
});

test('parses alternation', () => {
  assert.deepEqual(parse('a|b'), {
    type: 'alt',
    options: [
      { type: 'char', value: 'a' },
      { type: 'char', value: 'b' },
    ],
  });
});

test('parses star quantifier', () => {
  assert.deepEqual(parse('a*'), {
    type: 'star',
    node: { type: 'char', value: 'a' },
  });
});

test('parses plus quantifier', () => {
  assert.deepEqual(parse('a+'), {
    type: 'plus',
    node: { type: 'char', value: 'a' },
  });
});

test('parses optional quantifier', () => {
  assert.deepEqual(parse('a?'), {
    type: 'opt',
    node: { type: 'char', value: 'a' },
  });
});

test('parses exact repetition {n}', () => {
  assert.deepEqual(parse('a{3}'), {
    type: 'repeat',
    node: { type: 'char', value: 'a' },
    min: 3,
    max: 3,
  });
});

test('parses bounded repetition {n,m}', () => {
  assert.deepEqual(parse('a{2,4}'), {
    type: 'repeat',
    node: { type: 'char', value: 'a' },
    min: 2,
    max: 4,
  });
});

test('parses open-ended repetition {n,}', () => {
  assert.deepEqual(parse('a{2,}'), {
    type: 'repeat',
    node: { type: 'char', value: 'a' },
    min: 2,
    max: null,
  });
});

test('parses a group', () => {
  assert.deepEqual(parse('(ab)'), {
    type: 'group',
    node: {
      type: 'concat',
      parts: [
        { type: 'char', value: 'a' },
        { type: 'char', value: 'b' },
      ],
    },
  });
});

test('parses a non-capturing group like a group', () => {
  assert.deepEqual(parse('(?:ab)'), {
    type: 'group',
    node: {
      type: 'concat',
      parts: [
        { type: 'char', value: 'a' },
        { type: 'char', value: 'b' },
      ],
    },
  });
});

test('parses dot', () => {
  assert.deepEqual(parse('.'), { type: 'dot' });
});

test('strips anchors as empty nodes', () => {
  assert.deepEqual(parse('^a$'), {
    type: 'concat',
    parts: [
      { type: 'empty' },
      { type: 'char', value: 'a' },
      { type: 'empty' },
    ],
  });
});

test('parses digit shorthand into a class', () => {
  assert.deepEqual(parse('\\d'), {
    type: 'class',
    negated: false,
    items: [{ type: 'range', from: '0', to: '9' }],
  });
});

test('parses negated digit shorthand', () => {
  assert.deepEqual(parse('\\D'), {
    type: 'class',
    negated: true,
    items: [{ type: 'range', from: '0', to: '9' }],
  });
});

test('parses a character class with ranges and chars', () => {
  assert.deepEqual(parse('[a-z_]'), {
    type: 'class',
    negated: false,
    items: [
      { type: 'range', from: 'a', to: 'z' },
      { type: 'char', value: '_' },
    ],
  });
});

test('parses a negated character class', () => {
  assert.deepEqual(parse('[^0-9]'), {
    type: 'class',
    negated: true,
    items: [{ type: 'range', from: '0', to: '9' }],
  });
});

test('parses escaped metacharacters as literals', () => {
  assert.deepEqual(parse('\\.'), { type: 'char', value: '.' });
  assert.deepEqual(parse('\\('), { type: 'char', value: '(' });
});

test('parses escaped newline', () => {
  assert.deepEqual(parse('\\n'), { type: 'char', value: '\n' });
});

test('throws on unbalanced group', () => {
  assert.throws(() => parse('(ab'), /unbalanced|unclosed|expected/i);
});

test('throws on unbalanced class', () => {
  assert.throws(() => parse('[a-z'), /unclosed|expected/i);
});
