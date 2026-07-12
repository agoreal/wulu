import type { BoardState, Point, StoneColor } from '../types';
import { GobanMoveError } from '../types';
import { BoardState as BS } from './BoardState';
import { MoveTree } from './MoveTree';
import { RulesEngine, type RuleSet } from './RulesEngine';

/** Event listener type */
type EventHandler = (data: any) => void;

/**
 * Engine interface consumed by renderers and adapters.
 * Declares only the methods that external consumers need.
 */
export interface IGobanEngine {
  on(event: string, handler: (data: any) => void): void;
  off(event: string, handler: (data: any) => void): void;
  getBoardState(): BoardState;
  place(x: number, y: number, color?: StoneColor): void;
}

/** Engine configuration */
export interface EngineConfig {
  size: 9 | 13 | 19;
  rules?: RuleSet;
  komi?: number;
  handicap?: number;
}

/**
 * GobanEngine — the main orchestration facade.
 *
 * Manages BoardState, MoveTree, RulesEngine, and event emission.
 * All operations flow through this class.
 */
export class GobanEngine implements IGobanEngine {
  private boardState: BoardState;
  private moveTree: MoveTree;
  private rulesEngine: RulesEngine;
  private listeners: Map<string, Set<EventHandler>> = new Map();

  constructor(config: EngineConfig) {
    const { size, rules = 'chinese', komi = 7.5 } = config;

    // Initialize empty board
    const emptyBoard: StoneColor[][] = Array.from({ length: size }, () =>
      Array(size).fill(0),
    );

    this.boardState = {
      board: emptyBoard,
      size,
      currentPlayer: 1, // Black starts
      prisoners: { black: 0, white: 0 },
      koPoint: null,
      positionHash: '',
    };

    this.rulesEngine = new RulesEngine(rules, komi);
    this.moveTree = new MoveTree(this.boardState);

    // Record initial position
    const initialHash = this.rulesEngine.computePositionHash(this.boardState);
    this.boardState = { ...this.boardState, positionHash: initialHash };
    this.rulesEngine.recordPosition(initialHash);
  }

  // --- Public API ---

  /** Place a stone at (x, y). Throws GobanMoveError on illegal move. */
  place(x: number, y: number, color?: StoneColor): void {
    const stoneColor = color ?? this.boardState.currentPlayer;
    const size = this.boardState.size;

    // 0. Bounds check
    if (x < 0 || x >= size || y < 0 || y >= size) {
      throw new GobanMoveError('out_of_bounds');
    }

    // 1. Pre-check: empty intersection
    if (this.boardState.board[y][x] !== 0) {
      throw new GobanMoveError('stone_already_placed');
    }

    // 2. Pre-check: correct player
    if (stoneColor !== this.boardState.currentPlayer) {
      throw new GobanMoveError('wrong_player');
    }

    // 3. Simulate placement
    const tempBoard = BS.placeStone(this.boardState, x, y, stoneColor);

    // 4. Capture detection
    const captured = this.detectCaptures(tempBoard, stoneColor === 1 ? 2 : 1);

    // 5. Self-capture check
    if (captured.length === 0) {
      const ownGroup = BS.getGroup(tempBoard, x, y);
      if (BS.getLiberties(tempBoard, ownGroup) === 0) {
        throw new GobanMoveError('illegal_self_capture');
      }
    }

    // 6. Ko detection
    if (this.rulesEngine.checkKo(this.boardState, x, y, captured)) {
      throw new GobanMoveError('illegal_ko_move');
    }

    // 7. Build final board state (with captures removed)
    const finalBoard = this.buildFinalBoard(tempBoard, captured, stoneColor);

    // 8. Superko detection (against full position history)
    const finalHash = this.rulesEngine.computePositionHash(finalBoard);
    if (this.rulesEngine.checkSuperKo(finalHash)) {
      throw new GobanMoveError('illegal_board_repetition');
    }

    // 9. Commit
    this.boardState = finalBoard;
    this.rulesEngine.recordPosition(finalHash);
    this.moveTree.addMove(x, y, stoneColor, captured, this.boardState);
    this.emit('move', { x, y, color: stoneColor, captured });
  }

  /** Pass the current turn */
  pass(): void {
    const passingColor = this.boardState.currentPlayer;
    this.boardState = {
      ...this.boardState,
      currentPlayer: (passingColor === 1 ? 2 : 1) as StoneColor,
    };
    this.moveTree.addPass(passingColor);
    this.emit('pass', { color: passingColor });
  }

  /** Resign */
  resign(): void {
    const resigningColor = this.boardState.currentPlayer;
    this.moveTree.addResign(resigningColor);
    this.emit('resign', { color: resigningColor });
  }

