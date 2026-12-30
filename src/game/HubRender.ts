import { HUB_AREAS, HUB_BLOCKS, HUB_FOODS, HUB_LIFT, HUB_ORIGIN, HUB_RESIDENTS, HUB_SECRET, HUB_SHOPS, HUB_WALKERS, type HubBlockKind, type HubFloor, type HubShop } from '../data/hub.ts';
import { getPetDef } from '../data/pets.ts';
import { itemArt } from '../data/toolArt.ts';
import { useGameStore } from '../store/useGameStore.ts';
import { MAP_H, MAP_W, TILE, TILE_WALL, dist } from './constants.ts';
import { nearestFacility } from './HubActions.ts';
import { drawPetBody } from './PetRender.ts';
import { state } from './state.ts';
import { canvas, ctx, zoom } from './view.ts';

/** 0Fの拠点「地下街」。動かない部分は1枚に焼き付け、人や水だけ毎フレーム描く */

const MARGIN = 8;
const FONT = 'DotGothic16, monospace';
const FACE = 84; // 店構えの高さ
const TAU = Math.PI * 2;

let layer: HTMLCanvasElement | null = null;
let g: CanvasRenderingContext2D;
let seed = 7;
let fontReady = false;
/** 焼き付けた絵で、テストルームの明かりと案内が出ているか */
let garageLit = false;

const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
const X = (tx: number) => (HUB_ORIGIN.x + tx) * TILE;
const Y = (ty: number) => (HUB_ORIGIN.y + ty) * TILE;

