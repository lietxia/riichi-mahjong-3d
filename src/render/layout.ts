import * as THREE from 'three/webgpu';
import type { MeldView } from '../core/tiles';
import type { TableView } from '../core/types';

export const TILE = {
  W: 0.62,
  H: 0.84,
  T: 0.44,
} as const;

export const LAYOUT = {
  handGap: 0.66,
  handZ: 7.35,
  handCenterX: -0.65,
  handDrawnGap: 0.5,
  meldStartX: 4.55,
  meldGap: 0.48,
  meldRowZ: [7.05, 7.6] as const,
  meldsPerRow: 2,
  wallGap: 0.68,
  wallDist: 6.2,
  wallStacks: 17,
  wallLevels: 2,
  riverZ0: 2.2,
  riverDx: 0.68,
  riverDz: 0.9,
  riverCols: 6,
  tableHalf: 9.4,
  feltHalf: 8.6,
  consoleHalf: 1.6,
  wallDeadTiles: 14,
  wallLiveTiles: 122,
  /** 座位 0 右端 7 墩为王牌：stack 10..11 岭上牌，stack 12..16 宝牌/里宝牌。 */
  wallDeadStackStart: 10,
  wallDeadStacks: 7,
  wallRinshanStacks: 2,
  wallDoraStackStart: 12,
  wallDoraStacks: 5,
} as const;

/** 座位 0=下方（本地玩家），1=右，2=上方，3=左。 */
export const SEAT_YAW = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

export function seatToWorld(seat: number, x: number, y: number, z: number): [number, number, number] {
  const yaw = SEAT_YAW[((seat % 4) + 4) % 4];
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c + z * s, y, -x * s + z * c];
}

export function seatYawQuat(seat: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), SEAT_YAW[((seat % 4) + 4) % 4]);
}

/** 座位局部旋转 → 世界旋转。 */
export function seatQuat(seat: number, x: number, y: number, z: number, order: THREE.EulerOrder = 'YXZ'): THREE.Quaternion {
  const local = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));
  return seatYawQuat(seat).multiply(local);
}

/** 手牌立起：牌面朝座位方向；sideways 用于立直宣言牌横置。 */
export function standingQuat(seat: number, sideways = false): THREE.Quaternion {
  return seatQuat(seat, 0, 0, sideways ? Math.PI / 2 : 0);
}

/** 牌平放桌面：faceDown=false 牌面朝上，true 牌背朝上；yaw 为桌面内旋转。 */
export function flatQuat(seat: number, yaw = 0, faceDown = false): THREE.Quaternion {
  return seatQuat(seat, faceDown ? Math.PI / 2 : -Math.PI / 2, yaw, 0, 'YXZ');
}

export function handTilePosition(
  seat: number,
  index: number,
  count: number,
  isDrawn = false,
): [number, number, number] {
  const y = TILE.H / 2 + 0.025;
  if (isDrawn) {
    const rightmost = LAYOUT.handCenterX + (Math.max(count, 1) - 1) * 0.5 * LAYOUT.handGap;
    const x = count > 0 ? rightmost + LAYOUT.handDrawnGap : LAYOUT.handCenterX;
    return seatToWorld(seat, x, y, LAYOUT.handZ);
  }
  const x = LAYOUT.handCenterX + (index - (count - 1) / 2) * LAYOUT.handGap;
  return seatToWorld(seat, x, y, LAYOUT.handZ);
}

export function riverPosition(seat: number, rawIndex: number): [number, number, number] {
  const col = rawIndex % LAYOUT.riverCols;
  const row = Math.floor(rawIndex / LAYOUT.riverCols);
  const x = (col - (LAYOUT.riverCols - 1) / 2) * LAYOUT.riverDx;
  const z = LAYOUT.riverZ0 + row * LAYOUT.riverDz;
  return seatToWorld(seat, x, TILE.T / 2 + 0.014, z);
}

export interface MeldSlot {
  meldIndex: number;
  tileIndex: number;
  key: string;
  code: string;
  position: [number, number, number];
  quaternion: THREE.Quaternion;
}

export function meldSlots(seat: number, melds: MeldView[]): MeldSlot[] {
  const out: MeldSlot[] = [];
  let xCursor = LAYOUT.meldStartX;
  let row = 0;
  melds.forEach((meld, meldIndex) => {
    if (meldIndex > 0 && meldIndex % LAYOUT.meldsPerRow === 0) {
      row += 1;
      xCursor = LAYOUT.meldStartX;
    }
    const z = LAYOUT.meldRowZ[Math.min(row, LAYOUT.meldRowZ.length - 1)] + Math.max(0, row - 1) * 0.55;
    meld.tiles.forEach((code, tileIndex) => {
      const x = xCursor + tileIndex * LAYOUT.meldGap;
      const called = meld.calledIndex === tileIndex;
      out.push({
        meldIndex,
        tileIndex,
        key: `meld:${seat}:${meldIndex}:${tileIndex}`,
        code,
        position: seatToWorld(seat, x, TILE.T / 2 + 0.016, z),
        quaternion: flatQuat(seat, called ? Math.PI / 2 : 0),
      });
    });
    xCursor += meld.tiles.length * LAYOUT.meldGap + 0.2;
  });
  return out;
}

