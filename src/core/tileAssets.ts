import { normalizeTileCode } from './tiles';

/** 引擎牌码全集：万/筒/索 0-9（0 为赤五）+ 字牌 1-7。 */
export const ALL_TILE_CODES: string[] = (() => {
  const codes: string[] = [];
  for (const suit of ['m', 'p', 's']) {
    for (let n = 0; n <= 9; n++) codes.push(`${suit}${n}`);
  }
  for (let n = 1; n <= 7; n++) codes.push(`z${n}`);
  return codes;
})();

/** 返回 public 目录下牌面 SVG 的 URL（已按引擎牌码重命名）。 */
export function tileSvgUrl(code: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}assets/tiles/svg/${normalizeTileCode(code)}.svg`;
}
