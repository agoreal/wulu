import { describe, it, expect } from 'vitest';
import type { BoardState, StoneColor } from '../types';
import { RulesEngine } from '../engine/RulesEngine';

function makeBoard(
  size: 9 | 13 | 19 = 19,
  board?: StoneColor[][],
  overrides?: Partial<BoardState>,
): BoardState {
  return {
    board: board ?? Array.from({ length: size }, () => Array(size).fill(0)),
    size,
    currentPlayer: 1,
    prisoners: { black: 0, white: 0 },
    koPoint: null,
    positionHash: '',
    ...overrides,
  };
}

// ============================================================
describe('RulesEngine — constructor', () => {
  it('defaults to Chinese rules with 7.5 komi', () => {
    const re = new RulesEngine();
    expect(re.ruleSet).toBe('chinese');
    expect(re.komi).toBe(7.5);
  });

  it('accepts custom rule set and komi', () => {
    const re = new RulesEngine('japanese', 6.5);
    expect(re.ruleSet).toBe('japanese');
    expect(re.komi).toBe(6.5);
  });
});

// ============================================================
describe('RulesEngine.checkKo', () => {
  it('returns false when no captures', () => {
    const re = new RulesEngine();
    const state = makeBoard(19);
    expect(re.checkKo(state, 3, 3, [])).toBe(false);
  });

  it('returns false when capturing multiple stones', () => {
    const re = new RulesEngine();
    const state = makeBoard(19);
    const captured = [{ x: 3, y: 3 }, { x: 4, y: 4 }];
    expect(re.checkKo(state, 3, 3, captured)).toBe(false);
  });

  it('returns true when capturing a single stone at ko point', () => {
    const re = new RulesEngine();
    const state = makeBoard(19, undefined, { koPoint: { x: 3, y: 3 } });
    const captured = [{ x: 3, y: 3 }];
    expect(re.checkKo(state, 3, 3, captured)).toBe(true);
  });

  it('returns false when ko point does not match move position', () => {
    const re = new RulesEngine();
    const state = makeBoard(19, undefined, { koPoint: { x: 5, y: 5 } });
    const captured = [{ x: 3, y: 3 }];
    expect(re.checkKo(state, 3, 3, captured)).toBe(false);
  });

  it('returns false when koPoint is null', () => {
    const re = new RulesEngine();
    const state = makeBoard(19, undefined, { koPoint: null });
    const captured = [{ x: 3, y: 3 }];
    expect(re.checkKo(state, 3, 3, captured)).toBe(false);
  });
});

// ============================================================
describe('RulesEngine.checkSuperKo', () => {
  it('returns true when position has occurred before', () => {
    const re = new RulesEngine();
    re.recordPosition('abc');
    expect(re.checkSuperKo('abc')).toBe(true);
  });

  it('returns false when position is new', () => {
    const re = new RulesEngine();
    re.recordPosition('abc');
    expect(re.checkSuperKo('def')).toBe(false);
  });

  it('computePositionHash generates consistent hashes for identical boards', () => {
    const re = new RulesEngine();
    const state = makeBoard(19);
    const hash1 = re.computePositionHash(state);
    const hash2 = re.computePositionHash(state);
    expect(hash1).toBe(hash2);
    expect(typeof hash1).toBe('string');
    expect(hash1.length).toBeGreaterThan(0);
  });
});

// ============================================================
describe('RulesEngine.computeScore', () => {
  it('returns 0-0 on empty board (Chinese rules, with komi)', () => {
    const re = new RulesEngine('chinese', 7.5);
    const state = makeBoard(19);
    const score = re.computeScore(state);
    expect(score.black).toBe(0);
    expect(score.white).toBe(7.5);
    expect(score.result).toBe('W+7.5');
  });

  it('scores stones only (Chinese rules, area scoring)', () => {
    const re = new RulesEngine('chinese', 7.5);
    const b = Array.from({ length: 19 }, () => Array(19).fill(0));
    for (let i = 0; i < 10; i++) b[0][i] = 1;
    // Add white stones to prevent all territory from going to black
    for (let i = 0; i < 10; i++) b[18][i] = 2;
    const state = makeBoard(19, b);
    const score = re.computeScore(state);
    // Black: 10 stones + 0 territory (neutral since bordered by both). White: 10 stones + 0 territory + komi
    expect(score.black).toBe(10);
    expect(score.white).toBe(10 + 7.5);
  });

  it('scores surrounded territory (Chinese rules)', () => {
    const re = new RulesEngine('chinese', 7.5);
    // Create a 3x3 enclosure: B surrounds the center (1,1)
    // B B B
    // B . B
    // B B B
    const b = Array.from({ length: 9 }, () => Array(9).fill(0));
    b[0][0] = 1; b[0][1] = 1; b[0][2] = 1;
    b[1][0] = 1; /*center*/ b[1][2] = 1;
    b[2][0] = 1; b[2][1] = 1; b[2][2] = 1;
    // Add a white enclosure to balance territory
    b[6][6] = 2; b[6][7] = 2; b[6][8] = 2;
    b[7][6] = 2; /*center*/ b[7][8] = 2;
    b[8][6] = 2; b[8][7] = 2; b[8][8] = 2;
    const state = makeBoard(9, b);
    const score = re.computeScore(state);
    // Black: 8 stones + 1 territory = 9. White: 8 stones + 1 territory + komi = 16.5
    expect(score.black).toBe(9);
    expect(score.white).toBe(8 + 1 + 7.5);
  });

  it('scores correctly with Japanese rules (territory + prisoners)', () => {
    const re = new RulesEngine('japanese', 6.5);
    const b = Array.from({ length: 19 }, () => Array(19).fill(0));
    b[0][0] = 1; b[0][2] = 2;
    const state = makeBoard(19, b, { prisoners: { black: 0, white: 2 } });
    const score = re.computeScore(state);
    // Japanese: only territory + prisoners, not stones on board
    // White has 2 prisoners + komi
    expect(score.white).toBeGreaterThanOrEqual(8.5);
  });

  it('scores draw correctly (no komi)', () => {
    const re = new RulesEngine('chinese', 0);
    const b = Array.from({ length: 19 }, () => Array(19).fill(0));
    b[0][0] = 1; b[0][1] = 2;
    const state = makeBoard(19, b);
    const score = re.computeScore(state);
    expect(score.black).toBe(1);
    expect(score.white).toBe(1);
    expect(score.result).toBe('Draw');
  });
});

// ============================================================
describe('RulesEngine.computeTerritory', () => {
  it('assigns surrounded empty region to enclosing player', () => {
    const re = new RulesEngine('chinese');
    // Create a 3x3 enclosure: B at corners, empty center (0,0) is surrounded
    const b = Array.from({ length: 9 }, () => Array(9).fill(0));
    b[0][0] = 1; b[0][1] = 1; b[0][2] = 1;
    b[1][0] = 1; /*empty*/ b[1][2] = 1;
    b[2][0] = 1; b[2][1] = 1; b[2][2] = 1;
    const state = makeBoard(9, b);
    const territory = re.computeTerritory(state);
    expect(territory[1][1]).toBe(1); // Center belongs to black
  });

  it('marks neutral region when bordered by both colors', () => {
    const re = new RulesEngine('chinese');
    const b = Array.from({ length: 9 }, () => Array(9).fill(0));
    b[0][0] = 1;
    b[0][2] = 2;
    const state = makeBoard(9, b);
    const territory = re.computeTerritory(state);
    expect(territory[0][1]).toBe(0); // Neutral (both colors border)
  });
});