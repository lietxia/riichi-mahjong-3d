// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { disposeGame, startNewGame } from '../game/controller';
import { useGameStore } from '../game/store';
import { App } from './App';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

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

describe('App DOM integration', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root!.unmount());
      root = null;
    }
    disposeGame();
    container.remove();
  });

  it('renders the table, lets the human discard, and hands control to AI', async () => {
    startNewGame({ length: 'east', dwellMs: 250, qijia: 0, seed: 'DOM-1' });
    root = createRoot(container);
    await act(async () => {
      root!.render(createElement(App));
    });

    await act(async () => {
      await waitFor(
        () =>
          !!useGameStore.getState().prompt &&
          container.querySelectorAll('.hand--own button.tile--clickable').length > 0,
      );
    });

    expect(container.textContent).toContain('立直麻将');
    expect(container.textContent).toContain('你的回合');
    expect(container.textContent).toContain('下家 AI');
    expect(container.querySelectorAll('.seat').length).toBe(4);

    const playable = container.querySelectorAll<HTMLButtonElement>(
      '.hand--own button.tile--clickable:not(.tile--disabled)',
    );
    expect(playable.length).toBeGreaterThan(0);

    await act(async () => {
      playable[0].click();
    });

    expect(useGameStore.getState().prompt).toBeNull();
    await act(async () => {
      await waitFor(() => (useGameStore.getState().view?.message ?? '').includes('打出'));
    });
    expect(useGameStore.getState().view?.message).toContain('打出');
    expect(container.querySelector('.prompt__hint')?.textContent).toContain('等待其他玩家');
  });
});
