// @wulu/core — Core Types

/** Stone color: 0 = empty, 1 = black, 2 = white */
export type StoneColor = 0 | 1 | 2;

/** Board coordinate (0,0 = top-left) */
export interface Point {
  x: number;
  y: number;
}

/** Immutable board state */
export interface BoardState {
  readonly board: ReadonlyArray<ReadonlyArray<StoneColor>>;
  readonly size: 9 | 13 | 19;
  readonly currentPlayer: StoneColor;
  readonly prisoners: { black: number; white: number };
  readonly koPoint: Point | null;
  readonly positionHash: string;
}

/** Goban error codes */
export type GobanErrorCode =
  | 'out_of_bounds'
  | 'stone_already_placed'
  | 'wrong_player'
  | 'illegal_self_capture'
  | 'illegal_ko_move'
  | 'illegal_board_repetition';

/** Goban move error */
export class GobanMoveError extends Error {
  code: GobanErrorCode;
  constructor(code: GobanErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = 'GobanMoveError';
  }
}