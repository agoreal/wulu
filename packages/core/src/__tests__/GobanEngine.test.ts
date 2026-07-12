import { describe, it, expect, beforeEach } from 'vitest';
import { createEngine, type GobanEngine } from '../engine/GobanEngine';
import { GobanMoveError } from '../types';

// ============================================================
describe('GobanEngine — construction', () => {
  it('creates engine with default config', () => {
    const engine = createEngine({ size: 19 });
    const state = engine.getBoardState();
    expect(state.size).toBe(19);
    expect(state.currentPlayer).toBe(1); // Black starts
    expect(state.prisoners).toEqual({ black: 0, white: 0 });
    expect(engine.getCurrentMoveNumber()).toBe(0);
  });

  it('creates engine for 9x9 board', () => {
    const engine = createEngine({ size: 9 });
    expect(engine.getBoardState().size).toBe(9);
  });

  it('creates engine for 13x13 board', () => {
    const engine = createEngine({ size: 13 });
    expect(engine.getBoardState().size).toBe(13);
  });

  it('accepts custom rules and komi', () => {
    const engine = createEngine({ size: 19, rules: 'japanese', komi: 6.5 });
    expect(engine.getBoardState().size).toBe(19);
  });
});

// ============================================================
describe('GobanEngine — bounds checking', () => {
  it('throws GobanMoveError for out-of-bounds x', () => {
    const engine = createEngine({ size: 19 });
    expect(() => engine.place(-1, 0)).toThrow(GobanMoveError);
    expect(() => engine.place(19, 0)).toThrow(GobanMoveError);
  });

  it('throws GobanMoveError for out-of-bounds y', () => {
    const engine = createEngine({ size: 19 });
    expect(() => engine.place(0, -1)).toThrow(GobanMoveError);
    expect(() => engine.place(0, 19)).toThrow(GobanMoveError);
  });

  it('throws GobanMoveError with out_of_bounds code', () => {
    const engine = createEngine({ size: 9 });
    try {
      engine.place(9, 9);
    } catch (e) {
      expect(e).toBeInstanceOf(GobanMoveError);
      expect((e as GobanMoveError).code).toBe('out_of_bounds');
    }
  });
});

// ============================================================
describe('GobanEngine — pass and resign', () => {
  it('pass event emits correct color (the player who passed)', () => {
    const engine = createEngine({ size: 19 });
    const passes: any[] = [];
    engine.on('pass', (data) => passes.push(data));
    engine.pass();
    expect(passes[0].color).toBe(1); // Black passed
    engine.pass();
    expect(passes[1].color).toBe(2); // White passed
  });

  it('pass is recorded in MoveTree', () => {
    const engine = createEngine({ size: 19 });
    engine.place(3, 15); // Black
    engine.pass();        // White
    expect(engine.getCurrentMoveNumber()).toBe(2);
    engine.undo();
    expect(engine.getCurrentMoveNumber()).toBe(1);
  });

  it('resign is recorded in MoveTree', () => {
    const engine = createEngine({ size: 19 });
    engine.place(3, 15);
    engine.resign();
    expect(engine.getCurrentMoveNumber()).toBe(2);
  });

  it('resign event emits correct color', () => {
    const engine = createEngine({ size: 19 });
    const resigns: any[] = [];
    engine.on('resign', (data) => resigns.push(data));
    engine.resign();
    expect(resigns[0].color).toBe(1); // Black resigns
  });

  it('destroy clears all event listeners', () => {
    const engine = createEngine({ size: 19 });
    let called = 0;
    engine.on('move', () => { called++; });
    engine.destroy();
    engine.place(3, 15);
    expect(called).toBe(0);
  });
});

// ============================================================
describe('GobanEngine — positional superko', () => {
  it('records initial position hash', () => {
    const engine = createEngine({ size: 19 });
    const state = engine.getBoardState();
    expect(state.positionHash).toBeTruthy();
    expect(state.positionHash.length).toBeGreaterThan(0);
  });

  it('position hash changes after each move', () => {
    const engine = createEngine({ size: 9 });
    const h1 = engine.getBoardState().positionHash;
    engine.place(0, 0);
    const h2 = engine.getBoardState().positionHash;
    expect(h1).not.toBe(h2);
  });

  it('prevents immediate ko recapture', () => {
    const engine = createEngine({ size: 9 });
    // Standard corner ko: B(0,0) W(1,0) B(0,1) B(1,1) captures W(1,0)
    engine.place(0, 0); // B
    engine.place(1, 0); // W
    engine.place(0, 1); // B
    engine.place(2, 0); // W — pass
    engine.place(1, 1); // B — captures W(1,0), ko point at (1,0)
    // W tries to recapture at (1,0) — should fail (ko)
    expect(() => engine.place(1, 0)).toThrow(GobanMoveError);
  });
});

// ============================================================
describe('GobanEngine.place', () => {
  let engine: GobanEngine;

  beforeEach(() => {
    engine = createEngine({ size: 19 });
  });

  it('places a stone and switches player', () => {
    engine.place(3, 15);
    const state = engine.getBoardState();
    expect(state.board[15][3]).toBe(1);
    expect(state.currentPlayer).toBe(2);
  });

  it('rejects placement on occupied intersection', () => {
    engine.place(3, 15);
    expect(() => engine.place(3, 15)).toThrow(GobanMoveError);
    try {
      engine.place(3, 15);
    } catch (e) {
      expect((e as GobanMoveError).code).toBe('stone_already_placed');
    }
  });

  it('rejects placement by wrong player', () => {
    expect(() => engine.place(3, 15, 2)).toThrow(GobanMoveError);
    try {
      engine.place(3, 15, 2);
    } catch (e) {
      expect((e as GobanMoveError).code).toBe('wrong_player');
    }
  });

  it('alternates turns correctly', () => {
    engine.place(3, 15); // Black
    engine.place(15, 3); // White
    expect(engine.getBoardState().board[3][15]).toBe(2);
    expect(engine.getCurrentMoveNumber()).toBe(2);
  });
});