  /** Undo last move */
  undo(): boolean {
    const result = this.moveTree.undo();
    if (result) {
      const restored = this.moveTree.getCurrentBoardState();
      if (restored) this.boardState = restored;
      this.emit('navigation', { direction: 'back' });
    }
    return result;
  }

  /** Redo (follow first child) */
  redo(): boolean {
    const result = this.moveTree.redo();
    if (result) {
      const restored = this.moveTree.getCurrentBoardState();
      if (restored) this.boardState = restored;
      this.emit('navigation', { direction: 'forward' });
    }
    return result;
  }

  /** Jump to a specific move number */
  jumpTo(moveNumber: number): boolean {
    const result = this.moveTree.jumpTo(moveNumber);
    if (result) {
      const restored = this.moveTree.getCurrentBoardState();
      if (restored) this.boardState = restored;
      this.emit('navigation', { moveNumber });
    }
    return result;
  }

  /** Jump to a node by variant path (e.g., [0, 1, 0] = main line, then second branch, then main) */
  jumpToPath(path: number[]): boolean {
    const result = this.moveTree.jumpToPath(path);
    if (result) {
      const restored = this.moveTree.getCurrentBoardState();
      if (restored) this.boardState = restored;
      this.emit('navigation', { path });
    }
    return result;
  }

  /** Get number of variant branches at current node */
  getBranchCount(): number {
    return this.moveTree.getBranchCount();
  }

  /**
   * Get branch info at the nearest branch point.
   * Walks up the tree to find where branches diverge.
   * Returns the branch count, which branch index we're on, and depth from current.
   */
  getBranchInfo(): { count: number; currentIndex: number; depth: number } {
    return this.moveTree.getBranchPointInfo();
  }

  /** Get territory evaluation for the current board position */
  getTerritory(): StoneColor[][] {
    return this.rulesEngine.computeTerritory(this.boardState);
  }

  /** Get score estimate for the current board position */
  getScore(): { black: number; white: number; result: string } {
    return this.rulesEngine.computeScore(this.boardState);
  }

  /** Get the rules engine (for custom scoring needs) */
  getRulesEngine(): RulesEngine {
    return this.rulesEngine;
  }

  /** Get current board state */
  getBoardState(): BoardState {
    return this.boardState;
  }

  /** Get the move tree */
  getMoveTree(): MoveTree {
    return this.moveTree;
  }

  /** Get current move number */
  getCurrentMoveNumber(): number {
    return this.moveTree.getMoveNumber();
  }

  // --- Event System ---

  on(event: string, handler: EventHandler): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
  }

  off(event: string, handler: EventHandler): void {
    this.listeners.get(event)?.delete(handler);
  }

  /** Remove all event listeners */
  destroy(): void {
    this.listeners.clear();
  }

  private emit(event: string, data: any): void {
    this.listeners.get(event)?.forEach((handler) => handler(data));
  }

  // --- Helpers ---

  private buildFinalBoard(tempBoard: BoardState, captured: Point[], stoneColor: StoneColor): BoardState {
    if (captured.length > 0) {
      const newBoard = tempBoard.board.map((row) => [...row]);
      for (const { x, y } of captured) {
        newBoard[y][x] = 0;
      }
      return {
        ...tempBoard,
        board: newBoard,
        prisoners: {
          ...tempBoard.prisoners,
          [stoneColor === 1 ? 'black' : 'white']:
            tempBoard.prisoners[stoneColor === 1 ? 'black' : 'white'] + captured.length,
        },
        koPoint: captured.length === 1 ? captured[0] : null,
        currentPlayer: (stoneColor === 1 ? 2 : 1) as StoneColor,
      };
    }
    return {
      ...tempBoard,
      koPoint: null,
      currentPlayer: (stoneColor === 1 ? 2 : 1) as StoneColor,
    };
  }

  private detectCaptures(board: BoardState, opponentColor: StoneColor): Point[] {
    const captured: Point[] = [];
    const visited = new Set<string>();

    for (let y = 0; y < board.size; y++) {
      for (let x = 0; x < board.size; x++) {
        if (board.board[y][x] === opponentColor && !visited.has(`${x},${y}`)) {
          const group = BS.getGroup(board, x, y);
          group.forEach((p) => visited.add(`${p.x},${p.y}`));
          if (BS.getLiberties(board, group) === 0) {
            captured.push(...group);
          }
        }
      }
    }

    return captured;
  }
}

/** Factory function to create a GobanEngine */
export function createEngine(config: EngineConfig): GobanEngine {
  return new GobanEngine(config);
}