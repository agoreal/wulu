import { describe, it, expect, beforeEach } from 'vitest';
import { createPuzzleManager, PuzzleManager } from '../PuzzleManager';
import type { PuzzleDefinition } from '../PuzzleManager';

// SGF for a simple corner tsumego:
// Black to play, capture the white stone at (1,0)
// (;AB[aa][ba]AW[ab]C[Black to capture the white stone])
const SIMPLE_SGF = `(;AB[aa][ba]AW[ab]C[Black to capture the white stone](;B[bb])(;B[ac]C[Wrong]))`;

// SGF with multi-step solution
const MULTI_STEP_SGF = `(;AB[dd][de][ed][ee]AW[cc][cd][ce][dc][ec][fc][fd][fe][ff]C[Find the only move to live](;B[df];W[ef];B[cf])(;B[ef]C[Wrong direction]))`;

describe('PuzzleManager', () => {
  let manager: PuzzleManager;

  beforeEach(() => {
    manager = createPuzzleManager();
  });

  // --- Loading ---

  it('loads a puzzle from SGF', () => {
    const puzzle = manager.loadPuzzle(SIMPLE_SGF, {
      id: 'test-1',
      title: 'Corner Capture',
      difficulty: 'beginner',
      firstPlayer: 1,
    });
    expect(puzzle.metadata.id).toBe('test-1');
    expect(puzzle.solutionPaths.size).toBeGreaterThan(0);
    expect(puzzle.initialSGF).toContain('AB');
    expect(puzzle.initialSGF).toContain('AW');
  });

  it('loads a simple puzzle without SGF', () => {
    const puzzle = manager.loadSimple(
      { id: 'simple-1', title: 'Simple', difficulty: 'beginner', firstPlayer: 1 },
      'AB[aa]',
      'B[bb]',
    );
    expect(puzzle.solutionPaths.has('B[bb]')).toBe(true);
    expect(puzzle.solutionPaths.size).toBe(1);
  });

  it('loads a puzzle with multiple solution paths', () => {
    const puzzle = manager.loadSimple(
      { id: 'multi-1', title: 'Multi Path', difficulty: 'intermediate', firstPlayer: 1 },
      'AB[aa]',
      'B[bb];W[cc]',
      'B[bc];W[cb]',
    );
    expect(puzzle.solutionPaths.size).toBe(2);
  });

  // --- Starting ---

  it('starts a puzzle session', () => {
    manager.loadPuzzle(SIMPLE_SGF, {
      id: 'test-1',
      title: 'Corner Capture',
      difficulty: 'beginner',
      firstPlayer: 1,
    });
    const puzzle = manager.start('test-1');
    expect(puzzle).toBeDefined();
    expect(manager.getCurrent()).toBe(puzzle);
    expect(manager.getMoveCount()).toBe(0);
  });

  it('throws when starting unknown puzzle', () => {
    expect(() => manager.start('nonexistent')).toThrow('[Puzzle] Puzzle not found');
  });

  // --- Verification ---

  it('verifies a correct move', () => {
    manager.loadSimple(
      { id: 'v-1', title: 'Verify', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa]',
    );
    manager.start('v-1');
    const result = manager.verifyMove('B[aa]');
    expect(result.status).toBe('correct');
    expect(result.message).toContain('正确');
  });

  it('verifies an incorrect move', () => {
    manager.loadSimple(
      { id: 'v-2', title: 'Verify', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa]',
    );
    manager.start('v-2');
    const result = manager.verifyMove('B[bb]');
    expect(result.status).toBe('incorrect');
  });

  it('tracks multi-step solution progress', () => {
    manager.loadSimple(
      { id: 'ms-1', title: 'Multi Step', difficulty: 'intermediate', firstPlayer: 1 },
      '',
      'B[aa];W[bb];B[cc]',
    );
    manager.start('ms-1');

    // Step 1
    const r1 = manager.verifyMove('B[aa]');
    expect(r1.status).toBe('ongoing');
    expect(r1.hint).toBe('W[bb]');

    // Step 2
    const r2 = manager.verifyMove('W[bb]');
    expect(r2.status).toBe('ongoing');
    expect(r2.hint).toBe('B[cc]');

    // Step 3 — complete
    const r3 = manager.verifyMove('B[cc]');
    expect(r3.status).toBe('correct');
    expect(manager.getMoveCount()).toBe(3);
  });

  it('detects wrong move from wrongMoves map', () => {
    manager.loadPuzzle(SIMPLE_SGF, {
      id: 'wrong-1',
      title: 'Wrong Move',
      difficulty: 'beginner',
      firstPlayer: 1,
    });
    manager.start('wrong-1');

    // The wrong move path is B[ac] with C[Wrong]
    const result = manager.verifyMove('B[ac]');
    expect(result.status).toBe('incorrect');
    expect(result.message).toContain('Wrong');
  });

  it('returns incorrect for unknown move outside wrongMoves', () => {
    manager.loadSimple(
      { id: 'unk-1', title: 'Unknown', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa]',
    );
    manager.start('unk-1');
    const result = manager.verifyMove('W[zz]');
    expect(result.status).toBe('incorrect');
    expect(result.message).toContain('不是正确解法');
  });

  // --- Hints ---

  it('getHint returns the next move', () => {
    manager.loadSimple(
      { id: 'hint-1', title: 'Hint', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa];W[bb]',
    );
    manager.start('hint-1');
    manager.verifyMove('B[aa]');
    const hint = manager.getHint();
    expect(hint).toBe('W[bb]');
  });

  it('getHint returns null when no puzzle loaded', () => {
    const hint = manager.getHint();
    expect(hint).toBeNull();
  });

  // --- Reset ---

  it('reset clears move history', () => {
    manager.loadSimple(
      { id: 'rst-1', title: 'Reset', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa];W[bb]',
    );
    manager.start('rst-1');
    manager.verifyMove('B[aa]');
    expect(manager.getMoveCount()).toBe(1);
    manager.reset();
    expect(manager.getMoveCount()).toBe(0);
  });

  // --- Listing ---

  it('listPuzzles returns all puzzles', () => {
    manager.loadSimple(
      { id: 'a', title: 'A', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa]',
    );
    manager.loadSimple(
      { id: 'b', title: 'B', difficulty: 'advanced', firstPlayer: 1 },
      '',
      'B[bb]',
    );
    const all = manager.listPuzzles();
    expect(all).toHaveLength(2);
  });

  it('getByDifficulty filters puzzles', () => {
    manager.loadSimple(
      { id: 'a', title: 'A', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa]',
    );
    manager.loadSimple(
      { id: 'b', title: 'B', difficulty: 'advanced', firstPlayer: 1 },
      '',
      'B[bb]',
    );
    manager.loadSimple(
      { id: 'c', title: 'C', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[cc]',
    );
    const beginners = manager.getByDifficulty('beginner');
    expect(beginners).toHaveLength(2);
  });

  it('getCurrent returns null when no puzzle started', () => {
    expect(manager.getCurrent()).toBeNull();
  });

  // --- Edge cases ---

  it('verifyMove returns incorrect when no puzzle loaded', () => {
    const result = manager.verifyMove('B[aa]');
    expect(result.status).toBe('incorrect');
    expect(result.message).toBe('No puzzle loaded');
  });

  it('handles puzzle with single moves solution', () => {
    manager.loadSimple(
      { id: 'single', title: 'Single', difficulty: 'beginner', firstPlayer: 1 },
      '',
      'B[aa]',
    );
    manager.start('single');
    const result = manager.verifyMove('B[aa]');
    expect(result.status).toBe('correct');
  });

  it('handles empty SGF gracefully', () => {
    expect(() => {
      manager.loadPuzzle('', {
        id: 'empty',
        title: 'Empty',
        difficulty: 'beginner',
        firstPlayer: 1,
      });
    }).toThrow();
  });
});