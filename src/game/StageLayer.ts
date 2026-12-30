import type { BossArena } from '../types/index.ts';
import { MAP_H, MAP_W, TILE, TILE_VOID, TILE_WALL } from './constants.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

/**
 * ステージの床・壁・外周を、階ごとに1枚の絵へ焼き付ける共通部分。
 * 見た目だけの処理で、当たり判定は変えない。
 */

/** 座標はマス単位。kind は floorStyle（0〜2） */
export interface Area { x: number; y: number; w: number; h: number; zone: number; kind: number }

export interface StagePainter {
  yard(x: number, y: number, w: number, h: number): void;
  corridor(x: number, y: number, tx: number, ty: number): void;
  floor(a: Area, x: number, y: number, w: number, h: number): void;
  /** ボス階の入口側 */
  lobby(x: number, y: number, w: number, h: number, major: boolean): void;
  arena(b: BossArena, major: boolean): void;
  /** ボス階の [アリーナ, 入口] の種類 */
  bossKinds(major: boolean): [number, number];
  block(a: Area, x: number, y: number, w: number, h: number): void;
  wall(x: number, y: number, face: boolean): void;
  rim: string;
  edge: string;
  /** 奥の壁のひと続き（n マス） */
  decor(a: Area, x: number, y: number, n: number): void;
}

const MARGIN = 16;
const TAU = Math.PI * 2;
export let g: CanvasRenderingContext2D;
let seed = 1;