const R = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (x: number, y: number, rx: number, ry: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
const ring = (x: number, y: number, r: number, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
const ln = (x1: number, y1: number, x2: number, y2: number, c: string, w = 1) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
const poly = (c: string, ...p: number[]) => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath();
  g.fill();
};
const text = (s: string, x: number, y: number, size: number, c: string, max?: number) => {
  g.fillStyle = c;
  g.font = `bold ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (max) g.fillText(s, x, y, max);
  else g.fillText(s, x, y);
};
const glow = (x: number, y: number, r: number, c: string) => {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};
const rgba = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

function icon(id: string, x: number, y: number, size: number) {
  const art = itemArt(id);
  if (!art) return;
  g.save();
  g.translate(x, y);
  g.rotate((art.tilt * Math.PI) / 180);
  g.scale(size / 32, size / 32);
  g.translate(-16, -16);
  g.lineJoin = 'round';
  g.strokeStyle = '#0f172a';
  g.lineWidth = 2.4;
  const parts = art.parts.map(([d, c]) => [new Path2D(d), c] as const);
  for (const [p] of parts) g.stroke(p);
  for (const [p, c] of parts) { g.fillStyle = c; g.fill(p); }
  g.restore();
}

// ── 床 ──

function isArea(tx: number, ty: number) {
  const x = tx - HUB_ORIGIN.x, y = ty - HUB_ORIGIN.y;
  return HUB_AREAS.some(([ax, ay, w, h]) => x >= ax && y >= ay && x < ax + w && y < ay + h);
}

function tiles(x: number, y: number, w: number, h: number, s: number, a: string, b: string, seam = 'rgba(0,0,0,0.18)') {
  for (let j = 0; j * s < h; j++) {
    for (let i = 0; i * s < w; i++) {
      R(x + i * s, y + j * s, s, s, (i + j) % 2 ? a : b);
      R(x + i * s, y + j * s, s, 1, seam);
      R(x + i * s, y + j * s, 1, s, seam);
      if (rnd() < 0.25) R(x + i * s + 2 + rnd() * (s - 6), y + j * s + 2 + rnd() * (s - 6), 2, 1, 'rgba(255,255,255,0.06)');
    }
  }
}

function arrow(x: number, y: number, ang: number, c: string, s = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(s, s);
  poly(c, 10, 0, 0, -8, 0, -3, -10, -3, -10, 3, 0, 3, 0, 8);
  g.restore();
}

function paintFloor(kind: HubFloor, x: number, y: number, w: number, h: number) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  if (kind === 'street') {
    tiles(x, y, w, h, 32, '#5a5047', '#544a42');
    // 通りの縁取りと中央の帯
    R(x, y + 26, w, 6, '#7a5a3c');
    R(x, y + h - 30, w, 6, '#7a5a3c');
    R(x, y + 96, w, 32, 'rgba(150, 90, 50, 0.22)');
    for (let i = 0; i < w; i += 32) poly('rgba(230, 190, 120, 0.16)', x + i + 16, y + 102, x + i + 26, y + 112, x + i + 16, y + 122, x + i + 6, y + 112);
    // 誘導ブロック
    for (let i = 0; i < w; i += 16) {
      if (Math.abs(x + i + 8 - X(20.5)) < 52) continue;
      R(x + i, y + 150, 15, 10, 'rgba(202, 160, 40, 0.55)');
      for (let j = 0; j < 3; j++) R(x + i + 2, y + 152 + j * 3, 11, 1, 'rgba(250, 214, 90, 0.5)');
    }
    // 床の光沢
    for (let i = 60; i < w; i += 160) poly('rgba(255,240,220,0.035)', x + i, y, x + i + 50, y, x + i - 20, y + h, x + i - 70, y + h);
  } else if (kind === 'plaza') {
    tiles(x, y, w, h, 16, '#5d554c', '#564e46');
    const cx = X(20.5), cy = Y(10);
    disc(cx, cy, 150, 'rgba(120, 80, 50, 0.25)');
    ring(cx, cy, 150, 'rgba(200, 150, 90, 0.35)', 4);
    ring(cx, cy, 112, 'rgba(200, 150, 90, 0.25)', 2);
    disc(cx, cy, 84, 'rgba(60, 110, 120, 0.25)');
    ring(cx, cy, 84, 'rgba(120, 190, 200, 0.3)', 3);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ln(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86, cx + Math.cos(a) * 148, cy + Math.sin(a) * 148, 'rgba(200,150,90,0.18)', 2);
    }
  } else if (kind === 'alley') {
    R(x, y, w, h, '#2f2723');
    for (let j = 0; j * 10 < h; j++) {
      for (let i = -1; i * 20 < w; i++) R(x + i * 20 + (j % 2) * 10 + 1, y + j * 10 + 1, 18, 8, pick(['#4a3a32', '#45362f', '#4f3e35', '#40332d']));
    }
  } else {
    tiles(x, y, w, h, 16, '#4a5a44', '#46563f');
    if (w > 200) {
      oval(x + w / 2 + 16, y + h / 2 + 10, 150, 70, '#3f6b3a');
      oval(x + w / 2 + 16, y + h / 2 + 10, 140, 62, '#4a7a40');
      for (let i = 0; i < 160; i++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd());
        R(x + w / 2 + 16 + Math.cos(a) * 135 * d, y + h / 2 + 10 + Math.sin(a) * 58 * d, 2, 4, pick(['#5d8f4c', '#3d6a36', '#6a9a52']));
      }
      for (const [px, py] of [[60, 60], [80, 74], [100, 64], [300, 140], [320, 128]]) {
        oval(x + px, y + py, 4, 3, 'rgba(255,255,255,0.18)');
        for (const o of [-4, 0, 4]) disc(x + px + o, y + py - 5 + Math.abs(o) / 3, 1.6, 'rgba(255,255,255,0.18)');
      }
    }
  }
  g.restore();
}

function paintGuides() {
  const c = 'rgba(250, 220, 140, 0.55)';
  for (let i = 0; i < 2; i++) arrow(X(20.5), Y(1.45 + i * 0.6), -Math.PI / 2, `rgba(250, 204, 21, ${0.6 - i * 0.15})`, 0.8);
  // 広場の入口に街の名前
  disc(X(20.5), Y(5.6), 44, 'rgba(40, 30, 24, 0.35)');
  ring(X(20.5), Y(5.6), 44, 'rgba(230, 190, 120, 0.45)', 3);
  ring(X(20.5), Y(5.6), 38, 'rgba(230, 190, 120, 0.25)', 1.5);
  text('スクラップ', X(20.5), Y(5.6) - 9, 12, 'rgba(253, 230, 138, 0.7)');
  text('地下街', X(20.5), Y(5.6) + 9, 16, 'rgba(253, 230, 138, 0.8)');
  if (garageLit) text('← テストルーム', X(10), Y(3.5), 12, c);
  text('ペットカプセル →', X(26.5), Y(3.5), 12, c);
  text('横丁', X(11.5), Y(7.6), 13, c);
  arrow(X(11.5), Y(8.4), Math.PI / 2, c);
  text('ペット広場', X(29.5), Y(7.6), 13, c);
  arrow(X(29.5), Y(8.4), Math.PI / 2, c);
}

// ── 外周と壁 ──

function paintOutside() {
  const x0 = -MARGIN * TILE, y0 = -MARGIN * TILE;
  const W = (MAP_W + MARGIN * 2) * TILE, H = (MAP_H + MARGIN * 2) * TILE;
  R(x0, y0, W, H, '#121114');
  // 天井裏のダクトと配管
  for (let y = y0 + 40; y < y0 + H; y += 150) {
    R(x0, y, W, 14, '#1b1a1f');
    R(x0, y + 2, W, 2, '#24232a');
    for (let x = x0; x < x0 + W; x += 64) R(x, y, 3, 14, '#151418');
    R(x0, y + 30, W, 5, '#221a17');
    R(x0, y + 40, W, 4, '#171d22');
  }
  for (let x = x0 + 90; x < x0 + W; x += 230) {
    R(x, y0, 10, H, '#18171b');
    R(x + 2, y0, 2, H, '#211f25');
  }
  // 通りの両端は奥へ続く通路に見せる
  for (const dir of [-1, 1]) {
    const edge = dir < 0 ? X(0) : X(41);
    const len = 260;
    const sx = dir < 0 ? edge - len : edge;
    g.save();
    g.beginPath(); g.rect(sx, Y(0), len, 7 * TILE); g.clip();
    tiles(sx, Y(0), len, 7 * TILE, 32, '#3a342f', '#36302b');
    const gr = g.createLinearGradient(edge, 0, edge + dir * len, 0);
    gr.addColorStop(0, 'rgba(18,17,20,0.2)');
    gr.addColorStop(1, 'rgba(18,17,20,1)');
    g.fillStyle = gr;
    g.fillRect(sx, Y(0), len, 7 * TILE);
    g.restore();
  }
}

function wallFace(x: number, bottom: number, w: number, h: number) {
  R(x, bottom - h, w, h, '#6b6258');
  for (let j = 0; j * 12 < h; j++) {
    for (let i = 0; i * 16 < w; i++) R(x + i * 16 + 1, bottom - h + j * 12 + 1, 14, 10, (i + j) % 3 ? '#756b60' : '#70665b');
  }
  R(x, bottom - 10, w, 10, '#3f3832');
  R(x, bottom - h, w, 6, '#2a2623');
}

function paintWalls() {
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (isArea(tx, ty) || state.map[ty][tx] !== TILE_WALL) continue;
      const x = tx * TILE, y = ty * TILE;
      R(x, y, TILE, TILE, '#2b2724');
      R(x + 3, y + 3, TILE - 6, TILE - 6, '#332e2a');
    }
  }
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (isArea(tx, ty) || state.map[ty][tx] !== TILE_WALL) continue;
      const x = tx * TILE, y = ty * TILE;
      const rim = '#a08c74', dark = '#1a1715';
      if (isArea(tx, ty - 1)) { R(x, y, TILE, 8, dark); R(x, y + 5, TILE, 3, rim); }
      if (isArea(tx - 1, ty)) { R(x, y, 8, TILE, dark); R(x + 5, y, 3, TILE, rim); }
      if (isArea(tx + 1, ty)) { R(x + TILE - 8, y, 8, TILE, dark); R(x + TILE - 8, y, 3, TILE, rim); }
      if (isArea(tx, ty + 1)) R(x, y + TILE, TILE, 6, 'rgba(0,0,0,0.3)');
    }
  }
  // 大通りの壁面
  wallFace(X(-1), Y(0), 43 * TILE, FACE + 12);
  R(X(-1), Y(0) - FACE - 20, 43 * TILE, 10, '#2a2623');
  R(X(-1), Y(0) - FACE - 12, 43 * TILE, 3, '#a08c74');
  // 柱の広告
  for (const px of [0.5, 7.5, 11.5, 17.5, 23.5, 29.5, 35.5, 40.5]) {
    const x = X(px), y = Y(0) - 62;
    R(x - 10, y, 20, 30, '#1f1b18');
    R(x - 8, y + 2, 16, 26, pick(['#b45309', '#0e7490', '#9f1239', '#4d7c0f']));
    disc(x, y + 10, 5, 'rgba(255,240,210,0.7)');
    R(x - 5, y + 19, 10, 2, 'rgba(255,255,255,0.6)');
    R(x - 5, y + 23, 7, 2, 'rgba(255,255,255,0.4)');
  }
  wallFace(X(0.5), Y(10), 9.5 * TILE, FACE - 4);
  wallFace(X(31), Y(10), 9.5 * TILE, FACE - 4);
}

/** 通りの端の改札風ゲート */
function paintGates() {
  for (const [tx, dir] of [[0, -1], [41, 1]] as const) {
    const x = X(tx) + dir * 22;
    for (let i = 0; i < 5; i++) {
      const y = Y(0.6 + i * 1.35);
      R(x - 16, y, 32, 12, '#111');
      R(x - 15, y + 1, 30, 9, '#8b8f94');
      R(x - 6, y + 3, 12, 4, '#38bdf8');
      R(x - 2, y + 12, 4, 30, 'rgba(220, 60, 60, 0.7)');
    }
  }
}

// ── 店構え ──

function awning(x: number, y: number, w: number, c: string) {
  const n = Math.round(w / 12);
  const s = w / n;
  for (let i = 0; i < n; i++) {
    const col = i % 2 ? '#f1e7d3' : c;
    R(x + i * s, y, s + 0.5, 10, col);
    g.fillStyle = col;
    g.beginPath(); g.arc(x + i * s + s / 2, y + 10, s / 2, 0, Math.PI); g.fill();
  }
  R(x, y, w, 2, 'rgba(0,0,0,0.3)');
}

function noren(x: number, y: number, w: number, c: string, label: string) {
  const n = label.length;
  const s = w / n;
  R(x - 2, y - 2, w + 4, 3, '#3b2a1e');
  for (let i = 0; i < n; i++) {
    R(x + i * s + 1, y, s - 2, 20, c);
    text(label[i], x + i * s + s / 2, y + 10, 11, '#fff7ed');
  }
}

function keeper(x: number, y: number, coat: string, hat: string) {
  R(x - 7, y - 2, 14, 12, coat);
  R(x - 5, y - 11, 10, 9, '#f1c9a0');
  R(x - 6, y - 14, 12, 5, hat);
  R(x - 3, y - 7, 2, 2, '#1c1917');
  R(x + 1, y - 7, 2, 2, '#1c1917');
}

function counter(x: number, y: number, w: number, c = '#7c4a26') {
  R(x, y, w, 16, c);
  R(x - 2, y - 3, w + 4, 5, '#c08a55');
  for (let i = 8; i < w; i += 16) R(x + i, y + 3, 1, 13, 'rgba(0,0,0,0.25)');
}

function gacha(x: number, y: number, c: string) {
  R(x - 11, y - 44, 22, 44, '#18181b');
  R(x - 10, y - 43, 20, 20, '#e0f2fe');
  for (let i = 0; i < 9; i++) disc(x - 6 + (i % 3) * 6 + (i % 2), y - 27 - Math.floor(i / 3) * 5, 3.2, pick(['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#c084fc']));
  R(x - 10, y - 23, 20, 22, c);
  disc(x, y - 15, 5, '#f8fafc');
  R(x - 4, y - 16, 8, 2, '#475569');
  R(x - 4, y - 8, 8, 5, '#18181b');
}

function paintShop(s: HubShop) {
  const x = X(s.x), w = s.w * TILE, b = Y(s.y);
  const h = s.y === 0 ? FACE : FACE - 12;
  const top = b - h;
  const cx = x + w / 2;
  const inner = top + 24;
  const ih = b - inner;

  const dark = s.kind === 'garage' && !garageLit;
  // 店の明かりが床にこぼれる
  if (s.kind !== 'shutter' && !dark) {
    const gr = g.createLinearGradient(0, b, 0, b + 70);
    gr.addColorStop(0, rgba(s.color, 0.22));
    gr.addColorStop(1, rgba(s.color, 0));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x + 6, b); g.lineTo(x + w - 6, b); g.lineTo(x + w + 14, b + 70); g.lineTo(x - 14, b + 70); g.fill();
  }

  R(x, top, w, h, '#1c1917');
  const ix = x + 6, iw = w - 12;
  const back = (c: string) => R(ix, inner, iw, ih, c);

  switch (s.kind) {
    case 'lift': {
      back('#3f3f46');
      for (let i = 0; i < iw; i += 16) poly('#ca8a04', ix + i, inner, ix + i + 8, inner, ix + i + 2, inner + 6, ix + i - 6, inner + 6);
      R(cx - 34, inner + 8, 68, ih - 8, '#a1a1aa');
      R(cx - 30, inner + 12, 60, ih - 12, '#27272a');
      R(cx - 29, inner + 13, 28, ih - 13, '#71717a');
      R(cx + 1, inner + 13, 28, ih - 13, '#71717a');
      R(cx - 26, inner + 16, 4, ih - 20, '#a1a1aa');
      R(cx + 4, inner + 16, 4, ih - 20, '#a1a1aa');
      for (const o of [-56, 56]) {
        R(cx + o - 10, inner + 14, 20, 30, '#18181b');
        poly('#facc15', cx + o, inner + 18, cx + o + 6, inner + 26, cx + o - 6, inner + 26);
        poly('#52525b', cx + o, inner + 40, cx + o + 6, inner + 32, cx + o - 6, inner + 32);
      }
      break;
    }
    case 'cafe': {
      back('#5b3a24');
      for (let i = 0; i < 2; i++) {
        R(ix + 6, inner + 16 + i * 12, 44, 2, '#2e1c10');
        for (let k = 0; k < 5; k++) R(ix + 8 + k * 8, inner + 10 + i * 12, 5, 6, pick(['#f5f5f4', '#a7f3d0', '#fcd34d']));
      }
      R(ix + iw - 46, inner + 14, 38, 22, '#1f2a24');
      text('MENU', ix + iw - 27, inner + 20, 8, '#d1fae5');
      R(ix + iw - 40, inner + 26, 24, 1, '#a8a29e'); R(ix + iw - 40, inner + 30, 18, 1, '#a8a29e');
      keeper(cx + 4, b - 24, '#f5f5f4', '#065f46');
      counter(ix + 4, b - 16, iw - 8, '#5c3317');
      for (const o of [-40, 36]) { R(cx + o, b - 25, 8, 6, '#fff'); R(cx + o + 8, b - 24, 2, 3, '#fff'); }
      awning(x + 2, inner, w - 4, '#15803d');
      break;
    }
    case 'tools': {
      back('#4a4038');
      R(ix + 4, inner + 14, iw - 8, 26, '#8a6a48');
      for (let i = 0; i < iw - 12; i += 6) for (let j = 0; j < 22; j += 6) R(ix + 7 + i, inner + 17 + j, 1, 1, '#5c4530');
      ['wrench', 'hammer', 'saw', 'drill', 'driver'].forEach((t, i) => icon(t, ix + 18 + i * 28, inner + 27, 20));
      keeper(cx, b - 24, '#c2410c', '#facc15');
      counter(ix + 4, b - 16, iw - 8, '#57534e');
      ['can:soup', 'can:canned', 'can:yakiniku'].forEach((t, i) => icon(t, ix + 16 + i * 14, b - 25, 14));
      ['can:energy', 'can:ramen'].forEach((t, i) => icon(t, ix + iw - 30 + i * 14, b - 25, 14));
      awning(x + 2, inner, w - 4, '#ea580c');
      break;
    }
    case 'pets': {
      back('#4a1d4f');
      ['#db2777', '#7c3aed', '#e11d48', '#2563eb', '#d97706'].forEach((c, i) => gacha(ix + 16 + i * 29, b - 2, c));
      awning(x + 2, inner - 2, w - 4, '#c026d3');
      break;
    }
    case 'garage': {
      back('#1e293b');
      for (let i = 0; i < 4; i++) R(ix, inner + i * 4, iw, 3, '#64748b');
      // 的
      for (const o of [-44, 44]) {
        R(cx + o - 2, b - 20, 4, 20, '#78716c');
        disc(cx + o, b - 26, 13, '#f8fafc'); disc(cx + o, b - 26, 9, '#ef4444'); disc(cx + o, b - 26, 5, '#f8fafc'); disc(cx + o, b - 26, 2, '#ef4444');
      }
      R(cx - 18, inner + 18, 36, ih - 18, '#0e7490');
      R(cx - 15, inner + 21, 30, ih - 21, '#083344');
      arrow(cx, b - 18, -Math.PI / 2, '#67e8f9');
      for (let i = 0; i < w; i += 16) poly('#eab308', x + i, b - 4, x + i + 8, b - 4, x + i + 4, b, x + i - 4, b);
      break;
    }
    case 'lockers': {
      back('#1e293b');
      const cols = 6;
      const cw = iw / cols;
      for (let i = 0; i < cols; i++) for (let j = 0; j < 3; j++) {
        const lx = ix + i * cw, ly = inner + 2 + j * 19;
        R(lx + 1, ly, cw - 2, 18, (i + j) % 4 === 0 ? '#0369a1' : '#0284c7');
        R(lx + 4, ly + 3, cw - 8, 1, '#075985'); R(lx + 4, ly + 5, cw - 8, 1, '#075985');
        R(lx + cw - 6, ly + 9, 2, 5, '#e0f2fe');
      }
      break;
    }
    case 'shutter': {
      back('#57534e');
      for (let i = 0; i < ih; i += 5) R(ix, inner + i, iw, 3, '#6b6560');
      R(cx - 16, inner + 16, 32, 22, '#e7e5e4');
      text('準備中', cx, inner + 27, 9, '#b91c1c');
      break;
    }
    case 'books': {
      back('#3b2a1e');
      for (let j = 0; j < 3; j++) {
        const sy = inner + 4 + j * 14;
        for (let i = 4; i < iw - 8;) {
          const bw = 3 + Math.floor(rnd() * 4), bh = 8 + Math.floor(rnd() * 4);
          R(ix + i, sy + 12 - bh, bw, bh, pick(['#b91c1c', '#1d4ed8', '#15803d', '#ca8a04', '#7e22ce', '#d6d3d1']));
          i += bw + 1;
        }
        R(ix + 2, sy + 12, iw - 4, 2, '#8a5a32');
      }
      R(cx - 14, b - 16, 28, 16, '#6b4226');
      poly('#fef3c7', cx - 11, b - 22, cx, b - 19, cx + 11, b - 22, cx + 11, b - 15, cx, b - 13, cx - 11, b - 15);
      break;
    }
    case 'izakaya':
    case 'oden': {
      back('#7a3b16');
      glow(cx, b - 16, 40, 'rgba(255, 190, 90, 0.6)');
      keeper(cx, b - 20, '#f5f5f4', '#1c1917');
      counter(ix + 2, b - 12, iw - 4, '#6b3a1a');
      if (s.kind === 'oden') {
        // おでん鍋
        R(cx + 8, b - 20, 14, 6, '#a8a29e');
        R(cx + 9, b - 21, 12, 2, '#b45309');
        disc(cx + 12, b - 21, 2.2, '#fef3c7'); disc(cx + 17, b - 21, 2.2, '#d6a35c');
      } else {
        // 焼き台と串
        R(cx - 36, b - 19, 24, 5, '#292524');
        R(cx - 35, b - 20, 22, 1.5, '#f97316');
        for (let i = 0; i < 5; i++) {
          R(cx - 33 + i * 4.5, b - 25, 1, 9, '#e7d3a8');
          R(cx - 34 + i * 4.5, b - 24, 3, 6, '#b45309');
        }
      }
      noren(ix + 2, inner + 2, iw - 4, s.kind === 'oden' ? '#1e3a8a' : '#991b1b', s.sign);
      break;
    }
    case 'petshop': {
      back('#3f5a2a');
      R(ix + 4, inner + 4, iw - 8, ih - 8, '#d9f99d');
      R(ix + 4, b - 14, iw - 8, 10, '#84cc16');
      ['pet:hound', 'pet:canbird', 'pet:boltbunny', 'pet:sawcat', 'pet:frogbot'].forEach((t, i) => icon(t, ix + 26 + i * 40, b - 22, 24));
      for (let i = 1; i < 5; i++) R(ix + 6 + i * 40, inner + 4, 2, ih - 8, '#3f5a2a');
      poly('rgba(255,255,255,0.25)', ix + 20, inner + 4, ix + 34, inner + 4, ix + 14, b - 4, ix + 4, b - 4);
      break;
    }
  }

  // 看板
  const dim = s.kind === 'shutter';
  R(x + 3, top + 3, w - 6, 19, dim ? '#3f3c39' : '#0f0d0c');
  g.strokeStyle = s.color;
  g.lineWidth = 2;
  g.strokeRect(x + 4, top + 4, w - 8, 17);
  if (!dim) { g.shadowColor = s.color; g.shadowBlur = 8; }
  text(s.sign, cx, top + 13, 13, dim ? '#a8a29e' : s.color, w - 16);
  g.shadowBlur = 0;

  // 使える店の前のマット
  if (s.use && !dark) {
    const mw = Math.min(52, w - 16);
    R(cx - mw / 2, b + 8, mw, 18, rgba(s.color, 0.3));
    g.strokeStyle = rgba(s.color, 0.7);
    g.lineWidth = 1.5;
    g.strokeRect(cx - mw / 2, b + 8, mw, 18);
  }
}

// ── 置き物 ──

function paintBlock(kind: HubBlockKind, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h / 2;
  R(x + 3, y + h - 4, w - 2, 8, 'rgba(0,0,0,0.3)');
  switch (kind) {
    case 'fountain':
      oval(cx, cy + 6, w / 2 + 4, h / 2 + 2, '#57534e');
      oval(cx, cy, w / 2 + 4, h / 2 + 2, '#a8a29e');
      oval(cx, cy, w / 2 - 4, h / 2 - 5, '#0e7490');
      oval(cx, cy + 2, w / 2 - 10, h / 2 - 10, '#0891b2');
      R(cx - 6, cy - 26, 12, 28, '#a8a29e');
      oval(cx, cy - 26, 20, 8, '#d6d3d1');
      oval(cx, cy - 27, 16, 5, '#22d3ee');
      break;
    case 'bench':
      R(x + 6, y + 18, 4, 12, '#27272a'); R(x + w - 10, y + 18, 4, 12, '#27272a');
      for (let i = 0; i < 3; i++) R(x + 2, y + 4 + i * 7, w - 4, 5, i === 2 ? '#c2410c' : '#ea7a2c');
      break;
    case 'planter':
      R(x + 6, y + 16, 20, 14, '#8a5a3c'); R(x + 4, y + 14, 24, 5, '#a8714c');
      disc(cx, y + 6, 11, '#166534'); disc(cx - 7, y + 10, 7, '#15803d'); disc(cx + 7, y + 9, 8, '#15803d'); disc(cx - 2, y + 2, 6, '#22a04a');
      break;
    case 'table':
      for (const o of [-14, 14]) { oval(cx + o, y + 24, 6, 4, '#b91c1c'); R(cx + o - 1, y + 24, 2, 8, '#44403c'); }
      R(cx - 2, y + 12, 4, 18, '#44403c');
      oval(cx, y + 12, 15, 9, '#a16207'); oval(cx, y + 10, 15, 9, '#ca8a2a');
      R(cx - 7, y + 4, 5, 7, '#fbbf24'); R(cx - 7, y + 3, 5, 2, '#fff');
      oval(cx + 5, y + 11, 5, 3, '#f5f5f4');
      break;
    case 'kiosk':
      R(x + 2, y - 6, w - 4, 36, '#14532d');
      R(x + 6, y - 2, w - 12, 14, '#fef3c7');
      for (let i = 0; i < 9; i++) R(x + 9 + i * 9, y + 2, 7, 10, pick(['#ef4444', '#3b82f6', '#f59e0b', '#10b981']));
      R(x + 2, y + 14, w - 4, 4, '#d6d3d1');
      text('KIOSK', cx, y + 24, 9, '#fde68a');
      awning(x, y - 18, w, '#15803d');
      break;
    case 'board':
      R(x + 10, y + 16, 4, 14, '#27272a'); R(x + w - 14, y + 16, 4, 14, '#27272a');
      R(x + 2, y - 14, w - 4, 34, '#27272a');
      R(x + 5, y - 11, w - 10, 28, '#f5f0e1');
      R(x + 9, y - 2, w - 18, 6, '#d6c7a8');
      R(cx - 6, y + 2, 12, 10, '#d6c7a8');
      for (const s of HUB_SHOPS) if (s.y === 0 && s.kind !== 'shutter' && (s.kind !== 'garage' || garageLit)) R(x + 9 + (s.x / 41) * (w - 18), y - 6, (s.w / 41) * (w - 18), 4, s.color);
      disc(x + 9 + (34 / 41) * (w - 18), y + 1, 2.5, '#ef4444');
      break;
  }
}

function build() {
  seed = 7;
  if (!layer) {
    layer = document.createElement('canvas');
    layer.width = (MAP_W + MARGIN * 2) * TILE;
    layer.height = (MAP_H + MARGIN * 2) * TILE;
  }
  g = layer.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, MARGIN * TILE, MARGIN * TILE);
  paintOutside();
  for (const [x, y, w, h, k] of HUB_AREAS) paintFloor(k, X(x), Y(y), w * TILE, h * TILE);
  paintGuides();
  paintWalls();
  paintGates();
  for (const s of HUB_SHOPS) paintShop(s);
  for (const [k, x, y, w, h] of HUB_BLOCKS) {
    // 叩くと揺れる植木は毎フレーム描く
    if (x === HUB_SECRET.x && y === HUB_SECRET.y) continue;
    paintBlock(k, X(x), Y(y), w * TILE, h * TILE);
  }
  // 天井灯の明かり
  for (let i = 2; i < 41; i += 6) glow(X(i), Y(3.5), 110, 'rgba(255, 226, 170, 0.10)');
  glow(X(6.5), Y(13), 150, 'rgba(255, 140, 60, 0.14)');
  glow(X(34), Y(13), 150, 'rgba(220, 255, 200, 0.08)');
}

// ── 動くもの ──

function person(x: number, y: number, coat: string, hat: string, bob = 0, flip = 1) {
  oval(x, y + 10, 9, 3.5, 'rgba(0,0,0,0.35)');
  const yy = y + bob;
  R(x - 7, yy - 2, 14, 12, '#1c1917');
  R(x - 6, yy - 1, 12, 10, coat);
  R(x - 6, yy - 12, 12, 11, '#1c1917');
  R(x - 5, yy - 10, 10, 8, '#f1c9a0');
  R(x - 6, yy - 14, 12, 6, hat);
  R(x - 3 + flip, yy - 7, 2, 2, '#1c1917');
  R(x + 1 + flip, yy - 7, 2, 2, '#1c1917');
}

export function drawHub() {
  const ready = document.fonts?.check('12px DotGothic16', '地下街') ?? true;
  const lit = state.hubSecret.shutter > 0;
  if (!layer || (ready && !fontReady) || lit !== garageLit) {
    fontReady = ready;
    garageLit = lit;
    build();
  }
  // 見えている範囲だけ写す
  const m = MARGIN * TILE;
  const sx = Math.max(0, Math.floor(state.camera.x + m) - 16), sy = Math.max(0, Math.floor(state.camera.y + m) - 16);
  const sw = Math.min(layer!.width - sx, Math.ceil(canvas.width / zoom) + 32), sh = Math.min(layer!.height - sy, Math.ceil(canvas.height / zoom) + 32);
  if (sw > 0 && sh > 0) ctx.drawImage(layer!, sx, sy, sw, sh, sx - m, sy - m, sw, sh);
}

/** テストルームを看板ごと覆うシャッター */
function drawShutter() {
  const open = state.hubSecret.shutter;
  if (open >= 1) return;
  const s = HUB_SHOPS.find(o => o.kind === 'garage')!;
  const x = X(s.x) - 4, w = s.w * TILE + 8, top = Y(s.y) - FACE - 2, full = FACE + 2;
  const h = Math.round(full * (1 - open * open * (3 - 2 * open)));
  g.save();
  g.beginPath(); g.rect(x, top, w, h); g.clip();
  const b = top + h;
  R(x, top, w, h, '#57534e');
  for (let i = 6; i < full; i += 6) {
    R(x, b - i - 4, w, 4, '#6b6560');
    R(x, b - i - 4, w, 1, '#7a746e');
  }
  R(x + 20, b - 40, 26, 14, 'rgba(120, 70, 40, 0.18)');
  R(x + w - 50, b - 66, 18, 22, 'rgba(120, 70, 40, 0.14)');
  R(x, b - 6, w, 6, '#3f3c39');
  R(x + w / 2 - 10, b - 12, 20, 3, '#292524');
  R(x, top, 5, h, '#44403c'); R(x + w - 5, top, 5, h, '#44403c');
  g.restore();
  R(x - 1, top - 5, w + 2, 7, '#3f3c39');
  R(x - 1, top - 5, w + 2, 2, '#57534e');
}

/** 床の上、プレイヤーより下に描くもの */
export function drawHubLife() {
  g = ctx;
  const t = state.time;
  ctx.save();
  drawShutter();
  const wobble = Math.sin(state.hubSecret.shake * 60) * state.hubSecret.shake * 10;
  paintBlock('planter', X(HUB_SECRET.x) + wobble, Y(HUB_SECRET.y), TILE, TILE);

  // リフト
  const lx = X(HUB_LIFT.x), ly = Y(HUB_LIFT.y);
  const pulse = 0.6 + Math.sin(t * 4) * 0.25;
  glow(lx + 16, ly + 16, 46, `rgba(250, 204, 21, ${0.3 * pulse})`);
  R(lx, ly + 2, TILE, TILE - 4, '#ca8a04');
  R(lx + 3, ly + 5, TILE - 6, TILE - 10, '#18181b');
  text('UP▲', lx + 16, ly + 17, 10, '#facc15');
  if (state.bestFloor > 0) {
    R(lx - 14, ly - 40, 60, 14, '#18181b');
    text(`最高 ${state.bestFloor}F`, lx + 16, ly - 32.5, 10, '#fde68a');
  }

  // 噴水
  const fx = X(20.5), fy = Y(10);
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.6 + i / 3) % 1;
    g.strokeStyle = `rgba(207, 250, 254, ${0.6 * (1 - k)})`;
    g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(fx, fy + 2, 10 + k * 28, 5 + k * 14, 0, 0, TAU); g.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const k = (t * 1.1 + i / 14) % 1;
    const dir = i % 2 ? 1 : -1;
    const spread = 14 + (i % 5) * 5;
    disc(fx + dir * k * spread, fy - 30 - Math.sin(k * Math.PI) * 18 + k * 30, 1.8, 'rgba(224, 250, 255, 0.85)');
  }

  // 喫茶店の湯気
  const cafe = HUB_SHOPS.find(s => s.kind === 'cafe')!;
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.5 + i / 4) % 1;
    disc(X(cafe.x + cafe.w / 2) + (i % 2 ? 40 : -36) + Math.sin(k * 6) * 3, Y(0) - 28 - k * 18, 2 + k * 3, `rgba(255,255,255,${0.35 * (1 - k)})`);
  }

  // 通行人
  const span = 41 * TILE + 200;
  HUB_WALKERS.forEach(([wy, sp, coat], i) => {
    const d = (((t * sp + i * 331) % span) + span) % span;
    const x = X(0) - 100 + d;
    const edge = Math.min(d, span - d);
    ctx.globalAlpha = Math.max(0, Math.min(0.85, (edge - 60) / 60));
    person(x, Y(wy), coat, ['#292524', '#57534e', '#78350f', '#1e293b', '#a8a29e'][i % 5], Math.abs(Math.sin(t * 9 + i)) * -1.5, Math.sign(sp));
  });
  ctx.globalAlpha = 1;

  // 広場で遊ぶペット
  const idle = state.ownedPets.filter(id => id !== state.equippedPetId);
  idle.forEach((id, i) => {
    const ph = t * (0.35 + (i % 3) * 0.08) + i * 2.1;
    const px = X(34.5) + Math.sin(ph) * (70 + (i % 4) * 18);
    const py = Y(13.3) + Math.cos(ph * 1.3) * 36;
    const hop = getPetDef(id).float ? 6 + Math.sin(t * 4 + i) * 2 : Math.abs(Math.sin(t * 8 + i)) * 3;
    oval(px, py + 10, 8, 3, 'rgba(0,0,0,0.3)');
    drawPetBody(id, px, py - hop, 22, Math.cos(ph) < 0);
  });

  for (const f of state.hubFacilities) {
    if (f.type !== 'resident') continue;
    const r = HUB_RESIDENTS[f.who ?? 0];
    person(f.x, f.y, r.coat, r.hat, Math.sin(t * 2.5 + f.x) * 0.7, state.player.x < f.x ? -1 : 1);
    if (dist(f.x, f.y, state.player.x, state.player.y) < 160 && nearestFacility() !== f) {
      const by = f.y - 26 + Math.sin(t * 4) * 1.5;
      oval(f.x, by, 9, 6.5, '#fafaf9');
      poly('#fafaf9', f.x - 2, by + 5, f.x + 3, by + 5, f.x - 1, by + 10);
      for (const o of [-4, 0, 4]) disc(f.x + o, by, 1.3, '#44403c');
    }
  }
  ctx.restore();
}

/** プレイヤーより上に描く提灯と案内 */
export function drawHubOverlay() {
  g = ctx;
  const t = state.time;
  ctx.save();
  // 横丁の提灯
  const y = Y(11.6);
  g.strokeStyle = 'rgba(20,10,5,0.7)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(X(1), y); g.quadraticCurveTo(X(7), y + 16, X(13), y); g.stroke();
  for (let i = 1; i < 12; i++) {
    const k = i / 12;
    const lx = X(1 + i) + Math.sin(t * 1.5 + i) * 1.2, ly = y + 32 * k * (1 - k) + 6;
    glow(lx, ly, 22, 'rgba(255, 90, 50, 0.25)');
    ctx.globalAlpha = 0.85;
    oval(lx, ly, 5.5, 7, i % 3 ? '#dc2626' : '#f59e0b');
    R(lx - 3, ly - 8, 6, 2, '#1c1917'); R(lx - 3, ly + 6, 6, 2, '#1c1917');
    ctx.globalAlpha = 1;
  }

  // 大通りに渡したガーランド
  for (const [a, b] of [[11.5, 17.5], [17.5, 23.5], [23.5, 29.5], [0.5, 7.5], [29.5, 35.5], [35.5, 40.5]]) {
    const gy = Y(0) - FACE - 6;
    const cols = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#e879f9'];
    for (let i = 0; i < 12; i++) {
      const k = (i + 0.5) / 12;
      const bx = X(a + (b - a) * k), by = gy + Math.sin(k * Math.PI) * 8;
      const on = (Math.floor(t * 3) + i) % 3 !== 0;
      if (on) glow(bx, by, 9, rgba(cols[i % 5], 0.5));
      disc(bx, by, 2.6, on ? cols[i % 5] : '#57534e');
    }
  }

  const near = nearestFacility();
  const key = useGameStore.getState().touch ? '' : '[E] ';
  for (const f of state.hubFacilities) {
    const heal = f.type === 'campfire' && dist(f.x, f.y, state.player.x, state.player.y) < 110;
    if (f !== near && !heal) continue;
    const food = f.type === 'yakitori' || f.type === 'oden' ? HUB_FOODS[f.type] : null;
    const label = heal ? '近づくとHP・ST回復'
      : key + (food ? `${food.name}を買う（${food.price} SC）` : f.type === 'resident' ? `${f.label}と話す` : f.label);
    ctx.font = `bold 11px ${FONT}`;
    const w = ctx.measureText(label).width + 14;
    const ly = f.type === 'resident' ? f.y - 44 : f.y + 1;
    const lx = f.x;
    R(lx - w / 2, ly - 9, w, 18, 'rgba(12, 10, 9, 0.85)');
    g.strokeStyle = heal ? '#34d399' : '#facc15';
    g.lineWidth = 1;
    g.strokeRect(lx - w / 2 + 0.5, ly - 8.5, w - 1, 17);
    text(label, lx, ly + 0.5, 11, heal ? '#6ee7b7' : '#fde68a');
  }
  ctx.restore();
}
