// @wulu/plugin-puzzle — Tsumego (life-and-death) puzzle plugin
//
// Features:
// - Load puzzles from SGF strings
// - Verify user moves against known solution paths
// - Hint system (next move, correct path indicator)
// - Difficulty and metadata management

import { parseSGF } from '@wulu/sgf';
import type { SGFGameTree } from '@wulu/sgf';

/** Puzzle difficulty levels */
export type PuzzleDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'dan';

/** Puzzle collection metadata */
export interface PuzzleMetadata {
  id: string;
  title: string;
  difficulty: PuzzleDifficulty;
  description?: string;
  source?: string;
  /** Which side plays first in the puzzle */
  firstPlayer: 1 | 2;
}

/** A single puzzle loaded from SGF */
export interface PuzzleDefinition {
  metadata: PuzzleMetadata;
  /** Initial board setup as SGF properties string (AB, AW, etc.) */
  initialSGF: string;
  /** All accepted solution paths (each path is a sequence of "B[xx]" or "W[xx]") */
  solutionPaths: Set<string>;
  /** Wrong moves that are common mistakes (for feedback) */
  wrongMoves?: Map<string, string>;
}

/** Puzzle status */
export type PuzzleStatus = 'unsolved' | 'correct' | 'incorrect' | 'ongoing';

/** Result of a move verification */
export interface MoveResult {
  status: PuzzleStatus;
  /** Human-readable feedback */
  message: string;
  /** If hint is available, the next suggested move */
  hint?: string;
}

// ================================================================
// Puzzle Loader
// ================================================================

/**
 * Extract a puzzle from an SGF game tree.
 *
 * Expected SGF structure:
 *   (;AB[dd][pp]...     — initial board setup
 *    (;B[qq];W[pp]...)  — solution path(s)
 *    (;B[dp]C[Wrong])   — wrong variations (optional)
 *   )
 */
function extractPuzzleFromSGF(sgf: string, metadata: PuzzleMetadata): PuzzleDefinition {
  const tree = parseSGF(sgf);

  if (!tree) {
    throw new Error('[Puzzle] Empty SGF tree');
  }

  // Collect initial board position from root node data
  const initialSGF = propertiesToSGF(tree.data);

  // Collect solution paths from children
  const solutionPaths = new Set<string>();
  const wrongMoves = new Map<string, string>();

  for (const child of tree.children) {
    const path = collectMovePath(child);
    if (path) {
      // Check if this is a wrong variation (has C[Wrong] or similar annotation)
      const isWrong = hasWrongAnnotation(child);
      if (isWrong) {
        const firstMove = path.split(';')[0];
        if (firstMove) {
          wrongMoves.set(firstMove, getComment(child) ?? 'Wrong move');
        }
      } else {
        solutionPaths.add(path);
      }
    }
  }

  return {
    metadata,
    initialSGF,
    solutionPaths,
    wrongMoves: wrongMoves.size > 0 ? wrongMoves : undefined,
  };
}

function propertiesToSGF(data: Record<string, string | string[]>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      for (const v of value) {
        parts.push(`${key}[${v}]`);
      }
    } else {
      parts.push(`${key}[${value}]`);
    }
  }
  return parts.join('');
}

function collectMovePath(tree: SGFGameTree): string | null {
  const moves: string[] = [];
  let current: SGFGameTree | null = tree;

  while (current) {
    const data = current.data;

    if (data.B) {
      moves.push(`B[${data.B}]`);
    } else if (data.W) {
      moves.push(`W[${data.W}]`);
    } else {
      break;
    }

    current = current.children.length > 0 ? current.children[0] : null;
  }

  return moves.length > 0 ? moves.join(';') : null;
}

function hasWrongAnnotation(tree: SGFGameTree): boolean {
  const c = tree.data.C as string | undefined;
  if (c && /wrong|incorrect|mistake/i.test(c)) {
    return true;
  }
  const tr = tree.data.TR;
  if (tr) {
    return true; // Triangle marks often indicate wrong moves in puzzles
  }
  return false;
}

function getComment(tree: SGFGameTree): string | null {
  return (tree.data.C as string) ?? null;
}

// ================================================================
// Puzzle Manager
// ================================================================

/**
 * PuzzleManager — orchestrates puzzle loading, move verification, and hints.
 */