export const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
export const open = (x: number, y: number) => {
  const t = state.map[y]?.[x];
  return t !== undefined && t !== TILE_VOID && t !== TILE_WALL;
};
export const R = (x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
export const disc = (x: number, y: number, r: number, c: string, ry = r, rot = 0) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, r, ry, rot, 0, TAU);
  g.fill();
};
export const ring = (x: number, y: number, r: number, c: string, lw = 2) => {
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
};
export const line = (c: string, lw: number, ...p: number[]) => {
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
export const poly = (c: string, ...p: number[]) => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath();
  g.fill();
};
export const frame = (x: number, y: number, w: number, h: number, c: string, lw = 2) => {
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.strokeRect(x, y, w, h);
};
export const text = (s: string, x: number, y: number, size: number, c: string) => {
  g.fillStyle = c;
  g.font = `bold ${size}px DotGothic16, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
};
export const glow = (x: number, y: number, r: number, c: string, a: number) => {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, c);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = a;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
};
export function tiles(x: number, y: number, w: number, h: number, size: number, a: string, b: string, seam = 'rgba(0,0,0,0.2)') {
  for (let j = 0; j * size < h; j++) {
    for (let i = 0; i * size < w; i++) {
      R(x + i * size, y + j * size, size, size, (i + j) % 2 ? a : b);
      R(x + i * size, y + j * size, size, 1, seam);
      R(x + i * size, y + j * size, 1, size, seam);
    }
  }
}
export function speckle(x: number, y: number, w: number, h: number, per = 300) {
  for (let i = 0; i < (w * h) / per; i++) R(x + rnd() * w, y + rnd() * h, 3, 2, i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.2)');
}
export function crack(x: number, y: number, c = 'rgba(0,0,0,0.4)') {
  const p = [x, y];
  for (let i = 0; i < 4; i++) {
    x += 4 + rnd() * 7;
    y += (rnd() - 0.3) * 12;
    p.push(x, y);
  }
  line(c, 1, ...p);
}
/** 範囲の中に、面積に応じた数だけ散らす */
export function scatter(x: number, y: number, w: number, h: number, per: number, fn: (px: number, py: number, i: number) => void) {
  const n = Math.floor((w * h) / per);
  for (let i = 0; i < n; i++) fn(x + 16 + rnd() * Math.max(0, w - 32), y + 16 + rnd() * Math.max(0, h - 32), i);
}

function clipped(path: () => void, fn: () => void) {
  g.save();
  g.beginPath();
  path();
  g.clip();
  fn();
  g.restore();
}

function build(P: StagePainter) {
  P.yard(-MARGIN * TILE, -MARGIN * TILE, (MAP_W + MARGIN * 2) * TILE, (MAP_H + MARGIN * 2) * TILE);
  const b = state.bossArena;
  const areas: Area[] = [];
  if (b) {
    const major = state.floor % 10 === 0;
    const [ka, kl] = P.bossKinds(major);
    const by = b.y + b.h;
    clipped(() => {
      for (let y = by / TILE; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (open(x, y)) g.rect(x * TILE, y * TILE, TILE, TILE);
    }, () => P.lobby(b.x, by, b.w, MAP_H * TILE - by, major));
    clipped(() => g.rect(b.x, b.y, b.w, b.h), () => P.arena(b, major));
    areas.push({ x: b.x / TILE, y: b.y / TILE, w: b.w / TILE, h: b.h / TILE, zone: 2, kind: ka });
    areas.push({ x: 0, y: by / TILE + 1, w: MAP_W, h: MAP_H - by / TILE - 1, zone: 0, kind: kl });
  } else {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) if (open(x, y) && state.zoneMap[y][x] >= state.rooms.length) P.corridor(x * TILE, y * TILE, x, y);
    }
    for (const r of state.rooms) {
      const a: Area = { x: r.x, y: r.y, w: r.w, h: r.h, zone: r.id, kind: r.floorStyle % 3 };
      areas.push(a);
      clipped(() => g.rect(a.x * TILE, a.y * TILE, a.w * TILE, a.h * TILE), () => P.floor(a, a.x * TILE, a.y * TILE, a.w * TILE, a.h * TILE));
    }
  }

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (open(x, y) && !open(x, y - 1) && state.zoneMap[y - 1]?.[x] !== state.zoneMap[y][x]) R(x * TILE, y * TILE, TILE, 6, 'rgba(0,0,0,0.3)');
    }
  }

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (state.map[y][x] !== TILE_WALL || state.zoneMap[y][x] !== -1) continue;
      const px = x * TILE, py = y * TILE;
      P.wall(px, py, open(x, y + 1));
      if (open(x, y - 1)) { R(px, py, TILE, 6, P.edge); R(px, py + 4, TILE, 2, P.rim); }
      if (open(x - 1, y)) { R(px, py, 6, TILE, P.edge); R(px + 4, py, 2, TILE, P.rim); }
      if (open(x + 1, y)) { R(px + TILE - 6, py, 6, TILE, P.edge); R(px + TILE - 6, py, 2, TILE, P.rim); }
    }
  }

  for (const a of b ? areas.slice(0, 1) : areas) {
    const seen = new Set<number>();
    const isBlock = (x: number, y: number) => state.map[y]?.[x] === TILE_WALL && state.zoneMap[y][x] === a.zone && !seen.has(y * MAP_W + x);
    for (let y = a.y; y < a.y + a.h; y++) {
      for (let x = a.x; x < a.x + a.w; x++) {
        if (!isBlock(x, y)) continue;
        let w = 1, h = 1;
        while (isBlock(x + w, y)) w++;
        while (isBlock(x, y + h)) h++;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) seen.add((y + j) * MAP_W + x + i);
        R(x * TILE + 3, y * TILE + 5, w * TILE, h * TILE, 'rgba(0,0,0,0.4)');
        P.block(a, x * TILE, y * TILE, w * TILE, h * TILE);
      }
    }
  }

  for (const a of areas) {
    const ok = (tx: number, ty: number) =>
      state.map[ty]?.[tx] === TILE_WALL && state.zoneMap[ty][tx] === -1 && open(tx, ty + 1) && state.zoneMap[ty + 1][tx] === a.zone &&
      !open(tx, ty - 1) && !open(tx - 1, ty) && !open(tx + 1, ty);
    for (let ty = a.y - 1; ty < a.y + a.h; ty++) {
      for (let tx = a.x; tx < a.x + a.w; tx++) {
        if (!ok(tx, ty)) continue;
        let n = 0;
        while (tx + n < a.x + a.w && ok(tx + n, ty)) n++;
        P.decor(a, tx * TILE, ty * TILE, n);
        tx += n;
      }
    }
  }
}

/** 焼き付けた絵を写す関数を作る。未探索のマスはこの上から霧で覆う */
export function stageLayer(P: StagePainter) {
  let layer: HTMLCanvasElement | null = null;
  let builtFor: number[][] | null = null;
  return () => {
    if (builtFor !== state.map || !layer) {
      builtFor = state.map;
      seed = Math.floor(Math.random() * 1e9) + state.floor;
      if (!layer) {
        layer = document.createElement('canvas');
        layer.width = (MAP_W + MARGIN * 2) * TILE;
        layer.height = (MAP_H + MARGIN * 2) * TILE;
      }
      g = layer.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, MARGIN * TILE, MARGIN * TILE);
      build(P);
    }
    ctx.drawImage(layer, -MARGIN * TILE, -MARGIN * TILE);
  };
}

/** 床を照らす光 */
export function stageLight(x: number, y: number, r: number, rgb: string, a: number) {
  const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
  grad.addColorStop(0, `rgba(${rgb}, ${a})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
