import { describe, it, expect } from 'vitest';
import { parseSGF, generateSGF } from '../';

// ============================================================
// Basic Parsing
// ============================================================
describe('parseSGF — basic', () => {
  it('parses a simple game with no moves', () => {
    const tree = parseSGF('(;GM[1]SZ[19]KM[7.5])');
    expect(tree.data.GM).toBe('1');
    expect(tree.data.SZ).toBe('19');
    expect(tree.data.KM).toBe('7.5');
    expect(tree.children).toHaveLength(0);
  });

  it('parses a game with moves — chain structure', () => {
    const tree = parseSGF('(;GM[1]SZ[19];B[pd];W[dp])');
    expect(tree.data.GM).toBe('1');
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0].data.B).toBe('pd');
    expect(tree.children[0].children).toHaveLength(1);
    expect(tree.children[0].children[0].data.W).toBe('dp');
  });

  it('parses a game with many moves in a chain', () => {
    const tree = parseSGF('(;GM[1]SZ[19];B[aa];W[bb];B[cc];W[dd];B[ee])');
    let node = tree;
    let count = 0;
    while (node.children.length > 0) {
      count++;
      node = node.children[0];
    }
    expect(count).toBe(5);
  });

  it('handles multiple properties on a node', () => {
    const tree = parseSGF('(;GM[1]SZ[19]PB[Black]PW[White]RE[W+R])');
    expect(tree.data.PB).toBe('Black');
    expect(tree.data.PW).toBe('White');
    expect(tree.data.RE).toBe('W+R');
  });

  it('handles empty property values', () => {
    const tree = parseSGF('(;GM[1]C[])');
    expect(tree.data.C).toBe('');
  });
});

// ============================================================
// Escaped Characters
// ============================================================
describe('parseSGF — escaped characters', () => {
  it('handles escaped bracket in value', () => {
    const tree = parseSGF('(;GM[1];C[hello \\] world])');
    expect(tree.children[0].data.C).toBe('hello ] world');
  });

  it('handles multiple escaped characters', () => {
    const tree = parseSGF('(;GM[1];C[a\\]b\\]c])');
    expect(tree.children[0].data.C).toBe('a]b]c');
  });

  it('handles backslash at end of value', () => {
    const tree = parseSGF('(;GM[1];C[trailing\\\\])');
    expect(tree.children[0].data.C).toBe('trailing\\');
  });
});

// ============================================================
// Branching (Variations)
// ============================================================
describe('parseSGF — branching', () => {
  it('parses a simple variation', () => {
    const tree = parseSGF('(;GM[1]SZ[19];B[aa](;W[bb])(;W[cc]))');
    expect(tree.children).toHaveLength(1); // B[aa]
    const bMove = tree.children[0];
    expect(bMove.data.B).toBe('aa');
    expect(bMove.children).toHaveLength(2); // two variations
    expect(bMove.children[0].data.W).toBe('bb');
    expect(bMove.children[1].data.W).toBe('cc');
  });

  it('parses variations with continuation', () => {
    const tree = parseSGF('(;GM[1];B[aa](;W[bb];B[cc])(;W[dd];B[ee]))');
    const bMove = tree.children[0];
    expect(bMove.children).toHaveLength(2);
    // Variation 1: W[bb] -> B[cc]
    expect(bMove.children[0].data.W).toBe('bb');
    expect(bMove.children[0].children[0].data.B).toBe('cc');
    // Variation 2: W[dd] -> B[ee]
    expect(bMove.children[1].data.W).toBe('dd');
    expect(bMove.children[1].children[0].data.B).toBe('ee');
  });

  it('parses complex nested variations', () => {
    const sgf = '(;GM[1];B[aa](;W[bb](;B[cc])(;B[dd]))(;W[ee]))';
    const tree = parseSGF(sgf);
    const bMove = tree.children[0];
    expect(bMove.children).toHaveLength(2);
    expect(bMove.children[0].children).toHaveLength(2); // W[bb] has two sub-variations
  });
});

// ============================================================
// Error Handling
// ============================================================
describe('parseSGF — errors', () => {
  it('rejects non-SGF strings', () => {
    expect(() => parseSGF('not sgf')).toThrow();
  });

  it('rejects empty string', () => {
    expect(() => parseSGF('')).toThrow();
  });

  it('rejects files exceeding maxSize', () => {
    const big = '(' + ';'.repeat(10000) + ')';
    expect(() => parseSGF(big, { maxSize: 100 })).toThrow();
  });
});

