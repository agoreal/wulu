import type { BoardState, Point, StoneColor } from '../types';

/**
 * Immutable BoardState operations (pure functions).
 */
export const BoardState = {
  /** Place a stone and return a new board state */
  placeStone(board: BoardState, x: number, y: number, color: StoneColor): BoardState {
    const newBoard = board.board.map((row) => [...row]);
    newBoard[y][x] = color;
    return {
      ...board,
      board: newBoard,
      currentPlayer: (color === 1 ? 2 : 1) as StoneColor,
      koPoint: null,
      positionHash: hashBoard(newBoard),
    };
  },

  /** Get the group (connected stones) containing a point */
  getGroup(board: BoardState, x: number, y: number): Point[] {
    const color = board.board[y][x];
    if (color === 0) return [];

    const visited = new Set<string>();
    const group: Point[] = [];
    const stack: Point[] = [{ x, y }];

    while (stack.length > 0) {
      const p = stack.pop()!;
      const key = `${p.x},${p.y}`;
      if (visited.has(key)) continue;
      visited.add(key);

      if (board.board[p.y]?.[p.x] === color) {
        group.push(p);
        // Check 4 neighbors
        for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const nx = p.x + dx;
          const ny = p.y + dy;
          if (nx >= 0 && nx < board.size && ny >= 0 && ny < board.size) {
            stack.push({ x: nx, y: ny });
          }
        }
      }
    }

    return group;
  },

  /** Count liberties of a group */
  getLiberties(board: BoardState, group: Point[]): number {
    const liberties = new Set<string>();
    for (const p of group) {
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx >= 0 && nx < board.size && ny >= 0 && ny < board.size) {
          if (board.board[ny][nx] === 0) {
            liberties.add(`${nx},${ny}`);
          }
        }
      }
    }
    return liberties.size;
  },
};

/** Simple position hash for Superko detection */
function hashBoard(board: ReadonlyArray<ReadonlyArray<StoneColor>>): string {
  // Simple hash: concatenate all cells as hex chars
  let hash = '';
  for (const row of board) {
    for (const cell of row) {
      hash += cell.toString();
    }
  }
  return hash;
}