export interface WallSlot {
  key: string;
  seat: number;
  stack: number;
  level: number;
  index: number;
  isDead: boolean;
  liveOrder: number;
  /** 内核 Shan._pai 中的下标（0..13 王牌，14..135 活牌）；-1 表示未使用。 */
  deadIndex: number;
  position: [number, number, number];
  quaternion: THREE.Quaternion;
}

let cachedWallSlots: WallSlot[] | null = null;

/**
 * 136 张牌山槽位：四家各 17 墩 × 2 层。
 * 王牌位于座位 0 右端 7 墩（stack 10..16），与内核 Shan._pai 的对应关系：
 *   stack 10/11 = 岭上牌 4 张（内核索引 0..3，gangzimo 从 shift() 端取）；
 *   stack 12..16 上层 = 宝牌表示牌 5 张（内核索引 4..8，baopai）；
 *   stack 12..16 下层 = 里宝牌表示牌 5 张（内核索引 9..13，fubaopai）。
 * 活牌消耗顺序从紧贴王牌的 stack 9 开始，绕桌一周，与内核 zimo() 从 pop() 端取牌一致。
 */
export function getWallSlots(): WallSlot[] {
  if (cachedWallSlots) return cachedWallSlots;
  const slots: WallSlot[] = [];
  let index = 0;
  for (let seat = 0; seat < 4; seat++) {
    for (let stack = 0; stack < LAYOUT.wallStacks; stack++) {
      for (let level = 0; level < LAYOUT.wallLevels; level++) {
        const isDead = seat === 0 && stack >= LAYOUT.wallDeadStackStart;
        const localX = (stack - (LAYOUT.wallStacks - 1) / 2) * LAYOUT.wallGap;
        const y = TILE.T / 2 + 0.012 + level * (TILE.T + 0.006);
        let deadIndex = -1;
        if (isDead) {
          if (stack === LAYOUT.wallDeadStackStart) deadIndex = level === 1 ? 3 : 2;
          else if (stack === LAYOUT.wallDeadStackStart + 1) deadIndex = level === 1 ? 1 : 0;
          else deadIndex = level === 1 ? stack - 8 : stack - 3;
        }
        slots.push({
          key: `wall:${seat}:${stack}:${level}`,
          seat,
          stack,
          level,
          index,
          isDead,
          liveOrder: -1,
          deadIndex,
          position: seatToWorld(seat, localX, y, LAYOUT.wallDist),
          quaternion: flatQuat(seat, 0, true),
        });
        index++;
      }
    }
  }

  // 活牌消耗顺序：座位 0 从紧贴王牌的 stack 9 向 stack 0，再依次经座位 3 → 2 → 1，
  // 每个座位从 stack 16 向 stack 0，同一墩先上层后下层；最后回到王牌另一端。
  const drawOrder: string[] = [];
  const add = (seat: number, stack: number) => {
    drawOrder.push(`wall:${seat}:${stack}:1`);
    drawOrder.push(`wall:${seat}:${stack}:0`);
  };
  for (let stack = LAYOUT.wallDeadStackStart - 1; stack >= 0; stack--) add(0, stack);
  for (const seat of [3, 2, 1]) {
    for (let stack = LAYOUT.wallStacks - 1; stack >= 0; stack--) add(seat, stack);
  }
  const orderMap = new Map(drawOrder.map((key, index) => [key, index]));
  for (const slot of slots) {
    if (!slot.isDead) slot.liveOrder = orderMap.get(slot.key) ?? -1;
  }
  cachedWallSlots = slots;
  return slots;
}

export function visibleWallKeys(remainingTiles: number): Set<string> {
  const keys = new Set<string>();
  const remaining = Math.max(0, Math.min(LAYOUT.wallLiveTiles, remainingTiles));
  const consumed = LAYOUT.wallLiveTiles - remaining;
  for (const slot of getWallSlots()) {
    if (slot.isDead || slot.liveOrder >= consumed) keys.add(slot.key);
  }
  return keys;
}