export class PuzzleManager {
  private puzzles: Map<string, PuzzleDefinition> = new Map();
  private currentPuzzle: PuzzleDefinition | null = null;
  private moveHistory: string[] = [];

  /** Load a puzzle from SGF */
  loadPuzzle(sgf: string, metadata: PuzzleMetadata): PuzzleDefinition {
    const puzzle = extractPuzzleFromSGF(sgf, metadata);
    this.puzzles.set(metadata.id, puzzle);
    return puzzle;
  }

  /** Load a puzzle from a plain initial board + solution SGF */
  loadSimple(metadata: PuzzleMetadata, initialSGF: string, ...solutionPaths: string[]): PuzzleDefinition {
    const puzzle: PuzzleDefinition = {
      metadata,
      initialSGF,
      solutionPaths: new Set(solutionPaths),
    };
    this.puzzles.set(metadata.id, puzzle);
    return puzzle;
  }

  /** Start a puzzle session */
  start(puzzleId: string): PuzzleDefinition {
    const puzzle = this.puzzles.get(puzzleId);
    if (!puzzle) throw new Error(`[Puzzle] Puzzle not found: ${puzzleId}`);
    this.currentPuzzle = puzzle;
    this.moveHistory = [];
    return puzzle;
  }

  /** Get the current puzzle */
  getCurrent(): PuzzleDefinition | null {
    return this.currentPuzzle;
  }

  /** Verify a move against the solution */
  verifyMove(moveSGF: string): MoveResult {
    if (!this.currentPuzzle) {
      return { status: 'incorrect', message: 'No puzzle loaded' };
    }

    this.moveHistory.push(moveSGF);

    const allPaths = Array.from(this.currentPuzzle.solutionPaths);
    const historyStr = this.moveHistory.join(';');

    let matchedAny = false;
    let completedAny = false;

    for (const path of allPaths) {
      const pathMoves = path.split(';');
      const historyMoves = historyStr.split(';');

      let prefixMatch = true;
      for (let i = 0; i < historyMoves.length; i++) {
        if (i >= pathMoves.length || historyMoves[i] !== pathMoves[i]) {
          prefixMatch = false;
          break;
        }
      }

      if (prefixMatch) {
        matchedAny = true;
        if (historyMoves.length === pathMoves.length) {
          completedAny = true;
        }
      }
    }

    if (completedAny) {
      return {
        status: 'correct',
        message: '✨ 正确！你解开了这道题。',
      };
    }

    if (matchedAny) {
      const nextMove = this.getNextMove();
      return {
        status: 'ongoing',
        message: '✓ 正确，继续。',
        hint: nextMove ?? undefined,
      };
    }

    // Check wrong moves
    if (this.currentPuzzle.wrongMoves) {
      const feedback = this.currentPuzzle.wrongMoves.get(moveSGF);
      if (feedback) {
        this.moveHistory.pop();
        return {
          status: 'incorrect',
          message: `✗ ${feedback}`,
        };
      }
    }

    this.moveHistory.pop();
    return {
      status: 'incorrect',
      message: '✗ 这不是正确解法，请再想想。',
    };
  }

  /** Get a hint for the current position */
  getHint(): string | null {
    return this.getNextMove();
  }

  /** Reset the current puzzle session */
  reset(): void {
    this.moveHistory = [];
  }

  /** Get the number of moves made so far */
  getMoveCount(): number {
    return this.moveHistory.length;
  }

  /** List all loaded puzzles */
  listPuzzles(): PuzzleMetadata[] {
    return Array.from(this.puzzles.values()).map((p) => p.metadata);
  }

  /** Get puzzles by difficulty */
  getByDifficulty(difficulty: PuzzleDifficulty): PuzzleMetadata[] {
    return this.listPuzzles().filter((p) => p.difficulty === difficulty);
  }

  // --- Private ---

  private getNextMove(): string | null {
    if (!this.currentPuzzle) return null;

    const historyStr = this.moveHistory.join(';');
    const depth = this.moveHistory.length;

    for (const path of this.currentPuzzle.solutionPaths) {
      const moves = path.split(';');
      if (depth < moves.length) {
        const prefix = moves.slice(0, depth).join(';');
        if (prefix === historyStr) {
          return moves[depth];
        }
      }
    }

    return null;
  }
}

/** Factory function */
export function createPuzzleManager(): PuzzleManager {
  return new PuzzleManager();
}