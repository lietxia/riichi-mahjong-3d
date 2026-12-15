import { RiichiEngine } from '../core/riichiEngine';
import type { EngineOptions, HumanAction } from '../core/types';
import { useGameStore } from './store';

let engine: RiichiEngine | null = null;

function reportError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  useGameStore.getState().setError(message);
  console.error(error);
}

function withEngine(fn: (current: RiichiEngine) => void): void {
  if (!engine) return;
  try {
    fn(engine);
  } catch (error) {
    reportError(error);
  }
}

export function startNewGame(overrides: Partial<EngineOptions> = {}): void {
  if (engine) {
    engine.dispose();
    engine = null;
  }
  const state = useGameStore.getState();
  const length = overrides.length ?? state.gameLength;
  const dwellMs = overrides.dwellMs ?? state.dwellMs;
  const seed = overrides.seed ?? Math.random().toString(36).slice(2, 8).toUpperCase();
  state.resetForNewGame(length, dwellMs, seed);

  const next = new RiichiEngine(
    {
      onUpdate: (view, prompt) => {
        if (engine !== next) return;
        useGameStore.getState().setView(view, prompt);
      },
      onRoundEnd: (result) => {
        if (engine !== next) return;
        useGameStore.getState().setRoundResult(result);
      },
      onGameEnd: (summary) => {
        if (engine !== next) return;
        useGameStore.getState().setFinalSummary(summary);
      },
      onError: (message) => {
        if (engine !== next) return;
        useGameStore.getState().setError(message);
      },
    },
    { ...overrides, length, dwellMs, seed },
  );
  engine = next;
  try {
    next.start();
  } catch (error) {
    reportError(error);
  }
}

export function disposeGame(): void {
  if (engine) {
    engine.dispose();
    engine = null;
  }
}

export function submitAction(action: HumanAction | Record<string, never>): void {
  withEngine((current) => current.reply(action));
}

export function discard(action: string): void {
  submitAction({ dapai: action });
}

export function declareTsumo(): void {
  submitAction({ hule: '-' });
}

export function declareRon(): void {
  submitAction({ hule: '-' });
}

export function callMeld(meld: string): void {
  submitAction({ fulou: meld });
}

export function declareGang(meld: string): void {
  submitAction({ gang: meld });
}

export function declareNineTerminals(): void {
  submitAction({ daopai: '-' });
}

export function pass(): void {
  submitAction({});
}

export function resumeRound(): void {
  withEngine((current) => current.resumeRound());
}

export function setDwell(ms: number): void {
  useGameStore.getState().setDwellMs(ms);
  withEngine((current) => current.setDwell(ms));
}
