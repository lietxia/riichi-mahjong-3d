import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import type { PlayerView, TableView } from '../core/types';
import {
  LAYOUT,
  SEAT_YAW,
  buildTileSlots,
  flatQuat,
  getWallSlots,
  handTilePosition,
  meldSlots,
  riverPosition,
  seatToWorld,
  standingQuat,
  visibleWallKeys,
} from './layout';
import { parseMeld } from '../core/tiles';

function expectVec(actual: [number, number, number], expected: [number, number, number]) {
  expect(actual[0]).toBeCloseTo(expected[0], 6);
  expect(actual[1]).toBeCloseTo(expected[1], 6);
  expect(actual[2]).toBeCloseTo(expected[2], 6);
}

describe('3D layout', () => {
  it('rotates local seat coordinates into world space', () => {
    expect(SEAT_YAW[0]).toBe(0);
    expectVec(seatToWorld(0, 0, 0, 7.35), [0, 0, 7.35]);
    expectVec(seatToWorld(1, 0, 0, 7.35), [7.35, 0, 0]);
    expectVec(seatToWorld(2, 0, 0, 7.35), [0, 0, -7.35]);
    expectVec(seatToWorld(3, 0, 0, 7.35), [-7.35, 0, 0]);
  });

  it('builds tile orientations: face-up flat, face-down flat, and standing toward seat', () => {
    const faceNormal = new THREE.Vector3(0, 0, 1);

    const flatUp = faceNormal.clone().applyQuaternion(flatQuat(0, 0, false));
    expect(flatUp.x).toBeCloseTo(0, 5);
    expect(flatUp.y).toBeCloseTo(1, 5);
    expect(flatUp.z).toBeCloseTo(0, 5);

    const flatDown = faceNormal.clone().applyQuaternion(flatQuat(0, 0, true));
    expect(flatDown.y).toBeCloseTo(-1, 5);

    const seat1Standing = faceNormal.clone().applyQuaternion(standingQuat(1));
    expect(seat1Standing.x).toBeCloseTo(1, 5);
    expect(seat1Standing.y).toBeCloseTo(0, 5);

    const seat0FlatSideways = faceNormal.clone().applyQuaternion(flatQuat(0, Math.PI / 2, false));
    expect(seat0FlatSideways.y).toBeCloseTo(1, 5);
  });

  it('has 136 wall slots with 122 live + 14 dead and balanced visibility', () => {
    const slots = getWallSlots();
    expect(slots).toHaveLength(136);
    expect(slots.filter((slot) => slot.isDead)).toHaveLength(LAYOUT.wallDeadTiles);
    expect(slots.filter((slot) => !slot.isDead)).toHaveLength(LAYOUT.wallLiveTiles);
    expect(visibleWallKeys(122).size).toBe(136);
    expect(visibleWallKeys(70).size).toBe(84);
    expect(visibleWallKeys(0).size).toBe(14);
  });

  it('places hand, drawn tile, river, and melds in the expected local areas', () => {
    const left = handTilePosition(0, 0, 13, false);
    const right = handTilePosition(0, 12, 13, false);
    const drawn = handTilePosition(0, 13, 13, true);
    expect(left[0]).toBeLessThan(right[0]);
    expect(drawn[0]).toBeGreaterThan(right[0]);

    const river = riverPosition(0, 0);
    expect(river[2]).toBeLessThan(left[2]);
    expect(river[2]).toBeGreaterThan(1.5);

    const melds = meldSlots(0, [parseMeld('m123-'), parseMeld('p555+')]);
    expect(melds).toHaveLength(6);
    expect(melds[0].key).toBe('meld:0:0:0');
    expect(melds[2].key).toBe('meld:0:0:2');
    expect(melds[3].key).toBe('meld:0:1:0');
  });

  it('builds tile slots from a TableView and hides opponent hands', () => {
    const players: PlayerView[] = [0, 1, 2, 3].map((id) => ({
      id,
      name: id === 0 ? '你' : `AI ${id}`,
      seatWind: ['东', '南', '西', '北'][id],
      isDealer: id === 0,
      isTurn: id === 0,
      score: 25000,
      riichi: false,
      hand: id === 0 ? ['m1', 'm2'] : null,
      drawn: id === 0 ? 'm3' : null,
      handBacks: id === 0 ? 0 : 13,
      melds: [],
      discards: id === 0 ? [{ code: 'm4', riichi: false, index: 0 }] : [],
    }));
    const view: TableView = {
      phase: 'playing',
      roundSerial: 1,
      roundLabel: '东1局',
      roundWind: '东',
      handNumber: 1,
      honba: 0,
      riichiSticks: 0,
      remainingTiles: 70,
      doraIndicators: ['m1'],
      doraTiles: ['m2'],
      players,
      turnPlayerId: 0,
      message: '',
    };
    const slots = buildTileSlots(view);
    const keys = slots.map((slot) => slot.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(slots.filter((slot) => slot.kind === 'wall')).toHaveLength(84);
    expect(slots.filter((slot) => slot.kind === 'hand')).toHaveLength(2);
    expect(slots.filter((slot) => slot.kind === 'drawn')).toHaveLength(1);
    expect(slots.filter((slot) => slot.kind === 'back')).toHaveLength(39);
    expect(slots.filter((slot) => slot.kind === 'river')).toHaveLength(1);
    expect(slots.filter((slot) => slot.pickable)).toHaveLength(3);
    expect(slots.filter((slot) => slot.kind === 'back').every((slot) => slot.code === null)).toBe(true);
  });
});