/** 新牌从牌山飞出的起点（靠近对应座位的牌山）。 */
export function wallSource(seat: number, index = 0): { position: [number, number, number]; quaternion: THREE.Quaternion } {
  const stack = ((index % LAYOUT.wallStacks) + LAYOUT.wallStacks) % LAYOUT.wallStacks;
  const level = index % LAYOUT.wallLevels;
  const localX = (stack - (LAYOUT.wallStacks - 1) / 2) * LAYOUT.wallGap;
  const y = TILE.T / 2 + 0.03 + level * (TILE.T + 0.006);
  return {
    position: seatToWorld(seat, localX, y, LAYOUT.wallDist),
    quaternion: flatQuat(seat, 0, true),
  };
}

export function handCenter(seat: number): { position: [number, number, number]; quaternion: THREE.Quaternion } {
  return {
    position: seatToWorld(seat, LAYOUT.handCenterX, TILE.H / 2 + 0.025, LAYOUT.handZ),
    quaternion: standingQuat(seat),
  };
}

export function riverCenter(seat: number): { position: [number, number, number]; quaternion: THREE.Quaternion } {
  return {
    position: seatToWorld(seat, 0, TILE.T / 2 + 0.03, LAYOUT.riverZ0 + 0.45),
    quaternion: flatQuat(seat, 0),
  };
}

export type TileSlotKind = 'wall' | 'hand' | 'drawn' | 'back' | 'river' | 'meld';

export interface TileSlot {
  key: string;
  kind: TileSlotKind;
  seat: number;
  code: string | null;
  position: [number, number, number];
  quaternion: THREE.Quaternion;
  source?: 'wall' | 'hand' | 'river';
  order?: number;
  isDrawn?: boolean;
  pickable?: boolean;
}

/** 根据当前 TableView 生成 3D 牌槽位；纯函数，便于测试。 */
export function buildTileSlots(view: TableView): TileSlot[] {
  const slots: TileSlot[] = [];
  const wallKeys = visibleWallKeys(view.remainingTiles);
  for (const wall of getWallSlots()) {
    if (!wallKeys.has(wall.key)) continue;
    let code: string | null = null;
    let quaternion = wall.quaternion;
    // 王牌 5 墩的上层是宝牌表示牌：按内核 baopai 顺序翻开显示，里宝牌与未翻开的仍背朝上。
    if (
      wall.isDead &&
      wall.level === 1 &&
      wall.stack >= LAYOUT.wallDoraStackStart &&
      wall.deadIndex >= 4
    ) {
      const index = wall.deadIndex - 4;
      if (index < view.doraIndicators.length) {
        code = view.doraIndicators[index];
        quaternion = flatQuat(wall.seat, 0, false);
      }
    }
    slots.push({
      key: wall.key,
      kind: 'wall',
      seat: wall.seat,
      code,
      position: wall.position,
      quaternion,
      order: wall.liveOrder >= 0 ? wall.liveOrder : wall.index,
    });
  }

  for (const player of view.players) {
    const seat = player.id;
    if (seat === 0) {
      const hand = player.hand ?? [];
      const seen = new Map<string, number>();
      hand.forEach((code, index) => {
        const occurrence = seen.get(code) ?? 0;
        seen.set(code, occurrence + 1);
        slots.push({
          key: `hand:0:${code}:${occurrence}`,
          kind: 'hand',
          seat: 0,
          code,
          position: handTilePosition(0, index, hand.length, false),
          quaternion: standingQuat(0),
          source: 'wall',
          order: index,
          pickable: true,
        });
      });
      if (player.drawn) {
        slots.push({
          key: `drawn:0:${player.drawn}`,
          kind: 'drawn',
          seat: 0,
          code: player.drawn,
          position: handTilePosition(0, hand.length, hand.length, true),
          quaternion: standingQuat(0),
          source: 'wall',
          order: hand.length,
          isDrawn: true,
          pickable: true,
        });
      }
    } else {
      for (let i = 0; i < player.handBacks; i++) {
        slots.push({
          key: `back:${seat}:${i}`,
          kind: 'back',
          seat,
          code: null,
          position: handTilePosition(seat, i, player.handBacks, false),
          quaternion: standingQuat(seat),
          source: 'wall',
          order: i,
        });
      }
    }

    for (const discard of player.discards) {
      slots.push({
        key: `river:${seat}:${discard.index}`,
        kind: 'river',
        seat,
        code: discard.code,
        position: riverPosition(seat, discard.index),
        quaternion: flatQuat(seat, discard.riichi ? Math.PI / 2 : 0),
        source: 'hand',
        order: discard.index,
      });
    }

    for (const meld of meldSlots(seat, player.melds)) {
      slots.push({
        key: meld.key,
        kind: 'meld',
        seat,
        code: meld.code,
        position: meld.position,
        quaternion: meld.quaternion,
        source: 'river',
        order: meld.meldIndex * 4 + meld.tileIndex,
      });
    }
  }

  return slots;
}
