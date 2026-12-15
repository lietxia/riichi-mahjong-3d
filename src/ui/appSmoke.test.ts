import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { disposeGame, startNewGame } from '../game/controller';
import { useGameStore } from '../game/store';
import type { PlayerView } from '../core/types';
import { CenterPanel } from './CenterPanel';
import { SeatPanel } from './SeatPanel';

function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (check()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error('waitFor timed out'));
      }
    }, 20);
  });
}

describe('App smoke', () => {
  it('renders the 2D table components with the first human prompt', async () => {
    startNewGame({ length: 'east', dwellMs: 0, qijia: 0, seed: 'SMOKE-1' });
    try {
      await waitFor(() => {
        const state = useGameStore.getState();
        return !!state.view && !!state.prompt && (state.view.players[0]?.hand?.length ?? 0) > 0;
      });
      const { view, prompt } = useGameStore.getState();
      expect(view).not.toBeNull();
      expect(prompt).not.toBeNull();
      if (!view || !prompt) return;

      const noop = () => {};
      const center = renderToString(
        createElement(CenterPanel, {
          view,
          prompt,
          riichiMode: false,
          onToggleRiichi: noop,
          onTsumo: noop,
          onRon: noop,
          onNineTerminals: noop,
          onPass: noop,
          onGang: noop,
          onChi: noop,
          onPon: noop,
          onKan: noop,
          error: null,
          onDismissError: noop,
        }),
      );
      expect(center).toContain('你的回合');
      expect(center).toContain('宝牌表示牌');
      expect(center).toContain('余牌');

      const bottom = renderToString(
        createElement(SeatPanel, {
          player: view.players[0],
          position: 'bottom',
          isHuman: true,
          prompt,
          canPlayTile: () => true,
          onTileClick: noop,
          riichiMode: false,
        }),
      );
      expect(bottom).toContain('你的手牌');
      expect(bottom).toContain('tile--md');
      expect(bottom).toContain('牌河');

      const right = renderToString(
        createElement(SeatPanel, { player: view.players[1], position: 'right' }),
      );
      expect(right).toContain('下家 AI');
      expect(right).toContain('tile--back');
    } finally {
      disposeGame();
    }
  });

  it('groups river tiles in rows of six and rotates riichi declarations', () => {
    const player: PlayerView = {
      id: 0,
      name: '你',
      seatWind: '东',
      isDealer: true,
      isTurn: true,
      score: 25000,
      riichi: false,
      hand: [],
      drawn: null,
      handBacks: 0,
      melds: [],
      discards: Array.from({ length: 7 }, (_, index) => ({
        code: 'm1',
        riichi: index === 0,
        index,
      })),
    };
    const html = renderToString(
      createElement(SeatPanel, { player, position: 'bottom', isHuman: true }),
    );
    expect(html.match(/river__break/g)).toHaveLength(1);
    expect(html).toContain('river__tiles');
    expect(html).toContain('tile--riichi');
  });
});
