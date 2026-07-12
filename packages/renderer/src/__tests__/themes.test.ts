import { describe, it, expect } from 'vitest';
import { themes, getTheme, getThemeNames } from '../themes/index';

describe('Theme system', () => {
  it('has 6 built-in themes', () => {
    expect(getThemeNames()).toHaveLength(6);
  });

  it('returns all expected theme names', () => {
    const names = getThemeNames();
    expect(names).toContain('kaya');
    expect(names).toContain('kaya-dark');
    expect(names).toContain('bamboo');
    expect(names).toContain('walnut');
    expect(names).toContain('flat');
    expect(names).toContain('high-contrast');
  });

  it('getTheme returns the correct theme', () => {
    const theme = getTheme('kaya');
    expect(theme.name).toBe('kaya');
    expect(theme.boardBg).toBe('#dcb35c');
  });

  it('getTheme falls back to kaya for unknown theme', () => {
    const theme = getTheme('nonexistent');
    expect(theme.name).toBe('kaya');
  });

  it('every theme has all required properties', () => {
    const requiredKeys = [
      'name', 'boardBg', 'boardLine', 'boardOuterBorder', 'starPoint',
      'stoneBlack', 'stoneBlackBorder', 'stoneBlackHighlight',
      'stoneWhite', 'stoneWhiteBorder', 'stoneWhiteHighlight',
      'shadowColor', 'markerColor', 'lastMoveColor', 'coordColor', 'coordFontFamily',
    ];

    for (const [name, theme] of Object.entries(themes)) {
      for (const key of requiredKeys) {
        expect(theme, `Theme "${name}" missing key "${key}"`).toHaveProperty(key);
      }
    }
  });

  it('all themes have valid CSS color strings', () => {
    const colorKeys = [
      'boardBg', 'boardLine', 'boardOuterBorder', 'starPoint',
      'stoneBlack', 'stoneBlackBorder', 'stoneBlackHighlight',
      'stoneWhite', 'stoneWhiteBorder', 'stoneWhiteHighlight',
      'shadowColor', 'markerColor', 'lastMoveColor', 'coordColor',
    ];

    for (const [, theme] of Object.entries(themes)) {
      for (const key of colorKeys) {
        const val = (theme as any)[key] as string;
        expect(val, `Theme "${theme.name}" key "${key}" should be non-empty`).toBeTruthy();
        expect(typeof val, `Theme "${theme.name}" key "${key}" should be string`).toBe('string');
      }
    }
  });

  it('themes are distinct from each other', () => {
    const names = getThemeNames();
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const a = themes[names[i]];
        const b = themes[names[j]];
        // Board backgrounds should differ between themes
        const someDiffer = a.boardBg !== b.boardBg ||
          a.boardLine !== b.boardLine ||
          a.stoneBlack !== b.stoneBlack;
        expect(someDiffer, `Themes "${names[i]}" and "${names[j]}" should differ`).toBe(true);
      }
    }
  });

  it('high-contrast theme has white board background', () => {
    const theme = getTheme('high-contrast');
    expect(theme.boardBg).toBe('#ffffff');
    expect(theme.boardLine).toBe('#000000');
  });

  it('kaya-dark is darker than kaya', () => {
    const kaya = getTheme('kaya');
    const dark = getTheme('kaya-dark');
    // Simple check: dark theme should have a darker board bg
    const kayaBrightness = parseInt(kaya.boardBg.slice(1, 3), 16);
    const darkBrightness = parseInt(dark.boardBg.slice(1, 3), 16);
    expect(darkBrightness).toBeLessThan(kayaBrightness);
  });
});