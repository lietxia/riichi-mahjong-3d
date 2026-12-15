import type { LegalPrompt } from './types';

/**
 * 将「点击某张手牌」映射为内核可接受的 dapai 动作。
 * 摸到的牌用 `_` 后缀表示摸切；立直时追加 `*`。
 */
export function resolveDiscardAction(
  prompt: LegalPrompt | null,
  riichiMode: boolean,
  code: string,
  isDrawn: boolean,
): string | null {
  if (!prompt) return null;
  if (prompt.mode !== 'self' && prompt.mode !== 'afterCall') return null;
  if (riichiMode && prompt.mode !== 'self') return null;
  const pool = riichiMode ? prompt.riichiDiscards : prompt.discards;
  const candidates = isDrawn ? [`${code}_`, code] : [code];
  for (const candidate of candidates) {
    if (pool.includes(candidate)) return riichiMode ? `${candidate}*` : candidate;
  }
  return null;
}

export function promptHint(prompt: LegalPrompt | null, riichiMode: boolean): string {
  if (!prompt) return '等待其他玩家行动…';
  switch (prompt.mode) {
    case 'self':
      return riichiMode
        ? '立直：请选择金色高亮的手牌打出'
        : '你的回合：点击手牌打出，或使用操作按钮';
    case 'response':
      return '可以鸣牌 / 荣和：请选择操作，或跳过';
    case 'afterCall':
      return '鸣牌成功：请选择要打出的牌';
    case 'chankan':
      return '可以抢杠：请选择荣和或跳过';
  }
}
