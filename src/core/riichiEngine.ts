import Majiang from '@kobalab/majiang-core';
import AI from '@kobalab/majiang-ai';
import { buildRule } from './rulePresets';
import {
  parseMeld,
  roundLabel,
  roundWindLabel,
  seatWindLabel,
  tileLabel,
  translateYaku,
  type DiscardView,
  type MeldView,
} from './tiles';
import type {
  EngineObserver,
  EngineOptions,
  FinalPlayer,
  FinalSummary,
  HumanAction,
  LegalPrompt,
  PlayerView,
  RoundResult,
  TableView,
  WinView,
} from './types';

const HUMAN_ID = 0;
const PLAYER_NAMES = ['你', '下家 AI', '对家 AI', '上家 AI'];
const DIRECTIONS = ['', '+', '=', '-'];

const BaseGame = Majiang.Game as any;
const BasePlayer = Majiang.Player as any;

function hashSeed(seed: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** mulberry32：可复现的 32 位随机数生成器。 */
export function createSeededRandom(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 与 majiang-core 的 Shan 牌山构成一致，但使用可复现洗牌。 */
export function createSeededShan(rule: any, random: () => number): any {
  const shan = new Majiang.Shan(rule);
  const hongpai = rule['赤牌'];
  const pai: string[] = [];
  for (const suit of ['m', 'p', 's', 'z']) {
    const max = suit === 'z' ? 7 : 9;
    for (let n = 1; n <= max; n++) {
      for (let i = 0; i < 4; i++) {
        if (n === 5 && suit !== 'z' && i < hongpai[suit]) pai.push(`${suit}0`);
        else pai.push(`${suit}${n}`);
      }
    }
  }
  for (let i = pai.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pai[i], pai[j]] = [pai[j], pai[i]];
  }
  shan._pai = pai;
  shan._baopai = [pai[4]];
  shan._fubaopai = rule['裏ドラあり'] ? [pai[9]] : null;
  return shan;
}

function translateDrawName(name: string): string {
  const map: Record<string, string> = {
    荒牌平局: '荒牌流局',
    九種九牌: '九种九牌',
    四風連打: '四风连打',
    四家立直: '四家立直',
    三家和: '三家和',
    四開槓: '四杠散了',
    流し満貫: '流局满贯',
  };
  return map[name] ?? name;
}

/** 从 Shoupai 中取出自家手牌（不含摸到的牌）与摸牌。 */
export function extractOwnHand(shoupai: any): { hand: string[]; drawn: string | null } {
  const bingpai = shoupai._bingpai;
  const counts: Record<'m' | 'p' | 's' | 'z', number[]> = {
    m: [...bingpai.m],
    p: [...bingpai.p],
    s: [...bingpai.s],
    z: [...bingpai.z],
  };
  const zimo = shoupai._zimo;
  const drawn = typeof zimo === 'string' && zimo.length === 2 ? zimo : null;

  if (drawn) {
    const suit = drawn[0] as 'm' | 'p' | 's' | 'z';
    const digit = Number(drawn[1]);
    if (digit === 0) {
      counts[suit][0]--;
      counts[suit][5]--;
    } else {
      counts[suit][digit]--;
    }
  }

  const hand: string[] = [];
  for (const suit of ['m', 'p', 's'] as const) {
    for (let n = 1; n <= 9; n++) {
      if (n === 5) {
        const red = counts[suit][0];
        for (let i = 0; i < red; i++) hand.push(`${suit}0`);
        const normal = counts[suit][5] - red;
        for (let i = 0; i < normal; i++) hand.push(`${suit}5`);
      } else {
        for (let i = 0; i < counts[suit][n]; i++) hand.push(`${suit}${n}`);
      }
    }
  }
  for (let n = 1; n <= 7; n++) {
    for (let i = 0; i < counts.z[n]; i++) hand.push(`z${n}`);
  }
  return { hand, drawn };
}

function countHandBacks(shoupai: any): number {
  const melds = shoupai._fulou?.length ?? 0;
  const hasDrawn = typeof shoupai._zimo === 'string' && shoupai._zimo.length === 2;
  return Math.max(0, 13 - melds * 3 + (hasDrawn ? 1 : 0));
}

function discardsFromHe(he: any): DiscardView[] {
  const pai: string[] = he?._pai ?? [];
  const out: DiscardView[] = [];
  for (let index = 0; index < pai.length; index++) {
    const raw = pai[index];
    if (/[+\-=]$/.test(raw)) continue; // 被鸣走的牌不再显示在牌河
    const riichi = raw.endsWith('*');
    out.push({ code: raw.slice(0, 2), riichi, index });
  }
  return out;
}

function parseHandString(value: string): { handTiles: string[]; melds: MeldView[] } {
  const shoupai = Majiang.Shoupai.fromString(value ?? '');
  const own = extractOwnHand(shoupai);
  const handTiles = own.drawn ? [...own.hand, own.drawn] : own.hand;
  const melds = (shoupai._fulou ?? []).map(parseMeld);
  return { handTiles, melds };
}

class PausableGame extends BaseGame {
  [key: string]: any;
  roundEndPending = false;
  pendingRoundCallback: (() => void) | null = null;
  engine: RiichiEngine;
  random: () => number;

  constructor(
    players: any[],
    callback: (paipu: any) => void,
    rule: any,
    title: string,
    engine: RiichiEngine,
    random: () => number,
  ) {
    super(players, callback, rule, title);
    this.engine = engine;
    this.random = random;
  }

  qipai(shan?: any): void {
    super.qipai(shan ?? createSeededShan(this._rule, this.random));
  }

  delay(callback: () => void, timeout?: number): void {
    if (this.roundEndPending) {
      this.roundEndPending = false;
      this.pendingRoundCallback = callback;
      this.engine.handleRoundEndCaptured();
      return;
    }
    super.delay(callback, timeout);
  }

  noteRoundEnded(): void {
    this.roundEndPending = true;
  }

  resumeRound(): void {
    const callback = this.pendingRoundCallback;
    this.pendingRoundCallback = null;
    if (callback) callback();
  }
}

export class HumanPlayer extends BasePlayer {
  [key: string]: any;
  engine: RiichiEngine;

  constructor(engine: RiichiEngine) {
    super();
    this.engine = engine;
  }

  private respond(reply: HumanAction | Record<string, never>): void {
    const callback = this._callback;
    this._callback = null;
    if (callback) callback(reply);
  }

  action_kaiju(): void {
    this.respond({});
  }

  action_qipai(): void {
    this.respond({});
  }

  action_zimo(zimo: any, gangzimo: boolean): void {
    if (zimo.l !== this._menfeng) {
      this.respond({});
      return;
    }
    const shoupai = this.shoupai;
    const discards: string[] = this.get_dapai(shoupai) ?? [];
    const riichiDiscards = discards.filter((p: string) => this.allow_lizhi(shoupai, p));
    const gangs: string[] = this.get_gang_mianzi(shoupai) ?? [];
    const canTsumo = !!this.allow_hule(shoupai, null, gangzimo);
    const canNineTerminals = !!this.allow_pingju(shoupai);
    this.engine.setPrompt(
      {
        mode: 'self',
        canTsumo,
        canRon: false,
        canRiichi: riichiDiscards.length > 0,
        canNineTerminals,
        canPass: false,
        discards,
        riichiDiscards,
        gangs,
        chi: [],
        pon: [],
        kan: [],
      },
      this._callback,
    );
  }

  action_dapai(dapai: any): void {
    if (dapai.l === this._menfeng) {
      this.respond({});
      return;
    }
    const direction = DIRECTIONS[(4 + this._model.lunban - this._menfeng) % 4];
    const p = dapai.p.slice(0, 2) + direction;
    const canRon = !!this.allow_hule(this.shoupai, p);
    const chi: string[] = this.get_chi_mianzi(this.shoupai, p) ?? [];
    const pon: string[] = this.get_peng_mianzi(this.shoupai, p) ?? [];
    const kan: string[] = this.get_gang_mianzi(this.shoupai, p) ?? [];
    if (!canRon && chi.length === 0 && pon.length === 0 && kan.length === 0) {
      this.respond({});
      return;
    }
    this.engine.setPrompt(
      {
        mode: 'response',
        canTsumo: false,
        canRon,
        canRiichi: false,
        canNineTerminals: false,
        canPass: true,
        discards: [],
        riichiDiscards: [],
        gangs: [],
        chi,
        pon,
        kan,
      },
      this._callback,
    );
  }

  action_fulou(fulou: any): void {
    if (fulou.l !== this._menfeng) {
      this.respond({});
      return;
    }
    if (/^[mpsz]\d{4}/.test(fulou.m)) {
      this.respond({});
      return;
    }
    const discards: string[] = this.get_dapai(this.shoupai) ?? [];
    if (discards.length === 0) {
      this.respond({});
      return;
    }
    this.engine.setPrompt(
      {
        mode: 'afterCall',
        canTsumo: false,
        canRon: false,
        canRiichi: false,
        canNineTerminals: false,
        canPass: false,
        discards,
        riichiDiscards: [],
        gangs: [],
        chi: [],
        pon: [],
        kan: [],
      },
      this._callback,
    );
  }

  action_gang(gang: any): void {
    if (gang.l === this._menfeng || /^[mpsz]\d{4}$/.test(gang.m)) {
      this.respond({});
      return;
    }
    const direction = DIRECTIONS[(4 + this._model.lunban - this._menfeng) % 4];
    const p = gang.m[0] + gang.m.slice(-1) + direction;
    const canRon = !!this.allow_hule(this.shoupai, p, true);
    if (!canRon) {
      this.respond({});
      return;
    }
    this.engine.setPrompt(
      {
        mode: 'chankan',
        canTsumo: false,
        canRon: true,
        canRiichi: false,
        canNineTerminals: false,
        canPass: true,
        discards: [],
        riichiDiscards: [],
        gangs: [],
        chi: [],
        pon: [],
        kan: [],
      },
      this._callback,
    );
  }

  action_hule(): void {
    this.respond({});
  }

  action_pingju(): void {
    this.respond({});
  }

  action_jieju(): void {
    this.respond({});
  }
}

class GameView {
  engine: RiichiEngine;

  constructor(engine: RiichiEngine) {
    this.engine = engine;
  }

  kaiju(): void {
    this.engine.sync();
  }

  redraw(): void {
    this.engine.onRedraw();
  }

  update(paipu?: any): void {
    this.engine.onViewUpdate(paipu);
  }

  say(name: string, l: number): void {
    this.engine.onSay(name, l);
  }

  summary(paipu: any): void {
    this.engine.onSummary(paipu);
  }
}

export class RiichiEngine {
  private observer: EngineObserver;
  private options: EngineOptions;
  private names = PLAYER_NAMES.slice();
  private game: PausableGame | null = null;
  private disposed = false;
  private prompt: LegalPrompt | null = null;
  private pendingReply: ((reply: HumanAction | Record<string, never>) => void) | null = null;
  private phase: TableView['phase'] = 'playing';
  private roundLabelState = '东1局';
  private roundWindState = '东';
  private handNumberState = 1;
  private lastMessage = '准备开始';
  private winEvents: any[] = [];
  private drawEvent: any | null = null;
  private roundResult: RoundResult | null = null;
  private pendingRoundResume: (() => void) | null = null;
  private summarySent = false;
  private seed = '';
  private roundSerial = 0;

  constructor(observer: EngineObserver, options: EngineOptions) {
    this.observer = observer;
    this.options = { ...options };
  }

  start(): void {
    if (this.disposed) return;
    const rule = Majiang.rule(buildRule(this.options.length));
    this.seed = this.options.seed ?? Math.random().toString(36).slice(2, 10);
    const random = createSeededRandom(this.seed);
    const human = new HumanPlayer(this);
    const players = [human, new AI(), new AI(), new AI()];
    const game = new PausableGame(
      players,
      (paipu: any) => this.onGameFinished(paipu),
      rule,
      '立直麻将 · 2D 测试台',
      this,
      random,
    );
    game.model.player = this.names.slice();
    game.view = new GameView(this);
    game.dwell = this.options.dwellMs;
    this.game = game;

    this.phase = 'playing';
    this.prompt = null;
    this.pendingReply = null;
    this.roundResult = null;
    this.pendingRoundResume = null;
    this.winEvents = [];
    this.drawEvent = null;
    this.summarySent = false;
    this.roundLabelState = '东1局';
    this.roundWindState = '东';
    this.handNumberState = 1;
    this.lastMessage = '配牌中…';

    const qijia = this.options.qijia ?? Math.floor(random() * 4);
    game.kaiju(qijia);
  }

  getSeed(): string {
    return this.seed;
  }

  dispose(): void {
    this.disposed = true;
    this.pendingReply = null;
    this.prompt = null;
    this.pendingRoundResume = null;
    if (this.game) {
      this.game.pendingRoundCallback = null;
      this.game.roundEndPending = false;
      try {
        this.game.stop(() => {});
      } catch {
        // ignore
      }
    }
  }

  setDwell(ms: number): void {
    this.options.dwellMs = ms;
    if (this.game) this.game.dwell = ms;
  }

  setPrompt(prompt: LegalPrompt, callback: (reply: HumanAction | Record<string, never>) => void): void {
    if (this.disposed) return;
    this.prompt = prompt;
    this.pendingReply = callback;
    this.sync();
  }

  reply(action: HumanAction | Record<string, never>): void {
    if (this.disposed) return;
    const callback = this.pendingReply;
    if (!callback) return;
    this.pendingReply = null;
    this.prompt = null;
    callback(action);
    this.sync();
  }

  resumeRound(): void {
    if (this.disposed) return;
    const resume = this.pendingRoundResume;
    if (!resume) return;
    this.pendingRoundResume = null;
    this.phase = 'playing';
    resume();
  }

  handleRoundEndCaptured(): void {
    if (this.disposed) return;
    this.prompt = null;
    this.pendingReply = null;
    this.phase = 'roundEnd';
    const result = this.buildRoundResult();
    this.roundResult = result;
    this.pendingRoundResume = () => {
      if (this.disposed || !this.game) return;
      this.game.resumeRound();
    };
    this.sync();
    this.observer.onRoundEnd(result, () => this.resumeRound());
  }

  onRedraw(): void {
    if (this.disposed) return;
    const model = this.game?.model;
    if (model) {
      this.roundLabelState = roundLabel(model.zhuangfeng ?? 0, model.jushu ?? 0);
      this.roundWindState = roundWindLabel(model.zhuangfeng ?? 0);
      this.handNumberState = (model.jushu ?? 0) + 1;
    }
    this.winEvents = [];
    this.drawEvent = null;
    this.roundResult = null;
    this.pendingRoundResume = null;
    this.phase = 'playing';
    this.prompt = null;
    this.pendingReply = null;
    this.lastMessage = '配牌完成';
    this.roundSerial += 1;
    this.sync();
  }

  onViewUpdate(paipu?: any): void {
    if (this.disposed) return;
    if (!paipu) {
      // Game.last() 开头会调用 view.update()；紧接着的 delay 回调就是下一局或终局。
      this.game?.noteRoundEnded();
      return;
    }
    if (paipu.hule) {
      this.winEvents.push(paipu.hule);
      this.lastMessage = '和牌！';
    } else if (paipu.pingju) {
      this.drawEvent = paipu.pingju;
      this.lastMessage = `流局：${translateDrawName(paipu.pingju.name)}`;
    } else if (paipu.zimo) {
      this.lastMessage = `${this.nameOfRelative(paipu.zimo.l)} 摸牌`;
    } else if (paipu.dapai) {
      const riichi = String(paipu.dapai.p).endsWith('*');
      this.lastMessage = `${this.nameOfRelative(paipu.dapai.l)} 打出 ${tileLabel(paipu.dapai.p)}${
        riichi ? '（立直）' : ''
      }`;
    } else if (paipu.fulou) {
      this.lastMessage = `${this.nameOfRelative(paipu.fulou.l)} ${this.meldDescription(paipu.fulou.m)}`;
    } else if (paipu.gang) {
      this.lastMessage = `${this.nameOfRelative(paipu.gang.l)} ${this.meldDescription(paipu.gang.m)}`;
    } else if (paipu.gangzimo) {
      this.lastMessage = `${this.nameOfRelative(paipu.gangzimo.l)} 岭上摸牌`;
    } else if (paipu.kaigang) {
      this.lastMessage = `翻杠宝牌 ${tileLabel(paipu.kaigang.baopai)}`;
    }
    this.sync();
  }

  onSay(name: string, l: number): void {
    if (this.disposed) return;
    const map: Record<string, string> = {
      zimo: '自摸',
      rong: '荣和',
      gang: '杠',
      peng: '碰',
      chi: '吃',
      lizhi: '立直',
    };
    if (map[name]) this.lastMessage = `${this.nameOfRelative(l)} ${map[name]}`;
  }

  onSummary(paipu: any): void {
    if (this.disposed) return;
    this.phase = 'gameEnd';
    this.prompt = null;
    this.pendingReply = null;
    this.pendingRoundResume = null;
    this.summarySent = true;
    const players: FinalPlayer[] = [];
    for (let id = 0; id < 4; id++) {
      players.push({
        id,
        name: this.names[id] ?? paipu.player?.[id] ?? `玩家${id}`,
        rank: paipu.rank?.[id] ?? 0,
        score: paipu.defen?.[id] ?? 0,
        point: Number(paipu.point?.[id] ?? 0),
      });
    }
    players.sort((a, b) => a.rank - b.rank);
    const summary: FinalSummary = { players };
    this.sync();
    this.observer.onGameEnd(summary);
  }

  private onGameFinished(paipu: any): void {
    if (this.disposed) return;
    if (!this.summarySent) this.onSummary(paipu);
  }

  private nameOfRelative(relativeSeat: number): string {
    const id = this.game?.model?.player_id?.[relativeSeat];
    return this.names[id] ?? `玩家${id ?? '?'}`;
  }

  private meldDescription(raw: string): string {
    const meld = parseMeld(raw);
    if (meld.isKan) return `杠 ${tileLabel(meld.tiles[0] ?? raw)}`;
    const isPon = meld.tiles.every((t) => t[1] === meld.tiles[0]?.[1]);
    return `${isPon ? '碰' : '吃'} ${meld.tiles.map((t) => tileLabel(t)).join(' ')}`;
  }

  private buildView(): TableView | null {
    const game = this.game;
    if (!game) return null;
    const model = game.model;
    const playerId: number[] = model.player_id ?? [0, 1, 2, 3];
    const shan = model.shan;
    const doraIndicators: string[] = (shan?.baopai ?? []).filter(Boolean);
    const doraTiles = doraIndicators
      .map((p: string) => {
        try {
          return Majiang.Shan.zhenbaopai(p);
        } catch {
          return '';
        }
      })
      .filter(Boolean);

    const players: PlayerView[] = [];
    for (let id = 0; id < 4; id++) {
      const rel = playerId.indexOf(id);
      const shoupai = model.shoupai?.[rel];
      const he = model.he?.[rel];
      let hand: string[] | null = null;
      let drawn: string | null = null;
      let melds: MeldView[] = [];
      let handBacks = 0;
      if (shoupai) {
        if (id === HUMAN_ID) {
          const own = extractOwnHand(shoupai);
          hand = own.hand;
          drawn = own.drawn;
        }
        handBacks = countHandBacks(shoupai);
        melds = (shoupai._fulou ?? []).map(parseMeld);
      }
      players.push({
        id,
        name: this.names[id] ?? `玩家${id}`,
        seatWind: seatWindLabel(rel >= 0 ? rel : id),
        isDealer: rel === 0,
        isTurn: rel >= 0 && model.lunban === rel,
        score: model.defen?.[id] ?? 0,
        riichi: !!shoupai?._lizhi,
        hand,
        drawn,
        handBacks,
        melds,
        discards: discardsFromHe(he),
      });
    }

    return {
      phase: this.phase,
      roundSerial: this.roundSerial,
      roundLabel: this.roundLabelState,
      roundWind: this.roundWindState,
      handNumber: this.handNumberState,
      honba: model.changbang ?? 0,
      riichiSticks: model.lizhibang ?? 0,
      remainingTiles: shan?.paishu ?? 0,
      doraIndicators,
      doraTiles,
      players,
      turnPlayerId: model.lunban >= 0 ? (playerId[model.lunban] ?? null) : null,
      message: this.lastMessage,
    };
  }

  private buildRoundResult(): RoundResult {
    const game = this.game;
    const model = game?.model;
    const playerId: number[] = model?.player_id ?? [0, 1, 2, 3];
    const deltas = [0, 0, 0, 0];
    const wins: WinView[] = [];

    for (const hule of this.winEvents) {
      const winnerId = playerId[hule.l] ?? hule.l;
      const fromId = hule.baojia != null ? (playerId[hule.baojia] ?? hule.baojia) : null;
      const parsed = parseHandString(hule.shoupai);
      const win: WinView = {
        winnerId,
        winnerName: this.names[winnerId] ?? `玩家${winnerId}`,
        fromId,
        fromName: fromId != null ? (this.names[fromId] ?? `玩家${fromId}`) : null,
        isTsumo: hule.baojia == null,
        yaku: (hule.hupai ?? []).map((y: any) => ({ name: translateYaku(y.name), han: y.fanshu })),
        fu: hule.fu ?? null,
        han: hule.fanshu ?? null,
        damanguan: hule.damanguan ?? null,
        deltas: [0, 0, 0, 0],
        handTiles: parsed.handTiles,
        melds: parsed.melds,
        uraIndicators: hule.fubaopai ?? [],
      };
      for (let l = 0; l < 4; l++) {
        const abs = playerId[l] ?? l;
        const value = hule.fenpei?.[l] ?? 0;
        win.deltas[abs] += value;
        deltas[abs] += value;
      }
      wins.push(win);
    }

    let drawName: string | null = null;
    const tenpaiIds: number[] = [];
    if (this.drawEvent) {
      drawName = translateDrawName(this.drawEvent.name);
      for (let l = 0; l < 4; l++) {
        const abs = playerId[l] ?? l;
        const value = this.drawEvent.fenpei?.[l] ?? 0;
        deltas[abs] += value;
        if (this.drawEvent.shoupai?.[l]) tenpaiIds.push(abs);
      }
    }

    const scores = [0, 1, 2, 3].map((id) => model?.defen?.[id] ?? 0);
    return {
      kind: wins.length > 0 ? 'win' : 'draw',
      roundLabel: this.roundLabelState,
      wins,
      drawName,
      tenpaiIds,
      deltas,
      scores,
    };
  }

  getRoundResult(): RoundResult | null {
    return this.roundResult;
  }

  sync(): void {
    if (this.disposed) return;
    const view = this.buildView();
    if (!view) return;
    this.observer.onUpdate(view, this.prompt);
  }
}
