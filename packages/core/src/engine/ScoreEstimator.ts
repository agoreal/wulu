import type { BoardState } from '../types';
import { RulesEngine } from './RulesEngine';

/**
 * ScoreEstimator — estimates territory and final score.
 */
export class ScoreEstimator {
  private rulesEngine: RulesEngine;

  constructor(rulesEngine: RulesEngine) {
    this.rulesEngine = rulesEngine;
  }

  estimate(board: BoardState): { black: number; white: number; result: string } {
    return this.rulesEngine.computeScore(board);
  }
}