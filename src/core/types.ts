import type { DiscardView, MeldView } from './tiles';

export type GameLength = 'east' | 'hanchan';

export type PromptMode = 'self' | 'response' | 'afterCall' | 'chankan';

export interface LegalPrompt {
  mode: PromptMode;
  canTsumo: boolean;
  canRon: boolean;
  canRiichi: boolean;
  canNineTerminals: boolean;
  canPass: boolean;
  /** 自己回合或鸣牌后可以打出的牌（含 `_` 表示摸切）。 */
  discards: string[];
  /** 可以立直打出的牌（基础形式，不含 `*`）。 */
  riichiDiscards: string[];
  /** 自己回合的暗杠/加杠，或响应别人打牌/加杠的杠。 */
  gangs: string[];
  chi: string[];
  pon: string[];
  kan: string[];
}

export interface PlayerView {
  id: number;
  name: string;
  seatWind: string;
  isDealer: boolean;
  isTurn: boolean;
  score: number;
  riichi: boolean;
  /** 仅人类玩家有值；AI 手牌不会进入 UI 视图。 */
  hand: string[] | null;
  drawn: string | null;
  handBacks: number;
  melds: MeldView[];
  discards: DiscardView[];
}

export interface TableView {
  phase: 'playing' | 'roundEnd' | 'gameEnd';
  roundSerial: number;
  roundLabel: string;
  roundWind: string;
  handNumber: number;
  honba: number;
  riichiSticks: number;
  remainingTiles: number;
  doraIndicators: string[];
  doraTiles: string[];
  players: PlayerView[];
  turnPlayerId: number | null;
  message: string;
}

export interface YakuView {
  name: string;
  han: number;
}

export interface WinView {
  winnerId: number;
  winnerName: string;
  fromId: number | null;
  fromName: string | null;
  isTsumo: boolean;
  yaku: YakuView[];
  fu: number | null;
  han: number | null;
  damanguan: number | null;
  deltas: number[];
  handTiles: string[];
  melds: MeldView[];
  uraIndicators: string[];
}

export interface RoundResult {
  kind: 'win' | 'draw';
  roundLabel: string;
  wins: WinView[];
  drawName: string | null;
  tenpaiIds: number[];
  deltas: number[];
  scores: number[];
}

export interface FinalPlayer {
  id: number;
  name: string;
  rank: number;
  score: number;
  point: number;
}

export interface FinalSummary {
  players: FinalPlayer[];
}

export type HumanAction =
  | { dapai: string }
  | { hule: '-' }
  | { fulou: string }
  | { gang: string }
  | { daopai: '-' }
  | Record<string, never>;

export interface EngineOptions {
  length: GameLength;
  dwellMs: number;
  seed?: string;
  qijia?: number;
  humanSeat?: number;
}

export interface EngineObserver {
  onUpdate(view: TableView, prompt: LegalPrompt | null): void;
  onRoundEnd(result: RoundResult, resume: () => void): void;
  onGameEnd(summary: FinalSummary): void;
  onError(message: string): void;
}
