import { create } from 'zustand';
import type { FinalSummary, GameLength, LegalPrompt, RoundResult, TableView } from '../core/types';

interface GameStore {
  view: TableView | null;
  prompt: LegalPrompt | null;
  roundResult: RoundResult | null;
  finalSummary: FinalSummary | null;
  gameLength: GameLength;
  dwellMs: number;
  seed: string | null;
  error: string | null;
  setView: (view: TableView, prompt: LegalPrompt | null) => void;
  setRoundResult: (result: RoundResult) => void;
  setFinalSummary: (summary: FinalSummary) => void;
  setGameLength: (length: GameLength) => void;
  setDwellMs: (ms: number) => void;
  setError: (message: string | null) => void;
  resetForNewGame: (length: GameLength, dwellMs: number, seed: string) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  view: null,
  prompt: null,
  roundResult: null,
  finalSummary: null,
  gameLength: 'east',
  dwellMs: 300,
  seed: null,
  error: null,

  setView: (view, prompt) =>
    set((state) => ({
      view,
      prompt,
      roundResult: view.phase === 'playing' ? null : state.roundResult,
      error: null,
    })),

  setRoundResult: (result) => set({ roundResult: result }),

  setFinalSummary: (summary) => set({ finalSummary: summary, roundResult: null, prompt: null }),

  setGameLength: (length) => set({ gameLength: length }),

  setDwellMs: (ms) => set({ dwellMs: ms }),

  setError: (message) => set({ error: message }),

  resetForNewGame: (length, dwellMs, seed) =>
    set({
      view: null,
      prompt: null,
      roundResult: null,
      finalSummary: null,
      error: null,
      gameLength: length,
      dwellMs,
      seed,
    }),
}));
