export type Suit = 'm' | 'p' | 's' | 'z';

export interface ParsedTile {
  code: string;
  suit: Suit;
  num: number;
  isRed: boolean;
  isHonor: boolean;
  label: string;
  short: string;
  suitLabel: string;
  honor?: string;
}

export interface MeldView {
  raw: string;
  suit: Suit;
  tiles: string[];
  calledIndex: number | null;
  addedIndex: number | null;
  isKan: boolean;
  isClosedKan: boolean;
  isAddedKan: boolean;
  isOpenKan: boolean;
  label: string;
}

export interface DiscardView {
  code: string;
  riichi: boolean;
  /** 在内核 He._pai 中的原始下标，用于 3D 牌河保持稳定槽位。 */
  index: number;
}

const SUIT_LABEL: Record<Exclude<Suit, 'z'>, string> = {
  m: '万',
  p: '筒',
  s: '索',
};

const HONOR_CHAR: Record<number, string> = {
  1: '东',
  2: '南',
  3: '西',
  4: '北',
  5: '白',
  6: '发',
  7: '中',
};

const YAKU_NAMES: Record<string, string> = {
  立直: '立直',
  ダブル立直: '双立直',
  一発: '一发',
  門前清自摸和: '门前清自摸和',
  平和: '平和',
  断幺九: '断幺九',
  一盃口: '一杯口',
  二盃口: '二杯口',
  三色同順: '三色同顺',
  一気通貫: '一气通贯',
  混全帯幺九: '混全带幺九',
  純全帯幺九: '纯全带幺九',
  七対子: '七对子',
  対々和: '对对和',
  三暗刻: '三暗刻',
  三槓子: '三杠子',
  小三元: '小三元',
  混一色: '混一色',
  清一色: '清一色',
  国士無双: '国士无双',
  四暗刻: '四暗刻',
  大三元: '大三元',
  字一色: '字一色',
  小四喜: '小四喜',
  大四喜: '大四喜',
  緑一色: '绿一色',
  清老頭: '清老头',
  四槓子: '四杠子',
  九蓮宝燈: '九莲宝灯',
  天和: '天和',
  地和: '地和',
  赤ドラ: '赤宝牌',
  ドラ: '宝牌',
  裏ドラ: '里宝牌',
  槍槓: '抢杠',
  嶺上開花: '岭上开花',
  海底摸月: '海底摸月',
  河底撈魚: '河底捞鱼',
  混老頭: '混老头',
  三色同刻: '三色同刻',
};

/** 将引擎牌码（如 m5、p0、z1）规范成两位：花色 + 数字。 */
export function normalizeTileCode(input: string): string {
  const clean = String(input).replace(/[_*+\-=]+$/g, '');
  return clean.slice(0, 2);
}

export function parseTile(input: string): ParsedTile {
  const code = normalizeTileCode(input);
  const suit = code[0] as Suit;
  const rawNum = Number(code[1] ?? 0);
  const isHonor = suit === 'z';
  const isRed = !isHonor && rawNum === 0;
  const num = isRed ? 5 : rawNum;
  if (isHonor) {
    const honor = HONOR_CHAR[num] ?? '?';
    return {
      code,
      suit,
      num,
      isRed: false,
      isHonor: true,
      honor,
      label: honor,
      short: honor,
      suitLabel: '',
    };
  }
  const suitLabel = SUIT_LABEL[suit] ?? '';
  const label = `${isRed ? '赤' : ''}${num}${suitLabel}`;
  return {
    code,
    suit,
    num,
    isRed,
    isHonor: false,
    label,
    short: `${num}${suitLabel}`,
    suitLabel,
  };
}

export function tileLabel(code: string): string {
  return parseTile(code).label;
}

export function parseMeld(raw: string): MeldView {
  const suit = raw[0] as Suit;
  const dirIndex = raw.search(/[+\-=]/);
  const digits: { digit: string; pos: number }[] = [];
  for (let i = 1; i < raw.length; i++) {
    if (/\d/.test(raw[i])) digits.push({ digit: raw[i], pos: i });
  }
  let calledIndex: number | null = null;
  let addedIndex: number | null = null;
  if (dirIndex >= 0) {
    const before = digits.filter((d) => d.pos < dirIndex).length;
    calledIndex = before > 0 ? before - 1 : null;
    if (before < digits.length) addedIndex = digits.length - 1;
  }
  const tiles = digits.map((d) => suit + d.digit);
  const isKan = tiles.length === 4;
  const isClosedKan = isKan && dirIndex < 0;
  const isAddedKan = isKan && addedIndex !== null;
  const isOpenKan = isKan && dirIndex >= 0 && addedIndex === null;

  const labels = tiles.map((t) => tileLabel(t));
  const label = labels.length === 3 ? labels.join(' ') : labels[0] ?? raw;

  return {
    raw,
    suit,
    tiles,
    calledIndex,
    addedIndex,
    isKan,
    isClosedKan,
    isAddedKan,
    isOpenKan,
    label,
  };
}

export function meldActionLabel(raw: string, context: 'self' | 'response'): string {
  const meld = parseMeld(raw);
  const verb = context === 'response' ? '杠' : meld.isClosedKan ? '暗杠' : '加杠';
  if (meld.isKan) return `${verb} ${meld.label}`;
  const isPon = meld.tiles.every((t) => t[1] === meld.tiles[0][1]);
  if (isPon) return `碰 ${meld.label}`;
  return `吃 ${meld.tiles.map((t) => tileLabel(t)).join(' ')}`;
}

export function chiActionLabel(raw: string): string {
  const meld = parseMeld(raw);
  return `吃 ${meld.tiles.map((t) => tileLabel(t)).join(' ')}`;
}

export function ponActionLabel(raw: string): string {
  const meld = parseMeld(raw);
  return `碰 ${tileLabel(meld.tiles[0] ?? raw)}`;
}

export function openKanActionLabel(raw: string): string {
  const meld = parseMeld(raw);
  return `杠 ${tileLabel(meld.tiles[0] ?? raw)}`;
}

export function translateYaku(name: string): string {
  const exact = YAKU_NAMES[name];
  if (exact) return exact;
  const zhHonor = (value: string) => value.replace(/東/g, '东').replace(/發/g, '发');
  if (name.startsWith('翻牌 ')) return `役牌 ${zhHonor(name.slice(3))}`;
  if (name.startsWith('場風 ')) return `场风 ${zhHonor(name.slice(3))}`;
  if (name.startsWith('自風 ')) return `自风 ${zhHonor(name.slice(3))}`;
  if (name.startsWith('連風牌 ')) return `连风牌 ${zhHonor(name.slice(4))}`;
  return name;
}

export function roundWindLabel(zhuangfeng: number): string {
  return ['东', '南', '西', '北'][((zhuangfeng % 4) + 4) % 4] ?? '东';
}

export function seatWindLabel(relativeSeat: number): string {
  return ['东', '南', '西', '北'][((relativeSeat % 4) + 4) % 4] ?? '东';
}

export function roundLabel(zhuangfeng: number, jushu: number): string {
  return `${roundWindLabel(zhuangfeng)}${jushu + 1}局`;
}
