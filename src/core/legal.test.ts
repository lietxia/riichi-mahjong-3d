import { describe, expect, it } from 'vitest';
import { resolveDiscardAction } from './legal';
import type { LegalPrompt } from './types';

const prompt: LegalPrompt = {
  mode: 'self',
  canTsumo: false,
  canRon: false,
  canRiichi: true,
  canNineTerminals: false,
  canPass: false,
  discards: ['m1', 'm5_', 'p2'],
  riichiDiscards: ['m5_'],
  gangs: [],
  chi: [],
  pon: [],
  kan: [],
};

describe('resolveDiscardAction', () => {
  it('maps drawn tiles to tsumogiri and appends riichi markers', () => {
    expect(resolveDiscardAction(prompt, false, 'm5', true)).toBe('m5_');
    expect(resolveDiscardAction(prompt, true, 'm5', true)).toBe('m5_*');
    expect(resolveDiscardAction(prompt, false, 'm1', false)).toBe('m1');
    expect(resolveDiscardAction(prompt, true, 'm1', false)).toBeNull();
  });

  it('rejects discards outside the prompt mode', () => {
    expect(resolveDiscardAction(null, false, 'm1', false)).toBeNull();
    expect(
      resolveDiscardAction({ ...prompt, mode: 'response', discards: [] }, false, 'm1', false),
    ).toBeNull();
    expect(resolveDiscardAction({ ...prompt, mode: 'afterCall' }, false, 'm1', false)).toBe('m1');
  });
});
