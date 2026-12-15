import { describe, expect, it } from 'vitest';
import {
  chiActionLabel,
  meldActionLabel,
  parseMeld,
  parseTile,
  ponActionLabel,
  tileLabel,
  translateYaku,
} from './tiles';

describe('tiles', () => {
  it('parses number, red five, and honor tiles', () => {
    expect(parseTile('m5')).toMatchObject({ suit: 'm', num: 5, isRed: false, label: '5万', suitLabel: '万' });
    expect(parseTile('p0')).toMatchObject({ suit: 'p', num: 5, isRed: true, label: '赤5筒' });
    expect(parseTile('z1')).toMatchObject({ isHonor: true, honor: '东', label: '东' });
    expect(tileLabel('s9*')).toBe('9索');
    expect(tileLabel('z7_')).toBe('中');
  });

  it('parses melds: chi, pon, open kan, closed kan, added kan', () => {
    const chi = parseMeld('m123-');
    expect(chi.tiles).toEqual(['m1', 'm2', 'm3']);
    expect(chi.calledIndex).toBe(2);
    expect(chi.isKan).toBe(false);
    expect(chiActionLabel('m123-')).toBe('吃 1万 2万 3万');

    const pon = parseMeld('p555+');
    expect(pon.tiles).toEqual(['p5', 'p5', 'p5']);
    expect(pon.calledIndex).toBe(2);
    expect(ponActionLabel('p555+')).toBe('碰 5筒');

    const openKan = parseMeld('s9999-');
    expect(openKan.isOpenKan).toBe(true);
    expect(openKan.tiles).toEqual(['s9', 's9', 's9', 's9']);
    expect(meldActionLabel('s9999-', 'response')).toBe('杠 9索');

    const closedKan = parseMeld('m1111');
    expect(closedKan.isClosedKan).toBe(true);
    expect(meldActionLabel('m1111', 'self')).toBe('暗杠 1万');

    const addedKan = parseMeld('m111+1');
    expect(addedKan.isAddedKan).toBe(true);
    expect(addedKan.tiles).toEqual(['m1', 'm1', 'm1', 'm1']);
    expect(addedKan.addedIndex).toBe(3);
    expect(meldActionLabel('m111+1', 'self')).toBe('加杠 1万');
  });

  it('translates common yaku names', () => {
    expect(translateYaku('立直')).toBe('立直');
    expect(translateYaku('門前清自摸和')).toBe('门前清自摸和');
    expect(translateYaku('翻牌 中')).toBe('役牌 中');
    expect(translateYaku('場風 東')).toBe('场风 东');
    expect(translateYaku('未知役')).toBe('未知役');
  });
});
