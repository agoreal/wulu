import type { SGFGameTree, GenerateOptions } from './types';

/**
 * Generate an SGF string from a game tree.
 */
export function generateSGF(tree: SGFGameTree, options: GenerateOptions = {}): string {
  const { pretty = false, indent = '  ' } = options;
  const sep = pretty ? '\n' : '';
  return '(' + sep + formatNode(tree, 0, pretty, indent) + sep + ')';
}

function formatNode(node: SGFGameTree, depth: number, pretty: boolean, indent: string): string {
  const prefix = pretty ? indent.repeat(depth) : '';
  const newline = pretty ? '\n' : '';

  let result = prefix + ';';

  for (const [key, value] of Object.entries(node.data)) {
    if (Array.isArray(value)) {
      for (const v of value) {
        result += `${key}[${v === '' ? '' : escapeValue(v)}]`;
      }
    } else if (value === '') {
      result += `${key}[]`;
    } else {
      result += `${key}[${escapeValue(value)}]`;
    }
  }

  if (node.children.length > 0) {
    // First child = sequential continuation (no wrapping)
    result += newline + formatNode(node.children[0], depth + 1, pretty, indent);

    // Remaining children = variations (wrapped in ())
    for (let i = 1; i < node.children.length; i++) {
      result += newline + prefix + '(' + newline;
      result += formatNode(node.children[i], depth + 1, pretty, indent);
      result += newline + prefix + ')';
    }
  }

  return result;
}

function escapeValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\]/g, '\\]');
}