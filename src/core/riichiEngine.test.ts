import { describe, expect, it } from 'vitest';
import Majiang from '@kobalab/majiang-core';
import {
  HumanPlayer,
  RiichiEngine,
  createSeededRandom,
  createSeededShan,
  extractOwnHand,
} from './riichiEngine';
import { buildRule } from './rulePresets';
import type { FinalSummary, HumanAction, LegalPrompt, RoundResult, TableView } from './types';

interface AutoStats {
  prompts: number;
  self: number;
  response: number;
  afterCall: number;
  chankan: number;
  riichi: number;
  calls: number;
  gangs: number;
  tsumo: number;
  ron: number;
  draws: number;
  wins: number;
}

function autoAction(prompt: LegalPrompt, tick: number, stats: AutoStats): HumanAction {
  if (prompt.mode === 'self') {
    if (prompt.canTsumo) {
      stats.tsumo++;
      return { hule: '-' };
    }
    if (prompt.canNineTerminals) return { daopai: '-' };
    if (prompt.canRiichi) {
      stats.riichi++;
      return { dapai: `${prompt.riichiDiscards[0]}*` };
    }
    if (prompt.gangs.length > 0) {
      stats.gangs++;
      return { gang: prompt.gangs[0] };
    }
    return { dapai: prompt.discards[0] };
  }
  if (prompt.mode === 'response') {
    if (prompt.canRon) {
      stats.ron++;
      return { hule: '-' };
    }
    const options = [...prompt.pon, ...prompt.chi, ...prompt.kan];
    if (options.length > 0 && tick % 3 === 0) {
      stats.calls++;
      return { fulou: options[0] };
    }
    return {};
  }
  if (prompt.mode === 'afterCall') {
    return { dapai: prompt.discards[0] };
  }
  if (prompt.canRon) {
    stats.ron++;
    return { hule: '-' };
  }
  return {};
}

describe('extractOwnHand', () => {
  it('separates the drawn tile and keeps red fives', () => {
    const shoupai = Majiang.Shoupai.fromString('m123p456s789z1122');
    shoupai.zimo('m5');
    const own = extractOwnHand(shoupai);
    expect(own.drawn).toBe('m5');
    expect(own.hand).toEqual(['m1', 'm2', 'm3', 'p4', 'p5', 'p6', 's7', 's8', 's9', 'z1', 'z1', 'z2', 'z2']);

    const redHand = Majiang.Shoupai.fromString('m055p123s456z111');
    redHand.zimo('p5');
    const redOwn = extractOwnHand(redHand);
    expect(redOwn.drawn).toBe('p5');
    expect(redOwn.hand).toContain('m0');
    expect(redOwn.hand).toContain('m5');
  });
});

describe('seeded wall', () => {
  it('produces the same 136-tile wall for the same seed', () => {
    const rule = Majiang.rule(buildRule('east'));
    const wallA = createSeededShan(rule, createSeededRandom('seed-abc'))._pai;
    const wallB = createSeededShan(rule, createSeededRandom('seed-abc'))._pai;
    const wallC = createSeededShan(rule, createSeededRandom('seed-xyz'))._pai;
    expect(wallA).toEqual(wallB);
    expect(wallA).not.toEqual(wallC);
    expect(wallA).toHaveLength(136);
    expect(wallA.filter((p: string) => p === 'm0')).toHaveLength(1);
    expect(wallA.filter((p: string) => p === 'p0')).toHaveLength(1);
    expect(wallA.filter((p: string) => p === 's0')).toHaveLength(1);
    expect(wallA.filter((p: string) => p === 'z1')).toHaveLength(4);
  });
});

function makeHuman(hand13: string, options: { lunban?: number; diyizimo?: boolean } = {}) {
  const prompts: LegalPrompt[] = [];
  const replies: unknown[] = [];
  const callbacks: ((reply: HumanAction | Record<string, never>) => void)[] = [];
  const fakeEngine = {
    setPrompt(prompt: LegalPrompt, callback: (reply: HumanAction | Record<string, never>) => void) {
      prompts.push(prompt);
      callbacks.push(callback);
    },
    sync() {},
  };
  const player = new HumanPlayer(fakeEngine as never);
  const rule = Majiang.rule(buildRule('east'));
  player._rule = rule;
  player._id = 0;
  player._menfeng = 0;
  player._callback = (reply: HumanAction | Record<string, never>) => replies.push(reply);
  player._neng_rong = true;
  player._n_gang = 0;
  player._diyizimo = !!options.diyizimo;
  player._model = new Majiang.Board();
  player._model.zhuangfeng = 0;
  player._model.jushu = 0;
  player._model.lunban = options.lunban ?? 0;
  player._model.defen = [25000, 25000, 25000, 25000];
  player._model.shan = { paishu: 70, baopai: [] };
  const hand = Majiang.Shoupai.fromString(hand13);
  player._model.shoupai = [
    hand,
    Majiang.Shoupai.fromString('m123p123s123z111'),
    Majiang.Shoupai.fromString('m123p123s123z111'),
    Majiang.Shoupai.fromString('m123p123s123z111'),
  ];
  return { player, prompts, replies, callbacks, hand };
}

