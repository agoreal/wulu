import type { BoardState, Point, StoneColor } from '../types';

/** Supported rule sets */
export type RuleSet = 'chinese' | 'japanese' | 'aga' | 'korean';

/**
 * RulesEngine — handles Ko, Superko, and scoring.
 */
export class RulesEngine {
  readonly ruleSet: RuleSet;
  readonly komi: number;
  private positionHashes = new Set<string>();

  constructor(ruleSet: RuleSet = 'chinese', komi: number = 7.5) {
    this.ruleSet = ruleSet;
    this.komi = komi;
  }

  /** Generate a position hash from the board state */
  computePositionHash(board: BoardState): string {
    const rows: string[] = [];
    for (let y = 0; y < board.size; y++) {
      rows.push(board.board[y].join(''));
    }
    return rows.join('/') + '|' + board.currentPlayer;
  }

  /** Record a position hash into the history */
  recordPosition(hash: string): void {
    this.positionHashes.add(hash);
  }

  /** Check if a move violates the Ko rule */
  checkKo(previousBoard: BoardState, x: number, y: number, captured: Point[]): boolean {
    if (captured.length !== 1) return false;
    const koPoint = previousBoard.koPoint;
    if (koPoint && koPoint.x === x && koPoint.y === y) {
      return true;
    }
    return false;
  }

  /** Check if a position hash has occurred before (Positional Superko) */
  checkSuperKo(hash: string): boolean {
    return this.positionHashes.has(hash);
  }

  /**
   * Compute final score based on the rule set.
   *
   * Chinese rules (area scoring): count stones on board + surrounded territory.
   * Japanese/Korean rules (territory scoring): count empty territory + prisoners.
   */
  computeScore(board: BoardState): { black: number; white: number; result: string } {
    if (this.ruleSet === 'chinese' || this.ruleSet === 'aga') {
      return this.computeAreaScore(board);
    }
    return this.computeTerritoryScore(board);
  }

  /** Area scoring (Chinese rules): stones on board + surrounded territory */
  private computeAreaScore(board: BoardState): { black: number; white: number; result: string } {
    const territory = this.computeTerritory(board);
    let black = 0;
    let white = 0;

    for (let y = 0; y < board.size; y++) {
      for (let x = 0; x < board.size; x++) {
        if (board.board[y][x] === 1) black++;
        else if (board.board[y][x] === 2) white++;
        else if (territory[y][x] === 1) black++;
        else if (territory[y][x] === 2) white++;
      }
    }

    return this.formatResult(black, white);
  }

  /** Territory scoring (Japanese/Korean rules): empty territory + prisoners */
  private computeTerritoryScore(board: BoardState): { black: number; white: number; result: string } {
    const territory = this.computeTerritory(board);
    let black = board.prisoners.black;
    let white = board.prisoners.white;

    for (let y = 0; y < board.size; y++) {
      for (let x = 0; x < board.size; x++) {
        if (board.board[y][x] === 0) {
          if (territory[y][x] === 1) black++;
          else if (territory[y][x] === 2) white++;
        }
      }
    }

    return this.formatResult(black, white);
  }

  /**
   * Compute territory: for each empty intersection, determine which player surrounds it.
   * Returns a grid where 1 = black territory, 2 = white territory, 0 = neutral (dame).
   */
  computeTerritory(board: BoardState): StoneColor[][] {
    const size = board.size;
    const territory: StoneColor[][] = Array.from({ length: size }, () => Array(size).fill(0));
    const visited: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (board.board[y][x] !== 0 || visited[y][x]) continue;

        // BFS to find the connected empty region
        const region: Point[] = [];
        const borders = new Set<StoneColor>();
        const queue: Point[] = [{ x, y }];
        visited[y][x] = true;

        while (queue.length > 0) {
          const p = queue.shift()!;
          region.push(p);

          for (const [dx, dy] of dirs) {
            const nx = p.x + dx;
            const ny = p.y + dy;
            if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;

            if (board.board[ny][nx] === 0 && !visited[ny][nx]) {
              visited[ny][nx] = true;
              queue.push({ x: nx, y: ny });
            } else if (board.board[ny][nx] !== 0) {
              borders.add(board.board[ny][nx] as StoneColor);
            }
          }
        }

        // If bordered by only one color, it's that player's territory
        if (borders.size === 1) {
          const owner = borders.values().next().value!;
          for (const p of region) {
            territory[p.y][p.x] = owner;
          }
        }
        // If bordered by both colors or neither, it's neutral (dame)
      }
    }

    return territory;
  }

  private formatResult(black: number, white: number): { black: number; white: number; result: string } {
    const whiteWithKomi = white + this.komi;
    let result: string;
    if (black > whiteWithKomi) {
      result = `B+${(black - whiteWithKomi).toFixed(1)}`;
    } else if (whiteWithKomi > black) {
      result = `W+${(whiteWithKomi - black).toFixed(1)}`;
    } else {
      result = 'Draw';
    }

    return { black, white: whiteWithKomi, result };
  }
}