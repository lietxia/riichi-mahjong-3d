import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_TILE_CODES, tileSvgUrl } from './tileAssets';

describe('tile SVG assets', () => {
  it('has all 37 engine tile codes and matching SVG files', () => {
    expect(ALL_TILE_CODES).toHaveLength(37);
    expect(new Set(ALL_TILE_CODES).size).toBe(37);
    expect(ALL_TILE_CODES).toContain('m0');
    expect(ALL_TILE_CODES).toContain('z5');
    for (const code of ALL_TILE_CODES) {
      const file = resolve('public/assets/tiles/svg', `${code}.svg`);
      expect(existsSync(file), `missing ${code}.svg`).toBe(true);
      const svg = readFileSync(file, 'utf8');
      expect(svg).toContain('viewBox="0 0 19 26"');
    }
  });

  it('builds public URLs from engine codes', () => {
    expect(tileSvgUrl('m0')).toBe('/assets/tiles/svg/m0.svg');
    expect(tileSvgUrl('z5')).toBe('/assets/tiles/svg/z5.svg');
  });
});
