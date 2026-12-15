// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerView, TableView } from '../core/types';
import { parseMeld } from '../core/tiles';

const mockState = vi.hoisted(() => ({
  instances: [] as any[],
  failFirst: false,
}));

vi.mock('three/webgpu', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  class FakeWebGPURenderer {
    domElement = document.createElement('canvas');
    backend = { isWebGPUBackend: true };
    shadowMap = { enabled: false, type: 0 };
    toneMapping = 0;
    toneMappingExposure = 1;
    loop: ((time: number) => void) | null = null;
    init = vi.fn(async () => {
      if (!this.forceWebGL && mockState.failFirst) throw new Error('WebGPU unavailable in test');
      this.backend = { isWebGPUBackend: !this.forceWebGL };
      return this;
    });
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setAnimationLoop = vi.fn((callback: ((time: number) => void) | null) => {
      this.loop = callback;
      return Promise.resolve();
    });
    render = vi.fn();
    dispose = vi.fn();
    forceWebGL: boolean;
    constructor(parameters?: { forceWebGL?: boolean }) {
      this.forceWebGL = !!parameters?.forceWebGL;
      mockState.instances.push(this);
    }
  }
  return { ...actual, WebGPURenderer: FakeWebGPURenderer };
});

vi.mock('./tileArt', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    loadTileSvgArt: vi.fn(async () => ({ canvases: new Map(), textures: new Map() })),
  };
});

import { TableScene } from './TableScene';

function fakeContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: vi.fn() };
  const base: Record<string, unknown> = {};
  const ctx = new Proxy(base, {
    get(target, property, receiver) {
      if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return () => gradient;
      }
      if (typeof property !== 'string') return undefined;
      const fn = vi.fn();
      target[property] = fn;
      return fn;
    },
    set(target, property, value, receiver) {
      return Reflect.set(target, property, value, receiver);
    },
  });
  return ctx as unknown as CanvasRenderingContext2D;
}

function makeView(roundSerial: number, remainingTiles: number): TableView {
  const players: PlayerView[] = [0, 1, 2, 3].map((id) => ({
    id,
    name: id === 0 ? '你' : `AI ${id}`,
    seatWind: ['东', '南', '西', '北'][id],
    isDealer: id === 0,
    isTurn: id === 0,
    score: 25000,
    riichi: id === 0,
    hand: id === 0 ? ['m1', 'm2', 'p3', 's4', 'z5'] : null,
    drawn: id === 0 ? 'm6' : null,
    handBacks: id === 0 ? 0 : 13,
    melds: id === 1 ? [parseMeld('m123-')] : [],
    discards: id === 0 ? [{ code: 'm9', riichi: true, index: 0 }] : id === 1 ? [{ code: 'p1', riichi: false, index: 0 }] : [],
  }));
  return {
    phase: 'playing',
    roundSerial,
    roundLabel: '东1局',
    roundWind: '东',
    handNumber: 1,
    honba: 0,
    riichiSticks: 1,
    remainingTiles,
    doraIndicators: ['m1'],
    doraTiles: ['m2'],
    players,
    turnPlayerId: 0,
    message: '测试',
  };
}

describe('TableScene (mock renderer)', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    mockState.instances = [];
    mockState.failFirst = false;
    (HTMLCanvasElement.prototype as any).getContext = vi.fn(() => fakeContext());
    (globalThis as any).ResizeObserver = class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    };
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
  });

  it('initializes the WebGPU scene, syncs tile slots, renders, and disposes', async () => {
    const onTileClick = vi.fn();
    const onBackend = vi.fn();
    const onReady = vi.fn();
    const scene = new TableScene(container, { onTileClick, onBackend, onReady });
    await scene.init();

    expect(onBackend).toHaveBeenCalledWith('WebGPU');
    expect(onReady).toHaveBeenCalledTimes(1);
    const renderer = mockState.instances[0];
    expect(renderer.loop).toBeTypeOf('function');

    scene.setState(makeView(1, 70), null, false);
    const internals = scene as any;
    expect(internals.activeRecords.size).toBeGreaterThan(60);
    expect(internals.pickables.length).toBeGreaterThan(0);
    renderer.loop!(performance.now());
    expect(renderer.render).toHaveBeenCalled();

    // 同一局更新：保留对象、更新牌河
    const next = makeView(1, 68);
    next.players[0].discards = [{ code: 'm9', riichi: true, index: 0 }, { code: 'p2', riichi: false, index: 1 }];
    scene.setState(next, null, false);
    renderer.loop!(performance.now());
    expect(internals.activeRecords.size).toBeGreaterThan(60);

    // 新一局：清空并重建牌山/手牌
    scene.setState(makeView(2, 70), null, false);
    renderer.loop!(performance.now());
    expect(internals.activeRecords.size).toBeGreaterThan(60);

    scene.dispose();
    expect(renderer.dispose).toHaveBeenCalled();
    expect(renderer.loop).toBeNull();
  });

  it('falls back to WebGL2 when WebGPU initialization fails', async () => {
    mockState.failFirst = true;
    const onBackend = vi.fn();
    const scene = new TableScene(container, { onTileClick: vi.fn(), onBackend, onReady: vi.fn() });
    await scene.init();
    expect(mockState.instances.length).toBe(2);
    expect(mockState.instances[0].forceWebGL).toBe(false);
    expect(mockState.instances[1].forceWebGL).toBe(true);
    expect(onBackend).toHaveBeenCalledWith('WebGL2');
    scene.dispose();
  });
});