// ============================================================
// Strict Mode
// ============================================================
describe('parseSGF — strict mode', () => {
  it('accepts valid SGF in strict mode', () => {
    const tree = parseSGF('(;GM[1]SZ[19])', { strict: true });
    expect(tree.data.GM).toBe('1');
    expect(tree.data.SZ).toBe('19');
  });

  it('rejects SGF without GM in strict mode', () => {
    expect(() => parseSGF('(;SZ[19])', { strict: true })).toThrow();
  });

  it('rejects SGF without SZ in strict mode', () => {
    expect(() => parseSGF('(;GM[1])', { strict: true })).toThrow();
  });

  it('accepts without strict mode (no validation)', () => {
    const tree = parseSGF('(;ABC[1])');
    expect(tree.data.ABC).toBe('1');
  });
});

// ============================================================
// Whitespace Handling
// ============================================================
describe('parseSGF — whitespace', () => {
  it('handles SGF with extra whitespace', () => {
    const tree = parseSGF('(;GM[1]  SZ[19]  ;  B[aa]  )');
    expect(tree.data.GM).toBe('1');
    expect(tree.data.SZ).toBe('19');
    expect(tree.children[0].data.B).toBe('aa');
  });

  it('handles multiline SGF', () => {
    const sgf = `(
      ;GM[1]
      SZ[19]
      ;B[aa]
      ;W[bb]
    )`;
    const tree = parseSGF(sgf);
    expect(tree.data.GM).toBe('1');
    expect(tree.children[0].data.B).toBe('aa');
    expect(tree.children[0].children[0].data.W).toBe('bb');
  });
});

// ============================================================
// Generation
// ============================================================
describe('generateSGF', () => {
  it('generates a simple game', () => {
    const tree = parseSGF('(;GM[1]SZ[19];B[pd];W[dp])');
    const generated = generateSGF(tree);
    expect(generated).toContain('GM[1]');
    expect(generated).toContain('B[pd]');
    expect(generated).toContain('W[dp]');
  });

  it('wraps output in parentheses', () => {
    const tree = parseSGF('(;GM[1])');
    const generated = generateSGF(tree);
    expect(generated.startsWith('(')).toBe(true);
    expect(generated.endsWith(')')).toBe(true);
  });

  it('pretty-prints with indentation', () => {
    const tree = parseSGF('(;GM[1];B[aa])');
    const pretty = generateSGF(tree, { pretty: true, indent: '  ' });
    expect(pretty).toContain('\n');
    expect(pretty).toContain('  ;');
  });
});

// ============================================================
// Roundtrip
// ============================================================
describe('SGF roundtrip', () => {
  it('maintains data integrity — simple game', () => {
    const input = '(;GM[1]SZ[19]KM[6.5]RE[B+Resign];B[qd];W[dc];B[cq];W[cp])';
    const pass1 = generateSGF(parseSGF(input));
    const pass2 = generateSGF(parseSGF(pass1));
    expect(pass1).toBe(pass2);
  });

  it('roundtrip preserves game metadata', () => {
    const input = '(;GM[1]SZ[19]KM[7.5]PB[AlphaGo]PW[Lee Sedol]RE[W+R])';
    const tree = parseSGF(input);
    const generated = generateSGF(tree);
    const reparsed = parseSGF(generated);
    expect(reparsed.data.PB).toBe('AlphaGo');
    expect(reparsed.data.PW).toBe('Lee Sedol');
    expect(reparsed.data.RE).toBe('W+R');
  });

  it('roundtrip with branching', () => {
    const input = '(;GM[1]SZ[19];B[aa](;W[bb])(;W[cc]))';
    const generated = generateSGF(parseSGF(input));
    const reparsed = parseSGF(generated);
    expect(reparsed.children[0].data.B).toBe('aa');
    expect(reparsed.children[0].children.length).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================
// Real-world SGF Samples
// ============================================================
describe('parseSGF — real-world', () => {
  it('parses a full game with annotations', () => {
    const sgf = '(;GM[1]FF[4]CA[UTF-8]SZ[19]KM[6.5]PB[Player1]PW[Player2]' +
      'RE[B+R]DT[2024-01-15];B[qd];W[dc];B[cq];W[cp];B[pe];W[dp];B[qf])';
    const tree = parseSGF(sgf);
    expect(tree.data.FF).toBe('4');
    expect(tree.data.CA).toBe('UTF-8');
    expect(tree.data.DT).toBe('2024-01-15');
    const lastMove = getLastMove(tree);
    expect(lastMove?.data.B).toBe('qf');
  });

  it('parses SGF with handicap placement', () => {
    const sgf = '(;GM[1]SZ[19]HA[4]AB[pd][dp][dd][pp])';
    const tree = parseSGF(sgf);
    expect(tree.data.HA).toBe('4');
    // AB is a multi-value property; now preserved as array
    expect(tree.data.AB).toEqual(['pd', 'dp', 'dd', 'pp']);
  });
});

// ============================================================
// Helper
// ============================================================

function getLastMove(tree: any): any {
  let node = tree;
  while (node.children.length > 0) {
    node = node.children[0];
  }
  return node.children.length === 0 ? node : null;
}