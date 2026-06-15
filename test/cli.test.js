import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, '..', 'bin', 'cli.js');

function run(args, input) {
  return execFileSync('node', [CLI, ...args], {
    input: input ?? '',
    encoding: 'utf8',
  });
}

test('converts a pattern given as an argument', () => {
  const out = run(['[a-z]+']);
  assert.match(out, /root ::= \[a-z\]\+/);
});

test('reads a pattern from stdin when no argument is given', () => {
  const out = run([], '\\d{3}');
  assert.match(out, /root ::= \[0-9\] \[0-9\] \[0-9\]/);
});

test('--no-header suppresses the comment header', () => {
  const out = run(['--no-header', 'a']).trim();
  assert.equal(out, 'root ::= "a"');
});

test('--root sets the root rule name', () => {
  const out = run(['--no-header', '--root', 'phone', '\\d']).trim();
  assert.equal(out, 'phone ::= [0-9]');
});

test('--dotall makes dot match newlines', () => {
  const out = run(['--no-header', '--dotall', '.']).trim();
  assert.equal(out, 'root ::= ( [^\\n] | "\\n" )');
});

test('--help prints usage and exits 0', () => {
  const out = run(['--help']);
  assert.match(out, /Usage/);
  assert.match(out, /regex-to-gbnf/);
});

test('--version prints a semver', () => {
  const out = run(['--version']).trim();
  assert.match(out, /^\d+\.\d+\.\d+$/);
});

test('exits non-zero on an invalid pattern', () => {
  assert.throws(() => run(['(unclosed']), /Error|status 1|Command failed/);
});
