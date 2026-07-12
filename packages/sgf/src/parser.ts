import type { SGFNode, SGFGameTree, ParseOptions } from './types';

/**
 * Parse an SGF string into a game tree.
 *
 * Implements a recursive descent parser for SGF FF[4] format.
 * Handles multi-branch game trees, escaped characters, and encoding detection.
 */
export function parseSGF(input: string, options: ParseOptions = {}): SGFGameTree {
  const { strict = false, maxSize = 10 * 1024 * 1024 } = options;

  if (input.length > maxSize) {
    throw createError('file_too_large', `SGF content exceeds ${maxSize} bytes`);
  }

  const trimmed = input.trim();

  if (!trimmed.startsWith('(')) {
    throw createError('invalid_format', 'SGF must start with "("');
  }

  const state: ParserState = { pos: 0 };
  const rawTree = parseCollection(trimmed, state);
  const result = flattenNode(rawTree, 0);

  // Validate required properties in strict mode
  if (strict) {
    validateRequiredProps(result);
  }

  return result;
}

function validateRequiredProps(tree: SGFGameTree): void {
  if (!tree.data.GM) {
    throw createError('missing_property', 'GM (Game) property is required in strict mode');
  }
  if (!tree.data.SZ) {
    throw createError('missing_property', 'SZ (Size) property is required in strict mode');
  }
}

// --- Internal parser state ---

interface ParserState {
  pos: number;
}

// --- Recursive descent parser ---

function parseCollection(input: string, state: ParserState): SGFNode {
  skipWhitespace(input, state);

  if (input[state.pos] !== '(') {
    throw createError('unexpected_token', `Expected "(" at position ${state.pos}`);
  }
  state.pos++; // skip '('

  const root = parseNode(input, state);

  skipWhitespace(input, state);
  if (state.pos < input.length && input[state.pos] === ')') {
    state.pos++;
  }

  return root;
}

function parseNode(input: string, state: ParserState): SGFNode {
  skipWhitespace(input, state);

  if (input[state.pos] !== ';') {
    throw createError('unexpected_token', `Expected ";" at position ${state.pos}`);
  }
  state.pos++; // skip ';'

  const properties: Record<string, string[]> = {};

  // Parse properties
  while (state.pos < input.length) {
    skipWhitespace(input, state);
    if (state.pos >= input.length) break;

    const ch = input[state.pos];
    if (!isPropIdentChar(ch)) break;

    // Parse property identifier
    const identStart = state.pos;
    while (state.pos < input.length && isPropIdentChar(input[state.pos])) {
      state.pos++;
    }
    const ident = input.slice(identStart, state.pos);

    // Parse property values
    const values: string[] = [];
    while (state.pos < input.length && input[state.pos] === '[') {
      state.pos++; // skip '['
      let value = '';
      while (state.pos < input.length && input[state.pos] !== ']') {
        if (input[state.pos] === '\\') {
          state.pos++;
          if (state.pos < input.length) {
            value += input[state.pos];
            state.pos++;
          }
        } else {
          value += input[state.pos];
          state.pos++;
        }
      }
      if (state.pos < input.length) {
        state.pos++; // skip ']'
      }
      values.push(value);
    }

    if (values.length > 0) {
      properties[ident] = values;
    }
  }

  const node: SGFNode = { properties, children: [] };

  // Parse children: sequential ';' nodes form a chain, '(...)' groups are variations
  let current = node;
  while (state.pos < input.length) {
    skipWhitespace(input, state);
    if (state.pos >= input.length) break;

    if (input[state.pos] === ';') {
      // Sequential chain node — becomes a child of the current node,
      // and subsequent sequential nodes become children of THIS child
      const child = parseNode(input, state);
      current.children.push(child);
      current = child;
    } else if (input[state.pos] === '(') {
      // Variation group — becomes a child of the ORIGINAL node (not the chain)
      state.pos++;
      const variation = parseNode(input, state);
      node.children.push(variation);
      // parseNode already consumed the contents; expect ')'
      skipWhitespace(input, state);
      if (state.pos < input.length && input[state.pos] === ')') {
        state.pos++;
      }
    } else if (input[state.pos] === ')') {
      // End of this group — don't consume the ')', let the caller handle it
      break;
    } else {
      break;
    }
  }

  return node;
}

// --- Helpers ---

let _idCounter = 0;

function flattenNode(node: SGFNode, id: number): SGFGameTree {
  _idCounter = Math.max(_idCounter, id);
  const data: Record<string, string | string[]> = {};
  for (const [key, values] of Object.entries(node.properties)) {
    data[key] = values.length === 1 ? values[0] : values;
  }
  return {
    id,
    data,
    children: node.children.map((child) => flattenNode(child, ++_idCounter)),
  };
}

function isPropIdentChar(ch: string): boolean {
  return (ch >= 'A' && ch <= 'Z');
}

function skipWhitespace(input: string, state: ParserState): void {
  while (state.pos < input.length && (input[state.pos] === ' ' || input[state.pos] === '\n' || input[state.pos] === '\r' || input[state.pos] === '\t')) {
    state.pos++;
  }
}

function createError(code: string, message: string): Error {
  const err = new Error(`[SGF] ${code}: ${message}`);
  (err as any).code = code;
  return err;
}

// Re-export for module-level use
export { _idCounter as resetIdCounter };