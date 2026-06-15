import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regexToGbnf } from '../index.js';

const g = (p, o) => regexToGbnf(p, { header: false, ...o });

test('ISO date', () => {
  assert.equal(
    g('\\d{4}-\\d{2}-\\d{2}', { rootName: 'date' }),
    'date ::= [0-9] [0-9] [0-9] [0-9] "-" [0-9] [0-9] "-" [0-9] [0-9]'
  );
});

test('hex color', () => {
  assert.equal(
    g('#[0-9a-fA-F]{6}'),
    'root ::= "#" [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F]'
  );
});

test('enum of words', () => {
  assert.equal(g('(yes|no|maybe)'), 'root ::= ( "y" "e" "s" | "n" "o" | "m" "a" "y" "b" "e" )');
});

test('ipv4 octet group with repetition', () => {
  assert.equal(
    g('(\\d{1,3}\\.){3}\\d{1,3}'),
    'root ::= ( [0-9] [0-9]? [0-9]? "." ) ( [0-9] [0-9]? [0-9]? "." ) ( [0-9] [0-9]? [0-9]? "." ) [0-9] [0-9]? [0-9]?'
  );
});

test('optional sign then digits', () => {
  assert.equal(g('-?\\d+'), 'root ::= "-"? [0-9]+');
});

test('word characters with star', () => {
  assert.equal(g('\\w*'), 'root ::= ( [0-9A-Za-z] | "_" )*');
});

test('whitespace-separated tokens', () => {
  assert.equal(
    g('\\w+\\s\\w+'),
    'root ::= ( [0-9A-Za-z] | "_" )+ ( " " | "\\t" | "\\n" | "\\r" ) ( [0-9A-Za-z] | "_" )+'
  );
});

test('every generated grammar defines a root rule', () => {
  for (const p of ['a', '\\d+', '[a-z]{2,5}', '(a|b)*', 'x?y?z?']) {
    assert.match(regexToGbnf(p), /^root ::= /m);
  }
});
