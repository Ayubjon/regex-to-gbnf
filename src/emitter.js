// Emits a GBNF grammar expression from a regex AST (see parser.js).
//
// GBNF reference: https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md
//
// Design notes:
//   - Literal characters become double-quoted strings ("a").
//   - PCRE shorthands (\d \w \s ...) are expanded into explicit ranges/chars,
//     which is exactly what llama.cpp's own JSON-Schema converter cannot do.
//   - Negated classes are emitted as a single [^...] bracket; positive classes
//     mixing ranges and chars become an explicit ( [a-z] | "_" ) union so we
//     never depend on ambiguous in-bracket escaping for literals.

const STRING_ESCAPES = {
  '\\': '\\\\',
  '"': '\\"',
  '\n': '\\n',
  '\t': '\\t',
  '\r': '\\r',
  '\f': '\\f',
  '\v': '\\v',
  '\0': '\\0',
};

const CLASS_ESCAPES = {
  '\\': '\\\\',
  ']': '\\]',
  '^': '\\^',
  '-': '\\-',
  '\n': '\\n',
  '\t': '\\t',
  '\r': '\\r',
};

function quote(value) {
  const body = [...value].map((ch) => STRING_ESCAPES[ch] ?? ch).join('');
  return `"${body}"`;
}

function escClassChar(ch) {
  return CLASS_ESCAPES[ch] ?? ch;
}

function emitClass(node) {
  const ranges = node.items.filter((i) => i.type === 'range');
  const chars = node.items.filter((i) => i.type === 'char');

  if (node.negated) {
    const inside = node.items
      .map((i) =>
        i.type === 'range'
          ? `${escClassChar(i.from)}-${escClassChar(i.to)}`
          : escClassChar(i.value)
      )
      .join('');
    return `[^${inside}]`;
  }

  const alts = [];
  if (ranges.length) {
    alts.push(`[${ranges.map((r) => `${escClassChar(r.from)}-${escClassChar(r.to)}`).join('')}]`);
  }
  for (const c of chars) alts.push(quote(c.value));

  if (alts.length === 0) return '""';
  if (alts.length === 1) return alts[0];
  return `( ${alts.join(' | ')} )`;
}

// Returns an expression safe to attach a quantifier to (parenthesized if compound).
function atom(node, opts) {
  switch (node.type) {
    case 'char':
    case 'class':
    case 'dot':
    case 'empty':
    case 'group':
      return emit(node, opts);
    default:
      return `( ${emit(node, opts)} )`;
  }
}

function emitRepeat(node, opts) {
  const a = atom(node.node, opts);
  const tokens = [];
  for (let i = 0; i < node.min; i++) tokens.push(a);
  if (node.max === null) {
    tokens.push(`${a}*`);
  } else {
    for (let i = node.min; i < node.max; i++) tokens.push(`${a}?`);
  }
  if (tokens.length === 0) return '""';
  return tokens.join(' ');
}

/**
 * Emit a GBNF expression string for an AST node.
 * @param {object} node
 * @param {{dotAll?: boolean}} [opts]
 * @returns {string}
 */
export function emit(node, opts = {}) {
  switch (node.type) {
    case 'char':
      return quote(node.value);
    case 'class':
      return emitClass(node);
    case 'dot':
      return opts.dotAll ? '( [^\\n] | "\\n" )' : '[^\\n]';
    case 'empty':
      return '""';
    case 'group':
      return `( ${emit(node.node, opts)} )`;
    case 'concat':
      return node.parts
        .map((p) => (p.type === 'alt' ? atom(p, opts) : emit(p, opts)))
        .join(' ');
    case 'alt':
      return node.options.map((o) => emit(o, opts)).join(' | ');
    case 'star':
      return `${atom(node.node, opts)}*`;
    case 'plus':
      return `${atom(node.node, opts)}+`;
    case 'opt':
      return `${atom(node.node, opts)}?`;
    case 'repeat':
      return emitRepeat(node, opts);
    default:
      throw new Error(`Unknown node type: ${node.type}`);
  }
}
