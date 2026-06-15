// Recursive-descent parser for a useful subset of regular expressions.
// Produces an AST consumed by the GBNF emitter.
//
// Supported syntax:
//   literals, escaped metacharacters (\. \* \( ... ), \n \t \r
//   . (dot)                       -> { type: 'dot' }
//   character classes [abc] [a-z] [^...]
//   shorthands \d \D \w \W \s \S  -> class nodes (expanded ranges)
//   quantifiers * + ? {n} {n,} {n,m}  (lazy '?' suffix is accepted and ignored)
//   groups ( ) and non-capturing (?: )
//   alternation a|b
//   anchors ^ $  -> { type: 'empty' } (no-op, the whole root is matched)

// Predefined shorthand item sets (kept to the common, GBNF-safe definitions).
const DIGIT = [{ type: 'range', from: '0', to: '9' }];
const WORD = [
  { type: 'range', from: '0', to: '9' },
  { type: 'range', from: 'A', to: 'Z' },
  { type: 'range', from: 'a', to: 'z' },
  { type: 'char', value: '_' },
];
const SPACE = [
  { type: 'char', value: ' ' },
  { type: 'char', value: '\t' },
  { type: 'char', value: '\n' },
  { type: 'char', value: '\r' },
];

const SIMPLE_ESCAPES = { n: '\n', t: '\t', r: '\r', f: '\f', v: '\v', '0': '\0' };

class Parser {
  constructor(src) {
    this.src = src;
    this.pos = 0;
  }

  peek() {
    return this.src[this.pos];
  }

  next() {
    return this.src[this.pos++];
  }

  eof() {
    return this.pos >= this.src.length;
  }

  parse() {
    const node = this.parseAlternation();
    if (!this.eof()) {
      throw new Error(`Unexpected character '${this.peek()}' at position ${this.pos}`);
    }
    return node;
  }

  parseAlternation() {
    const options = [this.parseConcat()];
    while (this.peek() === '|') {
      this.next();
      options.push(this.parseConcat());
    }
    return options.length === 1 ? options[0] : { type: 'alt', options };
  }

  parseConcat() {
    const parts = [];
    while (!this.eof() && this.peek() !== '|' && this.peek() !== ')') {
      parts.push(this.parseQuantified());
    }
    if (parts.length === 1) return parts[0];
    return { type: 'concat', parts };
  }

  parseQuantified() {
    const atom = this.parseAtom();
    const c = this.peek();
    let wrapped = atom;
    if (c === '*') {
      this.next();
      wrapped = { type: 'star', node: atom };
    } else if (c === '+') {
      this.next();
      wrapped = { type: 'plus', node: atom };
    } else if (c === '?') {
      this.next();
      wrapped = { type: 'opt', node: atom };
    } else if (c === '{') {
      const repeat = this.tryParseBrace(atom);
      if (repeat) wrapped = repeat;
      else return atom; // '{' that is not a valid quantifier is a literal (handled in atom)
    }
    // Accept and ignore a lazy/possessive suffix.
    if (this.peek() === '?' || this.peek() === '+') this.next();
    return wrapped;
  }

  tryParseBrace(atom) {
    const start = this.pos;
    this.next(); // consume '{'
    let min = '';
    while (/[0-9]/.test(this.peek() || '')) min += this.next();
    let max = min;
    let openEnded = false;
    if (this.peek() === ',') {
      this.next();
      max = '';
      while (/[0-9]/.test(this.peek() || '')) max += this.next();
      openEnded = max === '';
    }
    if (this.peek() !== '}' || min === '') {
      this.pos = start; // not a quantifier, backtrack
      return null;
    }
    this.next(); // consume '}'
    return {
      type: 'repeat',
      node: atom,
      min: Number(min),
      max: openEnded ? null : Number(max),
    };
  }

  parseAtom() {
    const c = this.peek();
    if (c === '(') return this.parseGroup();
    if (c === '[') return this.parseClass();
    if (c === '.') {
      this.next();
      return { type: 'dot' };
    }
    if (c === '^' || c === '$') {
      this.next();
      return { type: 'empty' };
    }
    if (c === '\\') return this.parseEscape();
    if (c === ')') {
      throw new Error(`Unexpected ')' at position ${this.pos}`);
    }
    this.next();
    return { type: 'char', value: c };
  }

  parseGroup() {
    this.next(); // consume '('
    // Skip non-capturing / lookaround prefixes we treat as plain groups.
    if (this.peek() === '?') {
      this.next();
      if (this.peek() === ':') this.next();
    }
    const node = this.parseAlternation();
    if (this.peek() !== ')') {
      throw new Error(`Unclosed group: expected ')' at position ${this.pos}`);
    }
    this.next(); // consume ')'
    return { type: 'group', node };
  }

  parseEscape() {
    this.next(); // consume '\\'
    if (this.eof()) throw new Error('Trailing backslash');
    const c = this.next();
    switch (c) {
      case 'd':
        return { type: 'class', negated: false, items: DIGIT };
      case 'D':
        return { type: 'class', negated: true, items: DIGIT };
      case 'w':
        return { type: 'class', negated: false, items: WORD };
      case 'W':
        return { type: 'class', negated: true, items: WORD };
      case 's':
        return { type: 'class', negated: false, items: SPACE };
      case 'S':
        return { type: 'class', negated: true, items: SPACE };
      default:
        if (Object.prototype.hasOwnProperty.call(SIMPLE_ESCAPES, c)) {
          return { type: 'char', value: SIMPLE_ESCAPES[c] };
        }
        return { type: 'char', value: c };
    }
  }

  parseClass() {
    this.next(); // consume '['
    let negated = false;
    if (this.peek() === '^') {
      negated = true;
      this.next();
    }
    const items = [];
    while (!this.eof() && this.peek() !== ']') {
      let from;
      if (this.peek() === '\\') {
        const esc = this.parseClassEscape();
        if (Array.isArray(esc)) {
          // shorthand expands to multiple items
          items.push(...esc);
          continue;
        }
        from = esc;
      } else {
        from = this.next();
      }
      // range?
      if (this.peek() === '-' && this.src[this.pos + 1] !== ']' && this.pos + 1 < this.src.length) {
        this.next(); // consume '-'
        let to;
        if (this.peek() === '\\') {
          const esc = this.parseClassEscape();
          to = Array.isArray(esc) ? null : esc;
        } else {
          to = this.next();
        }
        if (to === null) {
          items.push({ type: 'char', value: from }, { type: 'char', value: '-' });
        } else {
          items.push({ type: 'range', from, to });
        }
      } else {
        items.push({ type: 'char', value: from });
      }
    }
    if (this.peek() !== ']') {
      throw new Error(`Unclosed character class: expected ']' at position ${this.pos}`);
    }
    this.next(); // consume ']'
    return { type: 'class', negated, items };
  }

  parseClassEscape() {
    this.next(); // consume '\\'
    if (this.eof()) throw new Error('Trailing backslash in character class');
    const c = this.next();
    switch (c) {
      case 'd':
        return DIGIT.slice();
      case 'w':
        return WORD.slice();
      case 's':
        return SPACE.slice();
      default:
        if (Object.prototype.hasOwnProperty.call(SIMPLE_ESCAPES, c)) {
          return SIMPLE_ESCAPES[c];
        }
        return c;
    }
  }
}

/**
 * Parse a regular expression string into an AST.
 * @param {string} pattern
 * @returns {object} AST node
 */
export function parse(pattern) {
  if (typeof pattern !== 'string') {
    throw new TypeError('pattern must be a string');
  }
  return new Parser(pattern).parse();
}
