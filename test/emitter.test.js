import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/parser.js';
import { emit } from '../src/emitter.js';

const e = (pattern, opts) => emit(parse(pattern), opts);

test('emits a literal char as a quoted string', () => {
  assert.equal(e('a'), '"a"');
});

test('emits a concatenation joined by spaces', () => {
  assert.equal(e('abc'), '"a" "b" "c"');
});

test('emits alternation with pipe', () => {
  assert.equal(e('a|b'), '"a" | "b"');
});

test('emits star', () => {
  assert.equal(e('a*'), '"a"*');
});

test('emits plus', () => {
  assert.equal(e('a+'), '"a"+');
});

test('emits optional', () => {
  assert.equal(e('a?'), '"a"?');
});

test('emits exact repetition by repeating the atom', () => {
  assert.equal(e('a{3}'), '"a" "a" "a"');
});

test('emits bounded repetition with optionals', () => {
  assert.equal(e('a{2,4}'), '"a" "a" "a"? "a"?');
});

test('emits open-ended repetition with a star', () => {
  assert.equal(e('a{2,}'), '"a" "a" "a"*');
});

test('emits a digit shorthand as a numeric range', () => {
  assert.equal(e('\\d'), '[0-9]');
});

test('emits a negated digit shorthand', () => {
  assert.equal(e('\\D'), '[^0-9]');
});

test('emits a word shorthand as a union', () => {
  assert.equal(e('\\w'), '( [0-9A-Za-z] | "_" )');
});

test('emits a whitespace shorthand as a union of quoted chars', () => {
  assert.equal(e('\\s'), '( " " | "\\t" | "\\n" | "\\r" )');
});

test('emits a range-only class as a bracket', () => {
  assert.equal(e('[a-z]'), '[a-z]');
});

test('emits a mixed class as a union', () => {
  assert.equal(e('[a-z_]'), '( [a-z] | "_" )');
});

test('emits a negated class as a single bracket', () => {
  assert.equal(e('[^0-9]'), '[^0-9]');
});

test('emits dot as any-char-but-newline', () => {
  assert.equal(e('.'), '[^\\n]');
});

test('emits dot with dotAll matching newline too', () => {
  assert.equal(e('.', { dotAll: true }), '( [^\\n] | "\\n" )');
});

test('parenthesizes a group', () => {
  assert.equal(e('(ab)c'), '( "a" "b" ) "c"');
});

test('parenthesizes an alternation group in concatenation', () => {
  assert.equal(e('(a|b)c'), '( "a" | "b" ) "c"');
});

test('quantifies a group', () => {
  assert.equal(e('(ab)+'), '( "a" "b" )+');
});

test('escapes a literal quote and backslash', () => {
  assert.equal(e('\\"'), '"\\""');
  assert.equal(e('\\\\'), '"\\\\"');
});

test('treats anchors as empty', () => {
  assert.equal(e('^abc$'), '"" "a" "b" "c" ""');
});

test('emits a realistic pattern (phone-ish)', () => {
  assert.equal(e('\\d{3}-\\d{4}'), '[0-9] [0-9] [0-9] "-" [0-9] [0-9] [0-9] [0-9]');
});
