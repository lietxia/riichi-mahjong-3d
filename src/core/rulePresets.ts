import type { GameLength } from './types';

/**
 * 映射到 @kobalab/majiang-core 的规则键。
 * 说明：核心在终局计算中使用固定返点 30000：
 *   point = (defen - 30000) / 1000 + 順位点
 * 因此 25000 起点、30000 返点、+15/+5/-5/-15 顺位马可以直接用
 * 配給原点=25000、順位点=['15.0','5.0','-5.0','-15.0'] 表达。
 */
export function buildRule(length: GameLength): any {
  return {
    場数: length === 'east' ? 1 : 2,
    配給原点: 25000,
    順位点: ['15.0', '5.0', '-5.0', '-15.0'],
    連風牌は2符: false,

    赤牌: { m: 1, p: 1, s: 1 },
    クイタンあり: true,
    喰い替え許可レベル: 0,

    途中流局あり: true,
    流し満貫あり: true,
    ノーテン宣言あり: false,
    ノーテン罰あり: true,
    最大同時和了数: 2,
    連荘方式: 2,
    トビ終了あり: true,
    オーラス止めあり: true,
    延長戦方式: 0,

    一発あり: true,
    裏ドラあり: true,
    カンドラあり: true,
    カン裏あり: true,
    カンドラ後乗せ: true,
    ツモ番なしリーチあり: false,
    リーチ後暗槓許可レベル: 2,

    役満の複合あり: true,
    ダブル役満あり: true,
    数え役満あり: true,
    役満パオあり: true,
    切り上げ満貫あり: false,
  };
}

export const GAME_LENGTH_LABEL: Record<GameLength, string> = {
  east: '东风战',
  hanchan: '半庄',
};
