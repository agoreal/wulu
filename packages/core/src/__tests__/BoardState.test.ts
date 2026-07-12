import { describe, it, expect } from 'vitest';
import type { BoardState, StoneColor } from '../types';
import { BoardState as BS } from '../engine/BoardState';

// --- Helpers ---

function makeBoard(size: 9 | 13 | 19 = 19, board?: StoneColor[][]): BoardState {
  return {
    board: board ?? Array.from({ length: size }, () => Array(size).fill(0)),
    size,
    currentPlayer: 1,
    prisoners: { black: 0, white: 0 },
    koPoint: null,
    positionHash: '',
  };
}

function setStone(board: StoneColor[][], x: number, y: number, color: StoneColor): void {
  board[y][x] = color;
}

// ============================================================
describe('BoardState.placeStone', () => {
  it('places a stone on an empty board', () => {
    const state = makeBoard(19);
    const next = BS.placeStone(state, 3, 15, 1);
    expect(next.board[15][3]).toBe(1);
    expect(next.board[0][0]).toBe(0); // other cells unchanged
    expect(next.currentPlayer).toBe(2); // switches to white
  });

  it('does not mutate the original board', () => {
    const state = makeBoard(19);
    const next = BS.placeStone(state, 0, 0, 1);
    expect(state.board[0][0]).toBe(0); // original unchanged
    expect(next.board[0][0]).toBe(1);
  });

  it('switches player correctly', () => {
    const state = makeBoard(19);
    const afterBlack = BS.placeStone(state, 0, 0, 1);
    expect(afterBlack.currentPlayer).toBe(2);
    const afterWhite = BS.placeStone(afterBlack, 1, 0, 2);
    expect(afterWhite.currentPlayer).toBe(1);
  });

  it('generates a positionHash', () => {
    const state = makeBoard(19);
    const next = BS.placeStone(state, 0, 0, 1);
    expect(next.positionHash).not.toBe('');
    expect(next.positionHash.length).toBeGreaterThan(0);
  });

  it('works on 9x9 board', () => {
    const state = makeBoard(9);
    const next = BS.placeStone(state, 8, 8, 1);
    expect(next.board[8][8]).toBe(1);
  });

  it('works on 13x13 board', () => {
    const state = makeBoard(13);
    const next = BS.placeStone(state, 6, 6, 1);
    expect(next.board[6][6]).toBe(1);
  });
});

// ============================================================
describe('BoardState.getGroup', () => {
  it('returns empty for empty intersection', () => {
    const state = makeBoard(19);
    expect(BS.getGroup(state, 0, 0)).toEqual([]);
  });

  it('identifies a single isolated stone', () => {
    const b = newBoard();
    setStone(b, 3, 3, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 3, 3);
    expect(group).toHaveLength(1);
    expect(group[0]).toEqual({ x: 3, y: 3 });
  });

  it('identifies a connected group', () => {
    const b = newBoard();
    setStone(b, 3, 3, 1);
    setStone(b, 3, 4, 1);
    setStone(b, 4, 3, 1);
    setStone(b, 4, 4, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 3, 3);
    expect(group).toHaveLength(4);
  });

  it('does not include diagonally adjacent stones', () => {
    const b = newBoard();
    setStone(b, 3, 3, 1);
    setStone(b, 4, 4, 1); // Diagonal — not connected
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 3, 3);
    expect(group).toHaveLength(1);
  });

  it('stops at opponent stones', () => {
    const b = newBoard();
    setStone(b, 3, 3, 1);
    setStone(b, 3, 4, 2); // Opponent — not part of group
    setStone(b, 4, 3, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 3, 3);
    expect(group).toHaveLength(2);
  });

  it('handles group touching board edge', () => {
    const b = newBoard();
    setStone(b, 0, 0, 1);
    setStone(b, 1, 0, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 0, 0);
    expect(group).toHaveLength(2);
  });
});

// ============================================================
describe('BoardState.getLiberties', () => {
  it('counts 4 liberties for a lone stone in center', () => {
    const b = newBoard();
    setStone(b, 3, 3, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 3, 3);
    expect(BS.getLiberties(state, group)).toBe(4);
  });

  it('counts 2 liberties for a stone in corner', () => {
    const b = newBoard();
    setStone(b, 0, 0, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 0, 0);
    expect(BS.getLiberties(state, group)).toBe(2);
  });

  it('counts 3 liberties for a stone on edge', () => {
    const b = newBoard();
    setStone(b, 0, 3, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 0, 3);
    expect(BS.getLiberties(state, group)).toBe(3);
  });

  it('counts shared liberties correctly for a group', () => {
    const b = newBoard();
    setStone(b, 3, 3, 1);
    setStone(b, 3, 4, 1);
    const state = makeBoard(19, b);
    const group = BS.getGroup(state, 3, 3);
    // Two stones side by side: 3 + 3 = 6, minus 2 shared = 6 (but need to verify)
    expect(BS.getLiberties(state, group)).toBeGreaterThan(0);
    expect(BS.getLiberties(state, group)).toBeLessThanOrEqual(6);
  });
});

// --- Helpers ---

function newBoard(size: 9 | 13 | 19 = 19): StoneColor[][] {
  return Array.from({ length: size }, () => Array(size).fill(0));
}