import { describe, it, expect } from 'vitest';
import {
  gtpCoordToPoint,
  pointToGTPCoord,
  parseGenmoveResponse,
  parseFinalScore,
} from '../GTPClient';

describe('GTP Coordinate Conversion', () => {
  it('converts GTP coord to point (a1 → 0,0)', () => {
    const result = gtpCoordToPoint('aa');
    expect(result).toEqual({ x: 0, y: 0 });
  });

  it('converts GTP coord to point (q16 → 15,15)', () => {
    const result = gtpCoordToPoint('qq');
    expect(result).toEqual({ x: 15, y: 15 });
  });

  it('converts GTP coord to point (d4 → 3,3)', () => {
    const result = gtpCoordToPoint('dd');
    expect(result).toEqual({ x: 3, y: 3 });
  });

  it('skips I in GTP coordinates', () => {
    // 'j' → internal x=8 (since 'i' is skipped)
    const result = gtpCoordToPoint('jj');
    expect(result).toEqual({ x: 8, y: 8 });
  });

  it('converts point to GTP coord (0,0 → aa)', () => {
    const result = pointToGTPCoord(0, 0);
    expect(result).toBe('aa');
  });

  it('converts point to GTP coord (15,15 → qq)', () => {
    const result = pointToGTPCoord(15, 15);
    expect(result).toBe('qq');
  });

  it('skips I when converting point to GTP coord', () => {
    // x=8 → should output 'j' (skipping 'i')
    const result = pointToGTPCoord(8, 8);
    expect(result).toBe('jj');
  });

  it('roundtrips correctly for all valid coordinates', () => {
    for (let x = 0; x < 18; x++) {
      for (let y = 0; y < 18; y++) {
        const gtp = pointToGTPCoord(x, y);
        const point = gtpCoordToPoint(gtp);
        expect(point).toEqual({ x, y });
      }
    }
  });

  it('returns null for invalid GTP coord', () => {
    expect(gtpCoordToPoint('')).toBeNull();
    expect(gtpCoordToPoint('abc')).toBeNull();
    expect(gtpCoordToPoint('1a')).toBeNull();
  });
});

describe('GTP Response Parsing', () => {
  describe('parseGenmoveResponse', () => {
    it('parses a coordinate move', () => {
      const result = parseGenmoveResponse('aa');
      expect(result).toEqual({ x: 0, y: 0 });
    });

    it('parses a pass', () => {
      const result = parseGenmoveResponse('pass');
      expect(result).toEqual({ pass: true });
    });

    it('parses pass (uppercase)', () => {
      const result = parseGenmoveResponse('PASS');
      expect(result).toEqual({ pass: true });
    });

    it('parses resign', () => {
      const result = parseGenmoveResponse('resign');
      expect(result).toEqual({ pass: true });
    });

    it('handles whitespace', () => {
      const result = parseGenmoveResponse('  aa  ');
      expect(result).toEqual({ x: 0, y: 0 });
    });
  });

  describe('parseFinalScore', () => {
    it('parses B+3.5', () => {
      const result = parseFinalScore('B+3.5');
      expect(result).toEqual({ winner: 'B', margin: 3.5 });
    });

    it('parses W+0.5', () => {
      const result = parseFinalScore('W+0.5');
      expect(result).toEqual({ winner: 'W', margin: 0.5 });
    });

    it('parses B+Resign', () => {
      const result = parseFinalScore('B+Resign');
      expect(result).toEqual({ winner: 'B', margin: 'resign' });
    });

    it('parses W+R', () => {
      const result = parseFinalScore('W+R');
      expect(result).toEqual({ winner: 'W', margin: 'resign' });
    });

    it('returns null for invalid score', () => {
      expect(parseFinalScore('')).toBeNull();
      expect(parseFinalScore('invalid')).toBeNull();
      expect(parseFinalScore('X+3.5')).toBeNull();
    });
  });
});