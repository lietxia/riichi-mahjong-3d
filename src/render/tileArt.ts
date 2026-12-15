import * as THREE from 'three/webgpu';
import { parseTile } from '../core/tiles';
import { ALL_TILE_CODES, tileSvgUrl } from '../core/tileAssets';
import type { TableView } from '../core/types';

const HONOR_GLYPH: Record<number, string> = {
  1: '東',
  2: '南',
  3: '西',
  4: '北',
  5: '白',
  6: '發',
  7: '中',
};

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * 在 2D canvas 上绘制牌面。
 * transparent=true 时只绘制字形/边框（用于叠加在金属牌体上的回退贴图）。
 */
export function paintTileFace(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  w: number,
  h: number,
  transparent = false,
): void {
  const tile = parseTile(code);
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, h * 0.1);
  ctx.clip();

  if (!transparent) {
    const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
    gradient.addColorStop(0, '#f4f6f8');
    gradient.addColorStop(0.35, '#cbd2d9');
    gradient.addColorStop(0.6, '#9ba4ad');
    gradient.addColorStop(1, '#e0e5ea');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = 'rgba(55, 65, 75, 0.5)';
    ctx.lineWidth = Math.max(1, h * 0.012);
    roundedRectPath(ctx, x + w * 0.035, y + h * 0.03, w * 0.93, h * 0.94, h * 0.075);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (tile.isHonor) {
    const glyph = HONOR_GLYPH[tile.num] ?? '?';
    const colors: Record<number, string> = {
      1: '#231815',
      2: '#231815',
      3: '#231815',
      4: '#231815',
      5: '#1e5aa8',
      6: '#1b7f3a',
      7: '#b3261e',
    };
    ctx.fillStyle = colors[tile.num] ?? '#1a222b';
    ctx.font = `800 ${Math.round(h * 0.56)}px "Yu Mincho", "Songti SC", "SimSun", serif`;
    ctx.fillText(glyph, x + w / 2, y + h * 0.52);
  } else {
    const color = tile.isRed ? '#b3261e' : '#231815';
    ctx.fillStyle = color;
    ctx.font = `700 ${Math.round(h * 0.43)}px "Georgia", "Times New Roman", "Yu Mincho", serif`;
    ctx.fillText(String(tile.num), x + w / 2, y + h * 0.4);
    ctx.font = `700 ${Math.round(h * 0.26)}px "Yu Mincho", "Songti SC", "SimSun", serif`;
    ctx.fillText(tile.suitLabel, x + w / 2, y + h * 0.74);

    if (tile.isRed) {
      const badgeW = w * 0.22;
      const badgeH = h * 0.15;
      roundedRectPath(ctx, x + w - badgeW - w * 0.07, y + h * 0.06, badgeW, badgeH, badgeH * 0.3);
      ctx.fillStyle = '#c62828';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.round(h * 0.1)}px "Microsoft YaHei", sans-serif`;
      ctx.fillText('赤', x + w - badgeW / 2 - w * 0.07, y + h * 0.06 + badgeH * 0.55);
    }
  }
  ctx.restore();
}

/** 中央控制台小牌使用的金属牌底。 */
export function paintTileBase(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, h * 0.1);
  ctx.clip();
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, '#f4f6f8');
  gradient.addColorStop(0.3, '#c9d0d7');
  gradient.addColorStop(0.55, '#98a1aa');
  gradient.addColorStop(0.78, '#e1e6eb');
  gradient.addColorStop(1, '#8f98a1');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(55, 65, 75, 0.55)';
  ctx.lineWidth = Math.max(1, h * 0.015);
  roundedRectPath(ctx, x + w * 0.03, y + h * 0.025, w * 0.94, h * 0.95, h * 0.075);
  ctx.stroke();
  ctx.restore();
}

const fallbackTextureCache = new Map<string, THREE.CanvasTexture>();

/** 回退牌面纹理：透明背景，仅字形；SVG 加载失败时使用。 */
export function getTileFaceTexture(code: string): THREE.CanvasTexture {
  const cached = fallbackTextureCache.get(code);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 352;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  paintTileFace(ctx, code, 0, 0, canvas.width, canvas.height, true);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  fallbackTextureCache.set(code, texture);
  return texture;
}

function withSvgSize(svgText: string, width: number, height: number): string {
  return svgText.replace(/<svg\b([^>]*)>/, (_match, attributes: string) => {
    const cleaned = attributes.replace(/\s(width|height)="[^"]*"/g, '');
    return `<svg${cleaned} width="${width}" height="${height}">`;
  });
}

async function rasterizeSvg(svgText: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const sized = withSvgSize(svgText, width, height);
  const blob = new Blob([sized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('SVG image decode failed'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface TileSvgArt {
  canvases: Map<string, HTMLCanvasElement>;
  textures: Map<string, THREE.CanvasTexture>;
}

/**
 * 加载 lietxia/mahjong_graphic 的透明背景 SVG 牌面并栅格化为纹理。
 * 单个牌面失败时回退到程序化绘制，不阻塞整个 3D 场景。
 */
export async function loadTileSvgArt(): Promise<TileSvgArt> {
  const canvases = new Map<string, HTMLCanvasElement>();
  const textures = new Map<string, THREE.CanvasTexture>();
  const width = 256;
  const height = 352;

  await Promise.all(
    ALL_TILE_CODES.map(async (code) => {
      let canvas: HTMLCanvasElement;
      try {
        const response = await fetch(tileSvgUrl(code));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const svgText = await response.text();
        if (!svgText.includes('<svg')) throw new Error('invalid SVG');
        canvas = await rasterizeSvg(svgText, width, height);
      } catch (error) {
        console.warn(`牌面 SVG 加载失败，使用回退绘制: ${code}`, error);
        canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) paintTileFace(ctx, code, 0, 0, width, height, true);
      }
      canvases.set(code, canvas);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      textures.set(code, texture);
    }),
  );

  return { canvases, textures };
}

export function makeFeltTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  const bg = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.72);
  bg.addColorStop(0, '#1f5a48');
  bg.addColorStop(0.55, '#174536');
  bg.addColorStop(1, '#0e2e25');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // 细密织物纹理
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = '#cfe7d8';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 斜向菱格
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.075)';
  ctx.lineWidth = 2;
  for (let i = -size; i <= size; i += 86) {
    ctx.beginPath();
    ctx.moveTo(i, -size);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-size, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  ctx.restore();

  // 金色边框与中央装饰
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(46, 46, size - 92, size - 92);
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(60, 60, size - 120, size - 120);

  // 四角纹样
  const corners: [number, number][] = [
    [78, 78],
    [size - 78, 78],
    [78, size - 78],
    [size - 78, size - 78],
  ];
  ctx.strokeStyle = 'rgba(230, 194, 122, 0.45)';
  ctx.lineWidth = 2;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export interface ConsoleTexture {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  draw: (view: TableView) => void;
}

export function createConsoleTexture(svgCanvases?: Map<string, HTMLCanvasElement>): ConsoleTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const draw = (view: TableView) => {
    const s = canvas.width;
    ctx.clearRect(0, 0, s, s);

    const bg = ctx.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s * 0.75);
    bg.addColorStop(0, '#0f201a');
    bg.addColorStop(0.65, '#08130f');
    bg.addColorStop(1, '#040908');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);

    roundedRectPath(ctx, 14, 14, s - 28, s - 28, 26);
    ctx.strokeStyle = 'rgba(230, 194, 122, 0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
    roundedRectPath(ctx, 26, 26, s - 52, s - 52, 20);
    ctx.strokeStyle = 'rgba(120, 220, 190, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(230, 194, 122, 0.75)';
    ctx.font = '600 18px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('自 动 麻 将 桌', s / 2, 58);

    ctx.fillStyle = '#ffd985';
    ctx.font = '800 74px "Yu Mincho", "Songti SC", "SimSun", serif';
    ctx.fillText(view.roundLabel, s / 2, 132);

    ctx.fillStyle = '#d8e8df';
    ctx.font = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(`本场 ${view.honba}   ·   供托 ${view.riichiSticks}`, s / 2, 198);

    ctx.strokeStyle = 'rgba(230, 194, 122, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, 230);
    ctx.lineTo(s - 64, 230);
    ctx.stroke();

    ctx.fillStyle = 'rgba(190, 214, 202, 0.8)';
    ctx.font = '600 20px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('余 牌', s / 2 - 48, 272);
    ctx.fillStyle = '#f6f1e3';
    ctx.font = '800 54px "Georgia", "Times New Roman", serif';
    ctx.fillText(String(view.remainingTiles), s / 2 + 38, 270);

    ctx.fillStyle = 'rgba(190, 214, 202, 0.75)';
    ctx.font = '600 18px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('宝 牌 表 示 牌', s / 2, 330);

    const indicators = view.doraIndicators.slice(0, 5);
    const tw = 58;
    const th = 80;
    const gap = 14;
    const totalW = indicators.length * tw + Math.max(0, indicators.length - 1) * gap;
    const startX = (s - totalW) / 2;
    if (indicators.length === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.font = '600 26px "Microsoft YaHei", sans-serif';
      ctx.fillText('—', s / 2, 392);
    } else {
      indicators.forEach((code, i) => {
        const x = startX + i * (tw + gap);
        paintTileBase(ctx, x, 350, tw, th);
        const art = svgCanvases?.get(code);
        if (art) ctx.drawImage(art, x, 350, tw, th);
        else paintTileFace(ctx, code, x, 350, tw, th, true);
      });
    }

    // 四角状态灯
    const lights: [number, number, string][] = [
      [54, s - 54, '#ffd985'],
      [s - 54, s - 54, '#72e0c2'],
      [54, 54, '#72e0c2'],
      [s - 54, 54, '#ffd985'],
    ];
    for (const [cx, cy, color] of lights) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 18);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    texture.needsUpdate = true;
  };

  return { canvas, texture, draw };
}

export function makeDiceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.fillStyle = '#f6f1e3';
  ctx.fillRect(0, 0, 128, 128);
  roundedRectPath(ctx, 5, 5, 118, 118, 18);
  ctx.strokeStyle = 'rgba(150, 120, 80, 0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#1b2422';
  const pips: [number, number][] = [
    [36, 36],
    [92, 36],
    [64, 64],
    [36, 92],
    [92, 92],
  ];
  for (const [x, y] of pips) {
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