// ============================================================
describe('GobanEngine — capture', () => {
  it('captures opponent stone by surrounding', () => {
    const engine = createEngine({ size: 9 });
    engine.place(0, 0); // B
    engine.place(0, 1); // W — target
    engine.place(1, 1); // B
    engine.place(2, 0); // W — irrelevant
    engine.place(0, 2); // B — fills last liberty, captures W(0,1)
    const state = engine.getBoardState();
    expect(state.board[1][0]).toBe(0); // W(0,1) captured
    expect(state.prisoners.black).toBe(1);
  });
});

// ============================================================
describe('GobanEngine — pass/resign', () => {
  it('pass switches current player', () => {
    const engine = createEngine({ size: 19 });
    expect(engine.getBoardState().currentPlayer).toBe(1);
    engine.pass();
    expect(engine.getBoardState().currentPlayer).toBe(2);
    engine.pass();
    expect(engine.getBoardState().currentPlayer).toBe(1);
  });

  it('resign does not change state', () => {
    const engine = createEngine({ size: 19 });
    engine.resign();
    expect(engine.getBoardState().currentPlayer).toBe(1);
  });
});

// ============================================================
describe('GobanEngine — undo/redo', () => {
  it('undo reverts last move', () => {
    const engine = createEngine({ size: 19 });
    engine.place(3, 15);
    expect(engine.getCurrentMoveNumber()).toBe(1);
    engine.undo();
    expect(engine.getCurrentMoveNumber()).toBe(0);
  });

  it('redo after undo restores move', () => {
    const engine = createEngine({ size: 19 });
    engine.place(3, 15);
    engine.undo();
    engine.redo();
    expect(engine.getCurrentMoveNumber()).toBe(1);
  });

  it('jumpTo navigates to specific move', () => {
    const engine = createEngine({ size: 19 });
    for (let i = 0; i < 5; i++) {
      engine.place(i, 0);
    }
    engine.jumpTo(2);
    expect(engine.getCurrentMoveNumber()).toBe(2);
  });
});

// ============================================================
describe('GobanEngine — events', () => {
  it('emits move event on placement', () => {
    const engine = createEngine({ size: 19 });
    const moves: any[] = [];
    engine.on('move', (data) => moves.push(data));
    engine.place(3, 15);
    expect(moves).toHaveLength(1);
    expect(moves[0].x).toBe(3);
    expect(moves[0].y).toBe(15);
    expect(moves[0].color).toBe(1);
  });

  it('emits pass event', () => {
    const engine = createEngine({ size: 19 });
    const passes: any[] = [];
    engine.on('pass', (data) => passes.push(data));
    engine.pass();
    expect(passes).toHaveLength(1);
  });

  it('emits resign event', () => {
    const engine = createEngine({ size: 19 });
    const resigns: any[] = [];
    engine.on('resign', (data) => resigns.push(data));
    engine.resign();
    expect(resigns).toHaveLength(1);
  });

  it('emits navigation event on undo', () => {
    const engine = createEngine({ size: 19 });
    const navs: any[] = [];
    engine.on('navigation', (data) => navs.push(data));
    engine.place(3, 15);
    engine.undo();
    expect(navs).toHaveLength(1);
    expect(navs[0].direction).toBe('back');
  });

  it('emits navigation event on redo', () => {
    const engine = createEngine({ size: 19 });
    const navs: any[] = [];
    engine.place(3, 15);
    engine.undo();
    engine.on('navigation', (data) => navs.push(data));
    engine.redo();
    expect(navs).toHaveLength(1);
    expect(navs[0].direction).toBe('forward');
  });

  it('does not emit after off', () => {
    const engine = createEngine({ size: 19 });
    const moves: any[] = [];
    const handler = (data: any) => moves.push(data);
    engine.on('move', handler);
    engine.place(3, 15);
    engine.off('move', handler);
    engine.place(4, 15);
    expect(moves).toHaveLength(1);
  });
});

// ============================================================
describe('GobanEngine — full game simulation', () => {
  it('simulates a complete 19x19 game', () => {
    const engine = createEngine({ size: 19 });
    const moves = [
      [3, 15], [15, 3], [15, 15], [3, 3],
      [2, 15], [15, 2], [15, 14], [3, 2],
      [1, 15], [15, 1],
    ];
    for (const [x, y] of moves) {
      expect(() => engine.place(x, y)).not.toThrow();
    }
    expect(engine.getCurrentMoveNumber()).toBe(10);
  });

  it('tracks move number correctly across undo/redo', () => {
    const engine = createEngine({ size: 19 });
    engine.place(3, 15);
    engine.place(15, 3);
    engine.place(3, 3);
    expect(engine.getCurrentMoveNumber()).toBe(3);
    engine.undo();
    expect(engine.getCurrentMoveNumber()).toBe(2);
    engine.undo();
    expect(engine.getCurrentMoveNumber()).toBe(1);
    engine.redo();
    expect(engine.getCurrentMoveNumber()).toBe(2);
  });
});