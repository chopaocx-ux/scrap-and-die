import { GATE_LANES, TRAIN_LANES } from '../data/bosses.ts';
import { MAP_H, MAP_W, TILE, TILE_VOID, TILE_WALL } from './constants.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

/**
 * 廃駅の床・壁・外周。階ごとに1枚の絵へ焼き付けて使い回す。
 * 見た目だけの処理で、当たり判定は変えない。
 */

type Kind = 'platform' | 'gates' | 'concourse';
interface Area { x: number; y: number; w: number; h: number; zone: number; kind: Kind }

const MARGIN = 16; // マップの外側にも描いておくマス数
const LINE = '#3f8f5a';
const LINE_DARK = '#2c5e3e';
const TACTILE = '#9c7c26';
const TACTILE_HI = '#b8963a';
const FONT = 'DotGothic16, monospace';

let layer: HTMLCanvasElement | null = null;
let g: CanvasRenderingContext2D;
let builtFor: number[][] | null = null;
let seed = 1;

const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];

const open = (x: number, y: number) => {
  const t = state.map[y]?.[x];
  return t !== undefined && t !== TILE_VOID && t !== TILE_WALL;
};
const R = (x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const disc = (x: number, y: number, r: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
const text = (s: string, x: number, y: number, size: number, c: string) => {
  g.fillStyle = c;
  g.font = `bold ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
};

function ballast(x: number, y: number, w: number, h: number, base: string) {
  R(x, y, w, h, base);
  const n = Math.floor((w * h) / 90);
  for (let i = 0; i < n; i++) {
    const sx = x + Math.floor(rnd() * (w - 3));
    const sy = y + Math.floor(rnd() * (h - 2));
    R(sx, sy, 2 + (i % 2), 2, i % 3 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.22)');
  }
}

/** 横向きの線路。cy が中心 */
function track(x: number, cy: number, w: number, alpha = 1, gauge = 13) {
  g.globalAlpha = alpha;
  for (let sx = x + 4; sx < x + w - 6; sx += 16) {
    R(sx, cy - gauge - 8, 8, gauge * 2 + 16, '#3b2f27');
    R(sx, cy - gauge - 8, 8, 2, '#4a3b30');
  }
  for (const s of [-1, 1]) {
    const ry = cy + s * gauge - 2;
    R(x, ry, w, 5, '#121212');
    R(x, ry, w, 3, '#6d7175');
    R(x, ry, w, 1, '#9da1a6');
    for (let i = 0; i < w / 60; i++) R(x + rnd() * (w - 12), ry, 6 + rnd() * 6, 3, 'rgba(122, 66, 34, 0.7)');
  }
  g.globalAlpha = 1;
}

function weeds(x: number, y: number, a = 0.6) {
  for (let i = 0; i < 7; i++) {
    const ox = x + (rnd() - 0.5) * 16;
    const oy = y + (rnd() - 0.5) * 8;
    R(ox, oy - 3, 2, 4 + rnd() * 3, `rgba(${70 + (i % 3) * 15}, ${100 + (i % 2) * 20}, 50, ${a})`);
  }
}

function crack(x: number, y: number) {
  g.strokeStyle = 'rgba(0,0,0,0.38)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 0; i < 4; i++) {
    x += 4 + rnd() * 7;
    y += (rnd() - 0.3) * 12;
    g.lineTo(x, y);
  }
  g.stroke();
}

function puddle(x: number, y: number) {
  g.fillStyle = 'rgba(110, 150, 160, 0.10)';
  g.beginPath();
  g.ellipse(x, y, 16 + rnd() * 10, 7 + rnd() * 4, 0, 0, Math.PI * 2);
  g.ellipse(x + 12, y + 5, 10, 5, 0, 0, Math.PI * 2);
  g.fill();
  R(x - 8, y - 2, 10, 1, 'rgba(200, 230, 230, 0.12)');
}

/** 床の荒れ具合。敵や罠を隠さない濃さに抑える */
function grime(x: number, y: number, w: number, h: number) {
  const n = Math.floor((w * h) / 9000);
  for (let i = 0; i < n; i++) {
    const px = x + 16 + rnd() * (w - 48);
    const py = y + 16 + rnd() * (h - 32);
    const k = i % 5;
    if (k === 0) crack(px, py);
    else if (k === 1) puddle(px, py);
    else if (k === 2) {
      R(px, py, 9, 7, 'rgba(210, 205, 190, 0.2)');
      R(px + 1, py + 2, 7, 1, 'rgba(0,0,0,0.3)');
      R(px + 1, py + 4, 5, 1, 'rgba(0,0,0,0.3)');
    } else if (k === 3) {
      for (let j = 0; j < 3; j++) R(px + rnd() * 14, py + rnd() * 10, 4, 3, 'rgba(220, 160, 110, 0.3)');
    } else {
      g.fillStyle = 'rgba(0,0,0,0.13)';
      g.beginPath();
      g.ellipse(px, py, 22, 13, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function paving(x: number, y: number, w: number, h: number, size: number, a: string, b: string, seam = 'rgba(0,0,0,0.2)') {
  for (let j = 0; j * size < h; j++) {
    for (let i = 0; i * size < w; i++) {
      const px = x + i * size;
      const py = y + j * size;
      R(px, py, size, size, (i + j) % 2 ? a : b);
      R(px, py, size, 1, seam);
      R(px, py, 1, size, seam);
      if (rnd() < 0.03) R(px + 1, py + 1, size - 1, size - 1, 'rgba(0,0,0,0.18)');
    }
  }
}

/** 点状の点字ブロック（横向き） */
function tactileDots(x: number, y: number, w: number) {
  for (let sx = x; sx < x + w; sx += 16) {
    if (rnd() < 0.08) continue; // はがれた箇所
    R(sx, y, 15, 12, TACTILE);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R(sx + 2 + i * 4.5, y + 2 + j * 3.5, 2, 2, TACTILE_HI);
  }
}

/** 線状の誘導ブロック（横向き） */
function tactileBars(x: number, y: number, w: number) {
  g.globalAlpha = 0.75;
  for (let sx = x; sx < x + w; sx += 16) {
    R(sx, y, 15, 12, '#7a6120');
    for (let j = 0; j < 3; j++) R(sx + 2, y + 2 + j * 3.5, 11, 1.5, TACTILE_HI);
  }
  g.globalAlpha = 1;
}

function arrow(x: number, y: number, c: string, s = 1) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y - 9 * s);
  g.lineTo(x + 8 * s, y);
  g.lineTo(x + 3 * s, y);
  g.lineTo(x + 3 * s, y + 9 * s);
  g.lineTo(x - 3 * s, y + 9 * s);
  g.lineTo(x - 3 * s, y);
  g.lineTo(x - 8 * s, y);
  g.fill();
}

/** 改札のあった跡。床に残った台座と通路の矢印 */
function gateRow(x: number, cy: number, w: number) {
  const n = Math.max(2, Math.floor(w / 48));
  const x0 = x + (w - n * 48) / 2;
  for (let i = 0; i <= n; i++) {
    const px = x0 + i * 48;
    R(px - 6, cy - 30, 12, 60, 'rgba(150, 160, 162, 0.24)');
    R(px - 6, cy - 30, 12, 1, 'rgba(190, 200, 200, 0.4)');
    R(px - 6, cy + 29, 12, 1, 'rgba(190, 200, 200, 0.4)');
    R(px - 6, cy - 30, 1, 60, 'rgba(190, 200, 200, 0.4)');
    R(px + 5, cy - 30, 1, 60, 'rgba(190, 200, 200, 0.4)');
    for (const [bx, by] of [[-3, -26], [2, -26], [-3, 24], [2, 24]]) R(px + bx, cy + by, 2, 2, 'rgba(0,0,0,0.5)');
    if (i < n) {
      if (i % 3 === 2) {
        g.strokeStyle = 'rgba(220, 80, 70, 0.4)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(px + 18, cy - 6); g.lineTo(px + 30, cy + 6);
        g.moveTo(px + 30, cy - 6); g.lineTo(px + 18, cy + 6);
        g.stroke();
      } else arrow(px + 24, cy, 'rgba(80, 190, 120, 0.4)');
    }
  }
  R(x0 - 6, cy + 40, n * 48 + 12, 2, 'rgba(220, 220, 210, 0.14)');
}

function platform(a: Area, x: number, y: number, w: number, h: number) {
  paving(x, y, w, h, 32, '#323331', '#2f302e');
  grime(x, y, w, h - 80);
  const ty = y + h - 64;
  ballast(x, ty, w, 64, '#1e1c1a');
  track(x, ty + 34, w, 0.8);
  R(x, ty, w, 7, 'rgba(0,0,0,0.5)');
  R(x, ty - 6, w, 6, '#8a887f');
  R(x, ty - 1, w, 1, '#55544e');
  tactileDots(x, ty - 22, w);
  // 乗車位置の印
  for (let sx = x + 40; sx < x + w - 30; sx += 96) {
    g.strokeStyle = 'rgba(220, 220, 210, 0.16)';
    g.lineWidth = 2;
    g.strokeRect(sx, ty - 44, 20, 14);
    R(sx + 8, ty - 40, 4, 6, 'rgba(220, 220, 210, 0.16)');
  }
  // 線路の先が通路なら渡り板を置く
  for (let i = 0; i < a.w; i++) {
    if (!open(a.x + i, a.y + a.h)) continue;
    const px = x + i * TILE;
    for (let j = 0; j < 8; j++) R(px, ty + j * 8, TILE, 7, '#4a3d31');
    R(px, ty, TILE, 64, 'rgba(0,0,0,0.25)');
  }
  for (let i = 0; i < w / 70; i++) weeds(x + 10 + rnd() * (w - 20), ty + 12 + rnd() * 44, 0.5);
}

function paintArea(a: Area, no: number) {
  const x = a.x * TILE, y = a.y * TILE, w = a.w * TILE, h = a.h * TILE;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  if (a.kind === 'platform') {
    if (a.h > a.w * 1.5) {
      // 縦長の部屋は線路も縦に通す
      g.translate(x, y + h);
      g.rotate(-Math.PI / 2);
      platform({ ...a, w: 0 }, 0, 0, h, w);
      g.restore();
      g.save();
    } else {
      platform(a, x, y, w, h);
      text(`${no}番線`, x + w / 2, y + 44, 16, 'rgba(230, 230, 220, 0.16)');
    }
  } else if (a.kind === 'gates') {
    paving(x, y, w, h, 16, '#272c2c', '#242929');
    grime(x, y, w, h);
    const rows = Math.max(1, Math.floor(a.h / 12));
    for (let i = 0; i < rows; i++) gateRow(x + 16, y + (h * (i + 0.5)) / rows, w - 32);
  } else {
    paving(x, y, w, h, 16, '#2d2e2c', '#2a2b29');
    for (let i = 0; i < w; i += 96) R(x + i + 40, y, 16, h, 'rgba(63, 143, 90, 0.08)');
    grime(x, y, w, h);
    tactileBars(x, y + h / 2 + 26, w);
  }
  g.restore();
}

function paintBossFloor() {
  const b = state.bossArena!;
  const major = state.floor % 10 === 0;
  g.save();
  g.beginPath();
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (open(x, y)) g.rect(x * TILE, y * TILE, TILE, TILE);
  g.clip();
  paving(b.x, b.y + b.h, b.w, MAP_H * TILE - b.y - b.h, 16, '#2d2e2c', '#2a2b29');
  g.restore();
  // 入口からアリーナへ誘導ブロックを通す
  g.save();
  g.translate(b.x + b.w / 2 + 6, b.y + b.h);
  g.rotate(Math.PI / 2);
  tactileBars(0, 0, 6 * TILE);
  g.restore();

  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  if (major) {
    // 大技の番線と同じ割り付けで線路を敷く
    const lh = b.h / TRAIN_LANES;
    ballast(b.x, b.y, b.w, b.h, '#24221f');
    for (let i = 0; i < TRAIN_LANES; i++) {
      const cy = b.y + (i + 0.5) * lh;
      track(b.x, cy, b.w, 0.5, 20);
      if (i > 0) {
        R(b.x, b.y + i * lh - 6, b.w, 12, '#30312f');
        R(b.x, b.y + i * lh - 1, b.w, 2, 'rgba(156, 124, 38, 0.45)');
      }
      for (const fx of [0.25, 0.75]) text(`${i + 1}`, b.x + b.w * fx, cy, 22, 'rgba(230, 230, 220, 0.13)');
    }
  } else {
    paving(b.x, b.y, b.w, b.h, 16, '#272c2c', '#242929');
    grime(b.x, b.y, b.w, b.h);
    const lw = b.w / GATE_LANES;
    for (let i = 0; i < GATE_LANES; i++) {
      const lx = b.x + i * lw;
      if (i % 2) R(lx, b.y, lw, b.h, 'rgba(255,255,255,0.025)');
      if (i > 0) for (let sy = b.y + 8; sy < b.y + b.h; sy += 24) R(lx - 1, sy, 2, 12, 'rgba(200, 210, 210, 0.14)');
      for (const fy of [0.3, 0.7]) arrow(lx + lw / 2, b.y + b.h * fy, 'rgba(80, 190, 120, 0.2)', 1.3);
    }
  }
  g.restore();
}

// ---------- 部屋の中の障害物 ----------

function pillar(x: number, y: number) {
  R(x + 3, y + 5, 28, 27, 'rgba(0,0,0,0.45)');
  R(x + 2, y + 1, 28, 29, '#141413');
  R(x + 3, y + 2, 26, 27, '#6e6c65');
  R(x + 3, y + 2, 26, 10, '#94928a');
  R(x + 3, y + 12, 26, 1, '#4a4944');
  R(x + 3, y + 17, 26, 5, LINE);
  R(x + 11, y + 17, 10, 5, '#c9c7bd');
  R(x + 3, y + 26, 26, 3, '#3f3e3a');
}

function ticketGate(x: number, y: number) {
  R(x + 5, y + 6, 26, 26, 'rgba(0,0,0,0.45)');
  R(x + 1, y + 13, 30, 7, '#141413');
  R(x + 2, y + 14, 28, 5, '#a83232');
  R(x + 6, y + 1, 20, 30, '#141413');
  R(x + 7, y + 2, 18, 28, '#7d878a');
  R(x + 7, y + 2, 18, 20, '#a3adb0');
  R(x + 10, y + 5, 12, 7, '#334155');
  disc(x + 16, y + 8.5, 2.5, '#5aa9c9');
  R(x + 12, y + 16, 8, 2, '#141413');
  R(x + 11, y + 24, 10, 4, '#1f2937');
  R(x + 13, y + 25, 6, 2, '#c24141');
}

function bench(x: number, y: number, w: number, h: number) {
  R(x + 3, y + 6, w - 3, h - 6, 'rgba(0,0,0,0.45)');
  R(x + 1, y + 2, w - 2, h - 4, '#141413');
  R(x + 2, y + 3, w - 4, h - 6, '#3d4245');
  const horiz = w >= h;
  const n = Math.floor((horiz ? w : h) / 16);
  for (let i = 0; i < n; i++) {
    const c = i % 5 === 3 ? '#4b5563' : '#3f6b8a';
    if (horiz) {
      R(x + 4 + i * 16, y + 5, 12, 7, '#2f5168');
      R(x + 4 + i * 16, y + 13, 12, 11, c);
    } else {
      R(x + 5, y + 4 + i * 16, 7, 12, '#2f5168');
      R(x + 13, y + 4 + i * 16, 12, 12, c);
    }
  }
}

/** シャッターの下りた売店 */
function kiosk(x: number, y: number, w: number, h: number) {
  R(x + 4, y + 6, w - 3, h - 5, 'rgba(0,0,0,0.45)');
  R(x, y, w, h - 1, '#141413');
  R(x + 2, y + 2, w - 4, h - 30, '#5d5b55');
  R(x + 8, y + 8, 16, 12, '#47463f');
  R(x + 10, y + 11, 12, 2, '#2f2e2a');
  R(x + 10, y + 15, 12, 2, '#2f2e2a');
  R(x + 2, y + h - 28, w - 4, 10, LINE_DARK);
  text('KIOSK', x + w / 2, y + h - 23, 9, '#d6d3c9');
  R(x + 4, y + h - 17, w - 8, 14, '#85837b');
  for (let i = 0; i < 4; i++) R(x + 4, y + h - 15 + i * 3.5, w - 8, 1, '#5f5d57');
  R(x + w - 22, y + h - 14, 10, 6, 'rgba(122, 66, 34, 0.5)');
}

function paintObstacles(a: Area) {
  const seen = new Set<number>();
  const isBlock = (x: number, y: number) =>
    x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h && state.map[y][x] === TILE_WALL && state.zoneMap[y][x] === a.zone;
  for (let y = a.y; y < a.y + a.h; y++) {
    for (let x = a.x; x < a.x + a.w; x++) {
      if (!isBlock(x, y) || seen.has(y * MAP_W + x)) continue;
      let w = 1, h = 1;
      while (isBlock(x + w, y)) w++;
      while (isBlock(x, y + h)) h++;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) seen.add((y + j) * MAP_W + x + i);
      const px = x * TILE, py = y * TILE;
      if (w === 1 && h === 1) (a.kind === 'gates' && !state.bossArena ? ticketGate : pillar)(px, py);
      else if (w === 1 || h === 1) bench(px, py, w * TILE, h * TILE);
      else kiosk(px, py, w * TILE, h * TILE);
    }
  }
  return seen;
}

// ---------- 壁 ----------

function wallFace(x: number, y: number) {
  R(x, y, TILE, TILE, '#4a4944');
  R(x, y, TILE, 3, '#a3a197');
  R(x, y + 3, TILE, 26, '#6f6d64');
  for (let i = 0; i < 4; i++) R(x + i * 8, y + 3, 1, 26, 'rgba(0,0,0,0.14)');
  for (let j = 1; j < 4; j++) R(x, y + 3 + j * 6, TILE, 1, 'rgba(0,0,0,0.14)');
  R(x, y + 23, TILE, 4, LINE);
  R(x, y + 29, TILE, 3, '#1a1a18');
  if (rnd() < 0.25) R(x + rnd() * 26, y + 3, 3 + rnd() * 4, 8 + rnd() * 14, 'rgba(55, 40, 25, 0.3)');
}

type Sign = { w: number; draw: (x: number, y: number) => void };

const SIGNS: Record<string, Sign> = {
  name: { w: 2, draw: (x, y) => {
    R(x + 5, y + 6, 54, 19, '#1a1a18');
    R(x + 6, y + 7, 52, 17, '#c4c1b6');
    text(pick(['くずてつ', 'はいせん', 'さびはら', 'くろがね']), x + 32, y + 13, 9, '#1c1c1a');
    R(x + 6, y + 19, 52, 3, LINE);
    R(x + 29, y + 18, 6, 5, '#1c1c1a');
    R(x + 30, y + 19, 4, 3, '#c4c1b6');
  } },
  board: { w: 2, draw: (x, y) => {
    R(x + 3, y + 6, 58, 20, '#3a3a38');
    R(x + 4, y + 7, 56, 18, '#0b0b0b');
    text('運休', x + 16, y + 12, 8, '#f97316');
    text('--:--', x + 44, y + 12, 8, '#d97706');
    for (let i = 0; i < 9; i++) if (rnd() < 0.7) R(x + 8 + i * 5.5, y + 19, 4, 3, i < 3 ? '#3f9f5f' : '#8a5a12');
  } },
  machines: { w: 2, draw: (x, y) => {
    for (let i = 0; i < 3; i++) {
      const mx = x + 4 + i * 19;
      R(mx, y + 6, 18, 23, '#141413');
      R(mx + 1, y + 7, 16, 21, '#6b7a80');
      R(mx + 3, y + 10, 12, 8, i === 1 ? '#1d4a5e' : '#1c2630');
      if (i === 1) { R(mx + 5, y + 12, 4, 2, '#7fb6cc'); R(mx + 10, y + 12, 3, 2, '#7fb6cc'); }
      R(mx + 4, y + 22, 7, 3, '#141413');
      R(mx + 13, y + 21, 2, 4, '#141413');
    }
  } },
  lockers: { w: 2, draw: (x, y) => {
    R(x + 4, y + 6, 56, 23, '#141413');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
      const gone = rnd() < 0.15;
      R(x + 5 + i * 11, y + 7 + j * 11, 10, 10, gone ? '#1c1c1a' : '#7c7466');
      if (!gone) R(x + 12 + i * 11, y + 11 + j * 11, 2, 2, '#2a2926');
    }
  } },
  poster: { w: 1, draw: (x, y) => {
    R(x + 7, y + 6, 18, 19, '#2a2926');
    R(x + 8, y + 7, 16, 17, '#a39e90');
    R(x + 9, y + 8, 14, 10, pick(['#7d4b48', '#48607a', '#7d7046', '#4d6b58']));
    disc(x + 18, y + 12, 3, 'rgba(230, 220, 190, 0.5)');
    R(x + 10, y + 20, 10, 2, '#5a564e');
    R(x + 18, y + 19, 6, 5, '#6f6d64');
  } },
  clock: { w: 1, draw: (x, y) => {
    disc(x + 16, y + 14, 8, '#1a1a18');
    disc(x + 16, y + 14, 6.5, '#cfccc2');
    g.strokeStyle = '#1a1a18';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x + 16, y + 9); g.lineTo(x + 16, y + 14); g.lineTo(x + 20, y + 16);
    g.stroke();
  } },
  route: { w: 1, draw: (x, y) => {
    R(x + 4, y + 7, 24, 16, '#b3b0a5');
    R(x + 6, y + 14, 20, 2, LINE);
    R(x + 12, y + 9, 2, 12, '#b45309');
    R(x + 19, y + 11, 2, 9, '#2f5fb0');
    R(x + 8, y + 18, 14, 2, '#9f3a3a');
  } },
  exit: { w: 1, draw: (x, y) => {
    R(x + 5, y + 8, 22, 12, '#1a1a18');
    R(x + 6, y + 9, 20, 10, '#a88a2a');
    text('出口', x + 16, y + 14.5, 8, '#1c1c1a');
  } },
  lamp: { w: 1, draw: (x, y) => {
    R(x + 4, y + 6, 24, 5, '#2a2a28');
    R(x + 6, y + 7, 20, 3, '#dfeee3');
  } },
};

const SIGN_SETS: Record<Kind, string[]> = {
  platform: ['name', 'board', 'clock', 'poster', 'lamp', 'name', 'route'],
  gates: ['machines', 'board', 'exit', 'lockers', 'lamp', 'clock'],
  concourse: ['lockers', 'poster', 'route', 'lamp', 'machines', 'exit', 'poster'],
};

function paintWall(tx: number, ty: number) {
  const x = tx * TILE, y = ty * TILE;
  const n = open(tx, ty - 1), s = open(tx, ty + 1), w = open(tx - 1, ty), e = open(tx + 1, ty);
  if (s) wallFace(x, y);
  else {
    R(x, y, TILE, TILE, '#4a4944');
    R(x + 2, y + 2, TILE - 4, TILE - 4, '#56554f');
    R(x + 15, y + 15, 2, 2, '#3d3c38');
  }
  const rim = '#a3a197', face = '#1a1a18';
  if (n) { R(x, y, TILE, 6, face); R(x, y + 4, TILE, 2, rim); }
  if (w) { R(x, y, 6, TILE, face); R(x + 4, y, 2, TILE, rim); }
  if (e) { R(x + TILE - 6, y, 6, TILE, face); R(x + TILE - 6, y, 2, TILE, rim); }
}

function paintSigns(a: Area) {
  const set = SIGN_SETS[a.kind];
  let k = Math.floor(rnd() * set.length);
  const ok = (tx: number, ty: number) =>
    state.map[ty]?.[tx] === TILE_WALL && open(tx, ty + 1) && state.zoneMap[ty + 1][tx] === a.zone &&
    !open(tx, ty - 1) && !open(tx - 1, ty) && !open(tx + 1, ty);
  for (let ty = a.y - 1; ty < a.y + a.h; ty++) {
    for (let tx = a.x; tx < a.x + a.w; tx++) {
      if (!ok(tx, ty)) continue;
      let sign = SIGNS[set[k++ % set.length]];
      if (sign.w === 2 && !(ok(tx + 1, ty) && tx + 1 < a.x + a.w)) sign = SIGNS.poster;
      sign.draw(tx * TILE, ty * TILE);
      tx += sign.w; // 1マス空ける
    }
  }
}

// ---------- 外周 ----------

function abandonedCar(x: number, cy: number) {
  const len = 150;
  R(x + 4, cy - 18, len, 44, 'rgba(0,0,0,0.4)');
  R(x, cy - 22, len, 44, '#1b1b1a');
  R(x + 2, cy - 20, len - 4, 40, '#5a5d5a');
  R(x + 2, cy - 20, len - 4, 5, '#3d5a47');
  R(x + 2, cy + 15, len - 4, 5, '#3d5a47');
  R(x + 2, cy - 15, len - 4, 2, '#6c6f6b');
  for (const ox of [24, 104]) {
    R(x + ox, cy - 8, 22, 16, '#464946');
    for (let i = 0; i < 4; i++) R(x + ox + 3 + i * 5, cy - 5, 2, 10, '#30322f');
  }
  for (let i = 0; i < 6; i++) R(x + 6 + rnd() * (len - 30), cy - 18 + rnd() * 30, 8 + rnd() * 14, 4 + rnd() * 6, 'rgba(120, 64, 32, 0.45)');
}

function paintYard() {
  const x0 = -MARGIN * TILE, y0 = -MARGIN * TILE;
  const W = (MAP_W + MARGIN * 2) * TILE, H = (MAP_H + MARGIN * 2) * TILE;
  ballast(x0, y0, W, H, '#3a3935');
  const pitch = 6 * TILE;
  for (let cy = y0 + 80; cy < y0 + H; cy += pitch) {
    ballast(x0, cy - 30, W, 60, '#33312d');
    track(x0, cy, W, 0.6);
    for (let sx = x0 + rnd() * 200; sx < x0 + W; sx += 260 + rnd() * 300) {
      const r = rnd();
      if (r < 0.3) abandonedCar(Math.floor(sx), cy);
      else if (r < 0.6) {
        // 信号機
        const sy = cy + 44;
        R(sx + 5, sy + 14, 3, 14, '#1c1c1a');
        R(sx, sy, 13, 18, '#161616');
        disc(sx + 6.5, sy + 5, 3, rnd() < 0.6 ? '#c0392b' : '#3a1f1c');
        disc(sx + 6.5, sy + 13, 3, '#1f3a2a');
      } else {
        // 積まれた枕木
        for (let i = 0; i < 4; i++) R(sx + (i % 2) * 3, cy + 60 + i * 8, 40, 6, i % 2 ? '#3d3128' : '#46382d');
      }
    }
    for (let i = 0; i < W / 90; i++) weeds(x0 + rnd() * W, cy + 30 + rnd() * (pitch - 60), 0.55);
    for (let sx = x0 + 100; sx < x0 + W; sx += 320) {
      // 架線柱
      R(sx, cy + 96, 8, 8, '#222');
      R(sx + 1, cy + 97, 6, 6, '#6a6a66');
      R(sx + 3, cy - 30, 2, 126, 'rgba(20,20,20,0.35)');
    }
  }
}

function build() {
  builtFor = state.map;
  seed = Math.floor(Math.random() * 1e9) + state.floor;
  if (!layer) {
    layer = document.createElement('canvas');
    layer.width = (MAP_W + MARGIN * 2) * TILE;
    layer.height = (MAP_H + MARGIN * 2) * TILE;
  }
  g = layer.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, MARGIN * TILE, MARGIN * TILE);
  paintYard();

  const areas: Area[] = [];
  const b = state.bossArena;
  if (b) {
    paintBossFloor();
    const major = state.floor % 10 === 0;
    areas.push({ x: b.x / TILE, y: b.y / TILE, w: b.w / TILE, h: b.h / TILE, zone: 2, kind: major ? 'platform' : 'gates' });
    areas.push({ x: 0, y: (b.y + b.h) / TILE + 1, w: MAP_W, h: MAP_H - (b.y + b.h) / TILE - 1, zone: 0, kind: 'concourse' });
  } else {
    // 通路
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (!open(x, y) || state.zoneMap[y][x] < state.rooms.length) continue;
        const px = x * TILE, py = y * TILE;
        R(px, py, TILE, TILE, '#262725');
        R(px, py, TILE, 1, 'rgba(0,0,0,0.22)');
        R(px, py, 1, TILE, 'rgba(0,0,0,0.22)');
        R(px, py + 16, TILE, 1, 'rgba(0,0,0,0.15)');
        R(px + 16, py, 1, TILE, 'rgba(0,0,0,0.15)');
      }
    }
    // 開始部屋はホームにして、ほかの部屋と種類を散らす
    const cycle: Kind[] = ['platform', 'gates', 'concourse', 'platform', 'gates', 'concourse'];
    const rooms = [...state.rooms].sort((p, q) => Number(q.cells.includes(0)) - Number(p.cells.includes(0)));
    rooms.forEach((r, i) => {
      const kind = i === 0 ? 'platform' : cycle[1 + ((i - 1 + state.floor - 1) % (cycle.length - 1))];
      const a: Area = { x: r.x, y: r.y, w: r.w, h: r.h, zone: r.id, kind: r.isMega && r.horiz ? 'platform' : kind };
      areas.push(a);
      paintArea(a, 1 + ((i + state.floor) % 6));
    });
  }

  // 壁ぎわの影
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (open(x, y) && !open(x, y - 1) && state.zoneMap[y - 1]?.[x] !== state.zoneMap[y][x]) R(x * TILE, y * TILE, TILE, 6, 'rgba(0,0,0,0.3)');
    }
  }

  const inner = b ? areas.slice(0, 1) : areas;
  const blocks = new Set<number>();
  for (const a of inner) for (const k of paintObstacles(a)) blocks.add(k);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (state.map[y][x] === TILE_WALL && !blocks.has(y * MAP_W + x)) paintWall(x, y);
      else if (!b && state.map[y][x] === TILE_VOID && inner.some(a => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h)) {
        ballast(x * TILE, y * TILE, TILE, TILE, '#3a3935');
      }
    }
  }
  for (const a of areas) paintSigns(a);
}

/** 焼き付けた絵をまとめて写す。未探索のマスはこの上から霧で覆う */
export function drawStation() {
  if (builtFor !== state.map || !layer) build();
  ctx.drawImage(layer!, -MARGIN * TILE, -MARGIN * TILE);
}

/** 天井の蛍光灯が床を照らす。いくつかは切れかけて明滅する */
export function drawStationLight(x: number, y: number) {
  const h = (Math.floor(x / TILE) * 7 + Math.floor(y / TILE) * 13) % 5;
  const t = state.time;
  const on = h > 1 || Math.sin(t * 17 + x) + Math.sin(t * 2.3 + y) > -0.5;
  const a = on ? 0.16 : 0.04;
  const grad = ctx.createRadialGradient(x, y, 4, x, y, 70);
  grad.addColorStop(0, `rgba(214, 240, 220, ${a})`);
  grad.addColorStop(1, 'rgba(214, 240, 220, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x - 70, y - 70, 140, 140);
}