describe('HumanPlayer prompt generation', () => {
  it('offers tsumo and riichi discard actions on a self draw', () => {
    const riichi = makeHuman('m123p456s789z111z2');
    riichi.hand.zimo('p9');
    riichi.player.action_zimo({ l: 0 }, false);
    expect(riichi.prompts).toHaveLength(1);
    expect(riichi.prompts[0].mode).toBe('self');
    expect(riichi.prompts[0].canRiichi).toBe(true);
    expect(riichi.prompts[0].riichiDiscards).toContain('p9_');
    expect(riichi.prompts[0].canTsumo).toBe(false);

    const tsumo = makeHuman('m123p456s789z111z2');
    tsumo.hand.zimo('z2');
    tsumo.player.action_zimo({ l: 0 }, false);
    expect(tsumo.prompts[0].canTsumo).toBe(true);
    expect(tsumo.prompts[0].mode).toBe('self');
  });

  it('offers ron, pon/chi/kan responses and passes when passing', () => {
    const ron = makeHuman('m123p456s789z111z2', { lunban: 3 });
    ron.player.action_dapai({ l: 3, p: 'z2' });
    expect(ron.prompts).toHaveLength(1);
    expect(ron.prompts[0].mode).toBe('response');
    expect(ron.prompts[0].canRon).toBe(true);
    expect(ron.prompts[0].canPass).toBe(true);
    ron.callbacks[0]({ hule: '-' });
    expect(ron.replies).toEqual([{ hule: '-' }]);

    const pon = makeHuman('m11p456s789z111z22', { lunban: 3 });
    pon.player.action_dapai({ l: 3, p: 'm1' });
    expect(pon.prompts[0].mode).toBe('response');
    expect(pon.prompts[0].pon.length).toBeGreaterThan(0);

    const chi = makeHuman('m23p456s789z111z22', { lunban: 3 });
    chi.player.action_dapai({ l: 3, p: 'm1' });
    expect(chi.prompts[0].mode).toBe('response');
    expect(chi.prompts[0].chi.length).toBeGreaterThan(0);

    const pass = makeHuman('m19p19s19z1234567', { lunban: 3 });
    pass.player.action_dapai({ l: 3, p: 'm5' });
    expect(pass.prompts).toHaveLength(0);
    expect(pass.replies).toEqual([{}]);
  });

  it('offers chankan on an added kan and nine terminals on the first draw', () => {
    const chankan = makeHuman('m34p456s789z111z22', { lunban: 3 });
    chankan.player.action_gang({ l: 3, m: 'm555+5' });
    expect(chankan.prompts).toHaveLength(1);
    expect(chankan.prompts[0].mode).toBe('chankan');
    expect(chankan.prompts[0].canRon).toBe(true);

    const nine = makeHuman('m19p19s19z1234567', { diyizimo: true });
    nine.hand.zimo('m1');
    nine.player.action_zimo({ l: 0 }, false);
    expect(nine.prompts[0].canNineTerminals).toBe(true);
  });
});

describe('RiichiEngine', () => {
  it(
    'plays a complete East-only game through prompts and round pauses',
    async () => {
      let engine: RiichiEngine;
      let tick = 0;
      let lastPrompt: LegalPrompt | null = null;
      const rounds: RoundResult[] = [];
      let latestView: TableView | null = null;
      const stats: AutoStats = {
        prompts: 0,
        self: 0,
        response: 0,
        afterCall: 0,
        chankan: 0,
        riichi: 0,
        calls: 0,
        gangs: 0,
        tsumo: 0,
        ron: 0,
        draws: 0,
        wins: 0,
      };

      const summary = await new Promise<FinalSummary>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('game did not finish within 90s')), 90000);

        engine = new RiichiEngine(
          {
            onUpdate: (view, prompt) => {
              latestView = view;
              if (prompt && prompt !== lastPrompt) {
                lastPrompt = prompt;
                stats.prompts++;
                stats[prompt.mode]++;
                const current = prompt;
                setTimeout(() => {
                  try {
                    tick++;
                    engine.reply(autoAction(current, tick, stats));
                  } catch (error) {
                    reject(error);
                  }
                }, 0);
              }
            },
            onRoundEnd: (result) => {
              rounds.push(result);
              if (result.kind === 'win') stats.wins++;
              else stats.draws++;
              setTimeout(() => {
                try {
                  engine.resumeRound();
                } catch (error) {
                  reject(error);
                }
              }, 0);
            },
            onGameEnd: (value) => {
              clearTimeout(timer);
              resolve(value);
            },
            onError: (message) => {
              clearTimeout(timer);
              reject(new Error(message));
            },
          },
          { length: 'east', dwellMs: 0, qijia: 0, seed: 'TEST-SEED-1' },
        );
        engine.start();
      });

      expect(summary.players).toHaveLength(4);
      expect(summary.players.map((p) => p.rank)).toEqual([1, 2, 3, 4]);
      expect(summary.players.reduce((sum, p) => sum + p.score, 0)).toBe(100000);
      expect(rounds.length).toBeGreaterThan(0);
      expect(stats.prompts).toBeGreaterThan(0);
      expect(stats.self).toBeGreaterThan(0);
      expect(stats.response).toBeGreaterThan(0);
      expect(stats.afterCall).toBeGreaterThan(0);
      expect(stats.calls).toBeGreaterThan(0);
      const finalView = latestView as TableView | null;
      expect(finalView?.players[0].hand).not.toBeNull();
      expect(finalView?.players[1].hand).toBeNull();
      engine!.dispose();
    },
    100000,
  );
});
