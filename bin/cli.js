#!/usr/bin/env node
// regex-to-gbnf CLI — convert a regular expression into a GBNF grammar.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { regexToGbnf } from '../index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const HELP = `regex-to-gbnf — convert a regular expression into a GBNF grammar
for constrained decoding with llama.cpp and local LLMs.

Usage:
  regex-to-gbnf [options] '<pattern>'
  echo '<pattern>' | regex-to-gbnf [options]

Options:
  -r, --root <name>   Name of the top-level rule (default: root)
  -s, --dotall        Make '.' also match newline characters
  -o, --out <file>    Write the grammar to a file instead of stdout
      --no-header     Omit the generated-by/comment header
  -h, --help          Show this help
  -v, --version       Print the version

Examples:
  regex-to-gbnf '\\d{3}-\\d{4}'
  regex-to-gbnf --root date '\\d{4}-\\d{2}-\\d{2}'
  regex-to-gbnf '[a-z0-9._]+@[a-z]+\\.[a-z]{2,3}' -o email.gbnf
`;

function readVersion() {
  try {
    const pkg = JSON.parse(readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    return pkg.version;
  } catch {
    return '0.0.0';
  }
}

function parseArgs(argv) {
  const opts = { rootName: 'root', dotAll: false, header: true, out: null };
  let pattern = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '-v':
      case '--version':
        opts.version = true;
        break;
      case '-s':
      case '--dotall':
        opts.dotAll = true;
        break;
      case '--no-header':
        opts.header = false;
        break;
      case '-r':
      case '--root':
        opts.rootName = argv[++i];
        break;
      case '-o':
      case '--out':
        opts.out = argv[++i];
        break;
      default:
        if (arg.startsWith('-') && arg !== '-') {
          throw new Error(`Unknown option: ${arg}`);
        }
        if (pattern === null) pattern = arg;
        else throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }
  return { opts, pattern };
}

function readStdin() {
  try {
    return readFileSync(0, 'utf8').trim();
  } catch {
    return '';
  }
}

function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n\n${HELP}`);
    process.exit(2);
  }

  const { opts, pattern: argPattern } = parsed;

  if (opts.help) {
    process.stdout.write(HELP);
    return;
  }
  if (opts.version) {
    process.stdout.write(readVersion() + '\n');
    return;
  }

  const pattern = argPattern !== null ? argPattern : readStdin();
  if (!pattern) {
    process.stderr.write('Error: no pattern provided.\n\n' + HELP);
    process.exit(2);
  }

  let grammar;
  try {
    grammar = regexToGbnf(pattern, {
      rootName: opts.rootName,
      dotAll: opts.dotAll,
      header: opts.header,
    });
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(1);
  }

  if (opts.out) {
    writeFileSync(opts.out, grammar.endsWith('\n') ? grammar : grammar + '\n');
    process.stderr.write(`Wrote grammar to ${opts.out}\n`);
  } else {
    process.stdout.write(grammar + '\n');
  }
}

main();
