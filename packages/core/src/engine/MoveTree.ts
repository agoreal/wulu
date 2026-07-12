import type { BoardState, Point, StoneColor } from '../types';

/** Annotation on a move node */
export interface Annotation {
  type: 'good' | 'bad' | 'interesting' | 'doubtful' | 'label';
  label?: string;
}

/** Move node type */
export type MoveNodeType = 'move' | 'pass' | 'resign';

/** A node in the move tree */
export interface MoveNode {
  move: { x: number; y: number; color: StoneColor } | null;
  type: MoveNodeType;
  /** Full board snapshot — only stored on keyframes (root, every N moves, branch points) */
  snapshot: BoardState | null;
  /** Delta: captured stones for this move */
  delta: { captured: Point[] } | null;
  annotations: Annotation[];
  parent: MoveNode | null;
  children: MoveNode[];
  isKeyframe: boolean;
}

/**
 * MoveTree — keyframe snapshot + incremental replay strategy.
 *
 * Keyframe nodes (root, branch points, every 50th move) store a full board snapshot.
 * Non-keyframe nodes store only the delta (move + captured stones).
 * `getCurrentBoardState()` replays deltas from the nearest keyframe.
 */
export class MoveTree {
  root: MoveNode;
  current: MoveNode;
  #moveCount = 0;
  readonly #keyframeInterval = 50;

  constructor(initialState: BoardState) {
    this.root = {
      move: null,
      type: 'move',
      snapshot: initialState,
      delta: null,
      annotations: [],
      parent: null,
      children: [],
      isKeyframe: true,
    };
    this.current = this.root;
  }

  addMove(x: number, y: number, color: StoneColor, captured: Point[], snapshot: BoardState): MoveNode {
    this.#moveCount++;
    const isKeyframe = this.#moveCount % this.#keyframeInterval === 0;
    const node: MoveNode = {
      move: { x, y, color },
      type: 'move',
      snapshot: isKeyframe ? snapshot : null,
      delta: { captured },
      annotations: [],
      parent: this.current,
      children: [],
      isKeyframe,
    };
    this.current.children.push(node);
    this.current = node;
    // Clear branch path after new move
    return node;
  }

  addPass(color: StoneColor): MoveNode {
    this.#moveCount++;
    const node: MoveNode = {
      move: { x: -1, y: -1, color },
      type: 'pass',
      snapshot: null,
      delta: { captured: [] },
      annotations: [],
      parent: this.current,
      children: [],
      isKeyframe: false,
    };
    this.current.children.push(node);
    this.current = node;
    return node;
  }

  addResign(color: StoneColor): MoveNode {
    this.#moveCount++;
    const node: MoveNode = {
      move: { x: -1, y: -1, color },
      type: 'resign',
      snapshot: null,
      delta: { captured: [] },
      annotations: [],
      parent: this.current,
      children: [],
      isKeyframe: false,
    };
    this.current.children.push(node);
    this.current = node;
    return node;
  }

  /**
   * Get the board state at the current node.
   * If the current node stores a snapshot, returns it directly.
   * Otherwise, replays deltas from the nearest keyframe ancestor.
   */
  getCurrentBoardState(): BoardState | null {
    if (this.current.snapshot) return this.current.snapshot;

    // Find nearest keyframe ancestor
    const path: MoveNode[] = [];
    let node: MoveNode | null = this.current;
    while (node && !node.snapshot) {
      path.unshift(node);
      node = node.parent;
    }

    if (!node || !node.snapshot) return null;

    // Replay deltas from the keyframe
    let state = node.snapshot;
    for (const n of path) {
      if (n.move && n.move.x >= 0 && n.move.y >= 0) {
        state = this.applyMoveToState(state, n.move, n.delta);
      }
    }

    // Cache the replayed state on the current node
    this.current.snapshot = state;
    this.current.isKeyframe = true;
    return state;
  }

  /** Apply a single move delta to a board state (returns a new state) */
  private applyMoveToState(
    state: BoardState,
    move: { x: number; y: number; color: StoneColor },
    delta: { captured: Point[] } | null,
  ): BoardState {
    const newBoard = state.board.map((row) => [...row]);
    newBoard[move.y][move.x] = move.color;

    if (delta) {
      for (const { x, y } of delta.captured) {
        newBoard[y][x] = 0;
      }
    }

    return {
      ...state,
      board: newBoard,
      currentPlayer: (move.color === 1 ? 2 : 1) as StoneColor,
      prisoners: {
        ...state.prisoners,
        [move.color === 1 ? 'black' : 'white']:
          state.prisoners[move.color === 1 ? 'black' : 'white'] +
          (delta?.captured.length ?? 0),
      },
      koPoint: delta && delta.captured.length === 1 ? delta.captured[0] : null,
      positionHash: '',
    };
  }

  undo(): boolean {
    if (this.current.parent) {
      this.current = this.current.parent;
      return true;
    }
    return false;
  }

  /**
   * Redo — follows the specified branch index.
   * If no branch is specified, follows children[0] (main line).
   */
  redo(branchIndex?: number): boolean {
    const idx = branchIndex ?? 0;
    if (this.current.children.length > idx) {
      this.current = this.current.children[idx];
      return true;
    }
    return false;
  }

  /**
   * Jump to a specific move number along the main line.
   */
  jumpTo(moveNumber: number): boolean {
    let node: MoveNode = this.root;
    let count = 0;
    while (count < moveNumber && node.children.length > 0) {
      node = node.children[0];
      count++;
    }
    if (count === moveNumber) {
      this.current = node;
      return true;
    }
    return false;
  }

  /**
   * Jump to a node by following a path of child indices.
   * e.g., jumpToPath([0, 1, 0]) follows first child, then second child, then first child.
   */
  jumpToPath(path: number[]): boolean {
    let node: MoveNode = this.root;
    for (const idx of path) {
      if (node.children.length <= idx) return false;
      node = node.children[idx];
    }
    this.current = node;
    return true;
  }

  /** Get the number of moves from root to current */
  getMoveNumber(): number {
    let count = 0;
    let node: MoveNode = this.current;
    while (node.parent) {
      count++;
      node = node.parent;
    }
    return count;
  }

  /** Get available branches at the current node */
  getBranchCount(): number {
    return this.current.children.length;
  }

  /**
   * Find the nearest branch point by walking up the tree.
   * Returns the branch count and current branch index at the divergence point.
   */
  getBranchPointInfo(): { count: number; currentIndex: number; depth: number } {
    let node = this.current;
    let depth = 0;
    while (node.parent) {
      const parent = node.parent;
      if (parent.children.length > 1) {
        const index = parent.children.indexOf(node);
        return { count: parent.children.length, currentIndex: index >= 0 ? index : 0, depth };
      }
      node = parent;
      depth++;
    }
    return { count: 0, currentIndex: 0, depth };
  }
}