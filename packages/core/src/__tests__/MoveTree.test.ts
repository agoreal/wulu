import { describe, it, expect } from 'vitest';
import type { BoardState, StoneColor } from '../types';
import { MoveTree } from '../engine/MoveTree';

function makeBoard(size: 9 | 13 | 19 = 19): BoardState {
  return {
    board: Array.from({ length: size }, () => Array(size).fill(0) as StoneColor[]),
    size,
    currentPlayer: 1 as StoneColor,
    prisoners: { black: 0, white: 0 },
    koPoint: null,
    positionHash: '',
  };
}

// ============================================================
describe('MoveTree — construction', () => {
  it('creates a tree with root node', () => {
    const tree = new MoveTree(makeBoard(19));
    expect(tree.root).toBeDefined();
    expect(tree.root.move).toBeNull();
    expect(tree.current).toBe(tree.root);
  });

  it('root starts with no children', () => {
    const tree = new MoveTree(makeBoard(19));
    expect(tree.root.children).toHaveLength(0);
  });
});

// ============================================================
describe('MoveTree.addMove', () => {
  it('adds a move and advances current', () => {
    const tree = new MoveTree(makeBoard(19));
    const node = tree.addMove(3, 15, 1, [], makeBoard(19));
    expect(node.move).toEqual({ x: 3, y: 15, color: 1 });
    expect(tree.current).toBe(node);
    expect(tree.root.children).toHaveLength(1);
    expect(tree.root.children[0]).toBe(node);
  });

  it('chains multiple moves', () => {
    const tree = new MoveTree(makeBoard(19));
    tree.addMove(3, 15, 1, [], makeBoard(19));
    tree.addMove(3, 3, 2, [], makeBoard(19));
    tree.addMove(15, 15, 1, [], makeBoard(19));
    expect(tree.current.move).toEqual({ x: 15, y: 15, color: 1 });
    expect(tree.root.children).toHaveLength(1);
    expect(tree.root.children[0].children).toHaveLength(1);
    expect(tree.root.children[0].children[0].children).toHaveLength(1);
  });

  it('stores captured stones in delta', () => {
    const tree = new MoveTree(makeBoard(19));
    const node = tree.addMove(3, 15, 1, [{ x: 3, y: 14 }], makeBoard(19));
    expect(node.delta).toEqual({ captured: [{ x: 3, y: 14 }] });
  });

  it('keyframe nodes store snapshot, non-keyframe nodes do not', () => {
    const tree = new MoveTree(makeBoard(19));
    // First move (move #1) is not a keyframe (interval = 50)
    const node1 = tree.addMove(0, 0, 1, [], makeBoard(19));
    expect(node1.isKeyframe).toBe(false);
    expect(node1.snapshot).toBeNull();

    // Root is always a keyframe
    expect(tree.root.isKeyframe).toBe(true);
    expect(tree.root.snapshot).not.toBeNull();
  });

  it('getCurrentBoardState replays from keyframe', () => {
    const tree = new MoveTree(makeBoard(19));
    tree.addMove(3, 15, 1, [], makeBoard(19));
    tree.addMove(15, 3, 2, [], makeBoard(19));
    // Non-keyframe nodes should still return correct state via replay
    const state = tree.getCurrentBoardState();
    expect(state).not.toBeNull();
    expect(state!.board[15][3]).toBe(1);
    expect(state!.board[3][15]).toBe(2);
    expect(state!.currentPlayer).toBe(1);
  });
});

// ============================================================
describe('MoveTree — undo/redo', () => {
  it('undo goes back to parent', () => {
    const tree = new MoveTree(makeBoard(19));
    tree.addMove(3, 15, 1, [], makeBoard(19));
    expect(tree.current.move).not.toBeNull();
    tree.undo();
    expect(tree.current).toBe(tree.root);
  });

  it('undo returns false at root', () => {
    const tree = new MoveTree(makeBoard(19));
    expect(tree.undo()).toBe(false);
  });

  it('redo follows first child', () => {
    const tree = new MoveTree(makeBoard(19));
    tree.addMove(3, 15, 1, [], makeBoard(19));
    tree.undo();
    expect(tree.redo()).toBe(true);
    expect(tree.current.move?.x).toBe(3);
  });

  it('redo with branch index follows specified child', () => {
    const tree = new MoveTree(makeBoard(19));
    const main = tree.addMove(3, 15, 1, [], makeBoard(19));
    tree.undo();
    const variation = tree.addMove(15, 3, 1, [], makeBoard(19));
    tree.undo();
    // Redo branch 0 (main)
    tree.redo(0);
    expect(tree.current).toBe(main);
    tree.undo();
    // Redo branch 1 (variation)
    tree.redo(1);
    expect(tree.current).toBe(variation);
  });
});

// ============================================================
describe('MoveTree — jumpTo / jumpToPath', () => {
  it('jumpTo navigates to specific move on main line', () => {
    const tree = new MoveTree(makeBoard(19));
    for (let i = 0; i < 5; i++) {
      tree.addMove(i, 0, (i % 2 === 0 ? 1 : 2) as StoneColor, [], makeBoard(19));
    }
    expect(tree.jumpTo(2)).toBe(true);
    expect(tree.getMoveNumber()).toBe(2);
  });

  it('jumpTo returns false for out of range', () => {
    const tree = new MoveTree(makeBoard(19));
    expect(tree.jumpTo(5)).toBe(false);
  });

  it('jumpToPath navigates through variant branches', () => {
    const tree = new MoveTree(makeBoard(19));
    tree.addMove(3, 15, 1, [], makeBoard(19)); // child 0
    tree.addMove(15, 3, 2, [], makeBoard(19)); // child 0 of child 0
    // Path [0, 0] follows main line twice
    expect(tree.jumpToPath([0, 0])).toBe(true);
    expect(tree.getMoveNumber()).toBe(2);
  });

  it('jumpToPath returns false for invalid branch', () => {
    const tree = new MoveTree(makeBoard(19));
    tree.addMove(3, 15, 1, [], makeBoard(19));
    expect(tree.jumpToPath([1])).toBe(false);
  });

  it('getBranchCount returns number of children', () => {
    const tree = new MoveTree(makeBoard(19));
    expect(tree.getBranchCount()).toBe(0);
    tree.addMove(3, 15, 1, [], makeBoard(19));
    expect(tree.getBranchCount()).toBe(0); // leaf node
    tree.undo();
    tree.addMove(15, 3, 1, [], makeBoard(19));
    expect(tree.getBranchCount()).toBe(0);
    tree.undo();
    expect(tree.getBranchCount()).toBe(2); // root has 2 children now
  });
});

// ============================================================
describe('MoveTree — pass and resign nodes', () => {
  it('addPass creates a node with type pass', () => {
    const state = makeBoard();
    const tree = new MoveTree(state);
    tree.addPass(1);
    expect(tree.root.children).toHaveLength(1);
    expect(tree.root.children[0].type).toBe('pass');
    expect(tree.root.children[0].move?.x).toBe(-1);
    expect(tree.root.children[0].move?.y).toBe(-1);
    expect(tree.root.children[0].move?.color).toBe(1);
  });

  it('addResign creates a node with type resign', () => {
    const state = makeBoard();
    const tree = new MoveTree(state);
    tree.addResign(2);
    expect(tree.root.children).toHaveLength(1);
    expect(tree.root.children[0].type).toBe('resign');
    expect(tree.root.children[0].move?.color).toBe(2);
  });
});