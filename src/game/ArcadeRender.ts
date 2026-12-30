import { PIXEL_GRID, PRIZE_GRID } from '../data/bosses.ts';
import { MAP_H, MAP_W, TILE, TILE_VOID, TILE_WALL } from './constants.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

/**
 * 廃ゲームセンターの床・壁・外周。階ごとに1枚の絵へ焼き付けて使い回す。
 * 見た目だけの処理で、当たり判定は変えない。
 */

type Kind = 'video' | 'medal' | 'prize';
interface Area { x: number; y: number; w: number; h: number; zone: number; kind: Kind }

const KINDS: Kind[] = ['video', 'medal', 'prize'];
const MARGIN = 16;
const FONT = 'DotGothic16, monospace';
const INK = '#120c1c';
const NEON: Record<Kind, string> = { video: '#c084fc', medal: '#f0abfc', prize: '#f472b6' };
const LABEL: Record<Kind, string> = { video: 'VIDEO', medal: 'MEDAL', prize: 'PRIZE' };
const SCREENS = ['#38bdf8', '#a78bfa', '#f472b6', '#34d399', '#fbbf24'];
const PLUSH = ['#f9a8d4', '#fde68a', '#a5f3fc', '#c4b5fd', '#bbf7d0'];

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
const ring = (x: number, y: number, r: number, c: string, lw = 2) => {
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
};
const text = (s: string, x: number, y: number, size: number, c: string) => {
  g.fillStyle = c;
  g.font = `bold ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x, y);
};
const glow = (x: number, y: number, r: number, c: string, a: number) => {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, c);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = a;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
};

/** ドット絵。# の所を塗る */
function pixels(rows: string[], x: number, y: number, s: number, c: string) {
  g.fillStyle = c;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(x + i * s, y + j * s, s, s);
  });
}
const INVADER = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];

// ---------- 床 ----------

/** 宇宙柄のカーペット */
function cosmicCarpet(x: number, y: number, w: number, h: number) {
  R(x, y, w, h, '#1c1530');
  const cols = ['rgba(192, 132, 252, 0.22)', 'rgba(244, 114, 182, 0.2)', 'rgba(56, 189, 248, 0.18)', 'rgba(250, 204, 21, 0.14)'];
  for (let j = 0; j * 40 < h + 40; j++) {
    for (let i = 0; i * 40 < w + 40; i++) {
      const px = x + i * 40 + (j % 2) * 20 + 10;
      const py = y + j * 40 + 12;
      const c = cols[(i + j * 3) % 4];
      g.strokeStyle = c;
      g.lineWidth = 2;
      g.beginPath();
      switch ((i * 7 + j * 5) % 4) {
        case 0: g.moveTo(px, py - 7); g.lineTo(px + 7, py + 5); g.lineTo(px - 7, py + 5); g.closePath(); break;
        case 1: g.arc(px, py, 5, 0, Math.PI * 2); g.moveTo(px + 10, py); g.ellipse(px, py, 10, 3, -0.4, 0, Math.PI * 2); break;
        case 2: g.moveTo(px - 9, py); g.lineTo(px - 4, py - 5); g.lineTo(px, py + 3); g.lineTo(px + 5, py - 5); g.lineTo(px + 9, py); break;
        default: g.moveTo(px - 6, py); g.lineTo(px + 6, py); g.moveTo(px, py - 6); g.lineTo(px, py + 6);
      }
      g.stroke();
      R(px + 14, py + 14, 2, 2, cols[(i + j) % 4]);
    }
  }
}

/** ひし形柄のカーペット */
function medalCarpet(x: number, y: number, w: number, h: number) {
  R(x, y, w, h, '#26152a');
  g.strokeStyle = 'rgba(217, 160, 70, 0.13)';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = -h; i < w + h; i += 32) {
    g.moveTo(x + i, y); g.lineTo(x + i + h, y + h);
    g.moveTo(x + i, y); g.lineTo(x + i - h, y + h);
  }
  g.stroke();
  for (let j = 0; j * 32 < h; j++) for (let i = 0; i * 32 < w; i++) disc(x + i * 32 + 16, y + j * 32 + 16, 3, 'rgba(240, 171, 252, 0.14)');
}

/** 市松模様の床 */
function prizeTiles(x: number, y: number, w: number, h: number) {
  for (let j = 0; j * 32 < h; j++) {
    for (let i = 0; i * 32 < w; i++) {
      R(x + i * 32, y + j * 32, 32, 32, (i + j) % 2 ? '#2c1b36' : '#24172d');
      if ((i + j) % 2 && (i * 3 + j) % 5 === 0) pixels(HEART, x + i * 32 + 9, y + j * 32 + 10, 2, 'rgba(244, 114, 182, 0.16)');
    }
  }
}

/** 床の散らかり具合。敵や罠、落ちているSCと紛れない濃さに抑える */
function litter(kind: Kind, x: number, y: number, w: number, h: number) {
  const n = Math.floor((w * h) / 8000);
  for (let i = 0; i < n; i++) {
    const px = x + 16 + rnd() * (w - 48);
    const py = y + 16 + rnd() * (h - 32);
    const k = i % 4;
    if (k === 0) {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(px, py, 20 + rnd() * 10, 11, 0, 0, Math.PI * 2);
      g.fill();
    } else if (k === 1) {
      // 床を這うケーブル
      g.strokeStyle = 'rgba(8, 5, 14, 0.5)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(px - 20, py);
      g.bezierCurveTo(px - 5, py - 16, px + 5, py + 16, px + 24, py + 2);
      g.stroke();
    } else if (kind === 'medal') {
      for (let j = 0; j < 6; j++) disc(px + rnd() * 22, py + rnd() * 14, 2, 'rgba(200, 160, 80, 0.22)');
    } else if (kind === 'prize') {
      for (let j = 0; j < 3; j++) {
        g.fillStyle = 'rgba(230, 200, 240, 0.16)';
        g.beginPath();
        g.arc(px + j * 8, py + (j % 2) * 5, 3.5, 0, Math.PI);
        g.fill();
      }
    } else {
      // 落ちたチラシ
      g.save();
      g.translate(px, py);
      g.rotate(rnd() * 3);
      R(-6, -8, 12, 16, 'rgba(220, 210, 230, 0.16)');
      R(-4, -6, 8, 6, 'rgba(192, 132, 252, 0.2)');
      R(-4, 2, 8, 1, 'rgba(0,0,0,0.3)');
      R(-4, 4, 6, 1, 'rgba(0,0,0,0.3)');
      g.restore();
    }
  }
}

function carpet(kind: Kind, x: number, y: number, w: number, h: number) {
  if (kind === 'video') cosmicCarpet(x, y, w, h);
  else if (kind === 'medal') medalCarpet(x, y, w, h);
  else prizeTiles(x, y, w, h);
}

function paintArea(a: Area) {
  const x = a.x * TILE, y = a.y * TILE, w = a.w * TILE, h = a.h * TILE;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  carpet(a.kind, x, y, w, h);
  litter(a.kind, x, y, w, h);
  g.globalAlpha = 0.16;
  g.strokeStyle = NEON[a.kind];
  g.lineWidth = 2;
  g.strokeRect(x + 14, y + 14, w - 28, h - 28);
  g.globalAlpha = 1;
  g.restore();
}

function paintBossFloor() {
  const b = state.bossArena!;
  const major = state.floor % 10 === 0;
  const cx = b.x + b.w / 2;
  g.save();
  g.beginPath();
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (open(x, y) && y * TILE >= b.y + b.h) g.rect(x * TILE, y * TILE, TILE, TILE);
  g.clip();
  const below = MAP_H * TILE - b.y - b.h;
  carpet(major ? 'video' : 'prize', b.x, b.y + b.h, b.w, below);
  litter('video', cx - 128, b.y + b.h + 128, 256, 200);
  for (let i = 0; i < 4; i++) {
    const ay = b.y + b.h + 24 + i * 36;
    g.strokeStyle = 'rgba(232, 121, 249, 0.3)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx - 10, ay + 6); g.lineTo(cx, ay - 4); g.lineTo(cx + 10, ay + 6);
    g.stroke();
  }
  g.restore();

  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  const [cols, rows] = major ? PIXEL_GRID : PRIZE_GRID;
  const w = b.w / cols, h = b.h / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const px = b.x + i * w, py = b.y + j * h;
      if (major) {
        // 大技と同じ割り付けの、ゲーム画面のマス
        const band = Math.floor((i + j) / 2) % 2;
        R(px, py, w, h, band ? '#1d1534' : '#181228');
        R(px + 2, py + 2, w - 4, h - 4, band ? '#22193d' : '#1c1530');
        R(px + 2, py + 2, w - 4, 2, 'rgba(192, 132, 252, 0.16)');
        R(px + 2, py + 2, 2, h - 4, 'rgba(192, 132, 252, 0.1)');
      } else {
        R(px, py, w, h, (i + j) % 2 ? '#2b1a35' : '#22152c');
        g.strokeStyle = 'rgba(244, 114, 182, 0.2)';
        g.lineWidth = 2;
        g.strokeRect(px + 4, py + 4, w - 8, h - 8);
        pixels(HEART, px + w / 2 - 14, py + h / 2 - 12, 4, 'rgba(244, 114, 182, 0.1)');
      }
    }
  }
  if (major) {
    pixels(INVADER, cx - 88, b.y + b.h / 2 - 64, 16, 'rgba(192, 132, 252, 0.08)');
    text('1UP', b.x + 60, b.y + 20, 14, 'rgba(244, 114, 182, 0.35)');
    text('HI-SCORE 999990', cx + 150, b.y + 20, 14, 'rgba(216, 180, 254, 0.3)');
    text('INSERT COIN', cx, b.y + b.h - 24, 16, 'rgba(216, 180, 254, 0.25)');
    for (let sy = b.y; sy < b.y + b.h; sy += 4) R(b.x, sy, b.w, 1, 'rgba(0,0,0,0.14)');
  } else {
    // 天井を走るクレーンのレールの影
    for (let i = 1; i < cols; i++) R(b.x + i * w - 2, b.y, 4, b.h, 'rgba(0,0,0,0.2)');
    g.strokeStyle = 'rgba(249, 168, 212, 0.35)';
    g.lineWidth = 3;
    g.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
    text('PRIZE OUT', cx, b.y + b.h - 18, 13, 'rgba(249, 168, 212, 0.35)');
  }
  g.restore();
}

// ---------- 筐体 ----------

/** 正面を向いた筐体1台。32×32 に収める */
function cabinet(kind: Kind, x: number, y: number, dead = rnd() < 0.22) {
  R(x + 1, y, 30, 32, INK);
  if (kind === 'video') {
    const c = pick(SCREENS);
    R(x + 2, y + 1, 28, 30, '#3b3350');
    R(x + 2, y + 1, 3, 30, '#6d5a96');
    R(x + 27, y + 1, 3, 30, '#6d5a96');
    R(x + 6, y + 2, 20, 4, dead ? '#4a4458' : c);
    R(x + 6, y + 8, 20, 12, '#0b0a14');
    if (!dead) {
      g.globalAlpha = 0.55;
      R(x + 7, y + 9, 18, 10, c);
      g.globalAlpha = 1;
      R(x + 9, y + 11, 4, 3, '#f8fafc');
      R(x + 18, y + 14, 5, 3, '#fde047');
      R(x + 7, y + 17, 18, 2, 'rgba(0,0,0,0.4)');
    } else {
      R(x + 10, y + 11, 5, 1, '#6b6480');
      R(x + 14, y + 12, 1, 4, '#6b6480');
    }
    R(x + 5, y + 21, 22, 5, '#8b80a6');
    disc(x + 10, y + 23, 2, '#ef4444');
    R(x + 16, y + 22, 3, 2, '#facc15');
    R(x + 21, y + 23, 3, 2, '#38bdf8');
    R(x + 13, y + 27, 6, 3, '#1a1426');
  } else if (kind === 'medal') {
    R(x + 2, y + 1, 28, 30, '#5b2340');
    R(x + 4, y + 2, 24, 5, dead ? '#574a3a' : '#d4a23a');
    for (let i = 0; i < 6; i++) R(x + 5 + i * 4, y + 3.5, 2, 2, dead ? '#3a3040' : i % 2 ? '#fff7d6' : '#f472b6');
    R(x + 5, y + 9, 22, 10, '#f1e7d0');
    if (dead) R(x + 5, y + 9, 22, 10, '#4b4050');
    for (let i = 0; i < 3; i++) {
      R(x + 12 + i * 7.5 - 0.5, y + 9, 1, 10, '#3a2a30');
      R(x + 7 + i * 7.5, y + 12, 4, 4, dead ? '#5e5262' : pick(['#dc2626', '#2563eb', '#16a34a', '#d97706']));
    }
    R(x + 4, y + 21, 24, 7, '#1c1220');
    if (!dead) for (let i = 0; i < 7; i++) R(x + 6 + i * 3, y + 24 + (i % 2), 3, 2, '#c99a3a');
  } else {
    const c = pick(['#db2777', '#9333ea', '#0891b2']);
    R(x + 2, y + 1, 28, 30, dead ? '#4c4258' : c);
    R(x + 5, y + 2, 22, 3, dead ? '#5e546a' : '#fdf2f8');
    R(x + 4, y + 6, 24, 16, '#1d1a30');
    R(x + 15, y + 6, 1, 5, '#a1a1aa');
    R(x + 12, y + 11, 7, 2, '#d4d4d8');
    for (let i = 0; i < 4; i++) disc(x + 8 + i * 5.3, y + 19 - (i % 2) * 2, 3.2, dead ? '#5e546a' : pick(PLUSH));
    R(x + 6, y + 7, 2, 8, 'rgba(255,255,255,0.18)');
    R(x + 6, y + 24, 9, 5, '#1a1426');
    disc(x + 22, y + 26, 2.2, dead ? '#5e546a' : '#fde047');
  }
}

/** エアホッケー台 */
function airHockey(x: number, y: number, w: number, h: number) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  if (h > w) { g.rotate(Math.PI / 2); [w, h] = [h, w]; }
  const l = -w / 2, t = -h / 2;
  R(l, t, w, h, INK);
  R(l + 2, t + 2, w - 4, h - 4, '#5b3fa0');
  R(l + 2, t + 2, w - 4, 2, '#a78bfa');
  R(l + 7, t + 7, w - 14, h - 14, '#7d88a8');
  R(l + 7, t + 7, w - 14, 3, '#98a3c0');
  R(-1, t + 7, 2, h - 14, '#c2416f');
  ring(0, 0, 10, '#c2416f');
  R(l + 4, -10, 5, 20, INK);
  R(-l - 9, -10, 5, 20, INK);
  disc(l + 24, -6, 6, '#be185d');
  disc(l + 24, -6, 3, '#f9a8d4');
  disc(-l - 24, 7, 6, '#1d4ed8');
  disc(-l - 24, 7, 3, '#93c5fd');
  disc(18, -10, 4, '#18181b');
  g.restore();
}

/** 大型のメダルプッシャー */
function pusher(x: number, y: number, w: number, h: number) {
  R(x, y, w, h, INK);
  R(x + 2, y + 2, w - 4, h - 4, '#6b2148');
  R(x + 6, y + 6, w - 12, h - 12, '#1c1224');
  for (let i = 0; i < (w * h) / 70; i++) disc(x + 10 + rnd() * (w - 20), y + 10 + rnd() * (h - 20), 2.5, i % 3 ? '#a67c2e' : '#d4a845');
  const cx = x + w / 2, cy = y + h / 2;
  const r = Math.min(w, h) / 2 - 10;
  disc(cx, cy, r + 2, INK);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = ['#be185d', '#7c3aed', '#d97706', '#0e7490'][i % 4];
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, r, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
    g.fill();
  }
  disc(cx, cy, 6, '#fde68a');
  for (let i = 6; i < w - 6; i += 10) {
    R(x + i, y + 3, 4, 2, (i / 10) % 2 < 1 ? '#f0abfc' : '#fde68a');
    R(x + i, y + h - 5, 4, 2, '#f0abfc');
  }
}

/** 景品交換カウンター */
function counter(x: number, y: number, w: number, h: number) {
  R(x, y, w, h, INK);
  R(x + 2, y + 2, w - 4, h - 4, '#7a3d78');
  R(x + 6, y + 6, w - 12, h - 12, '#2a1d38');
  for (let j = 14; j < h - 10; j += 14) {
    for (let i = 14; i < w - 10; i += 14) {
      if (rnd() < 0.2) continue;
      const c = pick(PLUSH);
      disc(x + i - 4, y + j - 4, 2.5, c);
      disc(x + i + 4, y + j - 4, 2.5, c);
      disc(x + i, y + j, 5.5, c);
      R(x + i - 3, y + j - 1, 1.5, 2, INK);
      R(x + i + 1.5, y + j - 1, 1.5, 2, INK);
    }
  }
  R(x + 2, y + h - 5, w - 4, 2, '#f9a8d4');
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
      const px = x * TILE, py = y * TILE, pw = w * TILE, ph = h * TILE;
      R(px + 3, py + 5, pw, ph, 'rgba(0,0,0,0.4)');
      glow(px + pw / 2, py + ph / 2, Math.max(pw, ph) * 0.7, NEON[a.kind], 0.16);
      if (w > 1 && h > 1) (a.kind === 'video' ? airHockey : a.kind === 'medal' ? pusher : counter)(px, py, pw, ph);
      else for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cabinet(a.kind, px + i * TILE, py + j * TILE);
    }
  }
  return seen;
}

// ---------- 壁 ----------

function paintWall(tx: number, ty: number) {
  const x = tx * TILE, y = ty * TILE;
  const n = open(tx, ty - 1), s = open(tx, ty + 1), w = open(tx - 1, ty), e = open(tx + 1, ty);
  const rim = '#b36ad6';
  if (s) {
    R(x, y, TILE, TILE, '#3a2c4e');
    R(x, y, TILE, 3, '#6e5790');
    R(x, y + 3, TILE, 26, '#2a2038');
    R(x, y + 8, TILE, 2, 'rgba(232, 121, 249, 0.5)');
    R(x, y + 29, TILE, 3, INK);
  } else {
    R(x, y, TILE, TILE, '#3a2c4e');
    R(x + 3, y + 3, TILE - 6, TILE - 6, '#44345c');
  }
  if (n) { R(x, y, TILE, 6, INK); R(x, y + 4, TILE, 2, rim); }
  if (w) { R(x, y, 6, TILE, INK); R(x + 4, y, 2, TILE, rim); }
  if (e) { R(x + TILE - 6, y, 6, TILE, INK); R(x + TILE - 6, y, 2, TILE, rim); }
}

function neonSign(x: number, y: number, label: string, c: string) {
  R(x + 3, y + 5, 58, 21, INK);
  g.strokeStyle = c;
  g.lineWidth = 1.5;
  g.shadowColor = c;
  g.shadowBlur = 8;
  g.strokeRect(x + 5.5, y + 7.5, 53, 16);
  text(label, x + 32, y + 16, 12, c);
  g.shadowBlur = 0;
  text(label, x + 32, y + 16, 12, 'rgba(255,255,255,0.45)');
}

function poster(x: number, y: number) {
  R(x + 7, y + 6, 18, 20, INK);
  R(x + 8, y + 7, 16, 18, '#8d84a0');
  R(x + 9, y + 8, 14, 11, pick(['#7e3a6a', '#4c3d8a', '#2f5f7a', '#8a5a2a']));
  pixels(['#.#.#', '.###.', '##.##', '#####'], x + 11, y + 10, 2, 'rgba(255,255,255,0.4)');
  R(x + 10, y + 21, 11, 2, '#4a4258');
}

/** 奥の壁に筐体を並べ、真ん中寄りにネオン看板を掛ける */
function paintWallDecor(a: Area, label: string) {
  const ok = (tx: number, ty: number) =>
    state.map[ty]?.[tx] === TILE_WALL && state.zoneMap[ty][tx] === -1 && open(tx, ty + 1) && state.zoneMap[ty + 1][tx] === a.zone &&
    !open(tx, ty - 1) && !open(tx - 1, ty) && !open(tx + 1, ty);
  for (let ty = a.y - 1; ty < a.y + a.h; ty++) {
    for (let tx = a.x; tx < a.x + a.w; tx++) {
      if (!ok(tx, ty)) continue;
      let n = 0;
      while (tx + n < a.x + a.w && ok(tx + n, ty)) n++;
      const sign = n >= 3 ? Math.floor(n / 2) - 1 : -9;
      for (let i = 0; i < n; i++) {
        const px = (tx + i) * TILE, py = ty * TILE;
        if (i === sign) { neonSign(px, py, label, NEON[a.kind]); i++; continue; }
        if (rnd() < 0.2) poster(px, py);
        else {
          cabinet(a.kind, px, py);
          glow(px + 16, py + 36, 26, NEON[a.kind], 0.14);
        }
      }
      tx += n;
    }
  }
}

// ---------- 外周 ----------

/** 部屋の外は、撤去された筐体が積まれた倉庫 */
function paintBackyard() {
  const x0 = -MARGIN * TILE, y0 = -MARGIN * TILE;
  const W = (MAP_W + MARGIN * 2) * TILE, H = (MAP_H + MARGIN * 2) * TILE;
  R(x0, y0, W, H, '#2e2638');
  for (let i = 0; i < (W * H) / 400; i++) R(x0 + rnd() * W, y0 + rnd() * H, 3, 2, i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.2)');
  for (let y = y0; y < y0 + H; y += 96) R(x0, y, W, 2, 'rgba(0,0,0,0.18)');
  for (let x = x0; x < x0 + W; x += 96) R(x, y0, 2, H, 'rgba(0,0,0,0.18)');
  for (let y = y0 + 20; y < y0 + H; y += 80) {
    for (let x = x0 + rnd() * 60; x < x0 + W; x += 90 + rnd() * 120) {
      const r = rnd();
      const px = Math.floor(x), py = Math.floor(y + rnd() * 20);
      if (r < 0.4) {
        const n = 1 + Math.floor(rnd() * 3);
        const kind = pick(KINDS);
        for (let i = 0; i < n; i++) cabinet(kind, px + i * 32, py, rnd() < 0.85);
        R(px, py, n * 32, 32, 'rgba(30, 22, 40, 0.45)');
      } else if (r < 0.6) {
        // シートをかぶせた筐体
        R(px + 3, py + 5, 44, 34, 'rgba(0,0,0,0.35)');
        R(px, py, 44, 34, '#4a4a5e');
        R(px, py, 44, 8, '#5a5a70');
        for (let i = 8; i < 44; i += 10) R(px + i, py + 8, 2, 26, '#3c3c4e');
      } else if (r < 0.8) {
        for (let i = 0; i < 3; i++) {
          R(px + i * 18, py + (i % 2) * 6, 16, 16, '#5a4636');
          R(px + i * 18 + 7, py + (i % 2) * 6, 3, 16, '#6e5a46');
        }
      } else {
        g.strokeStyle = 'rgba(10, 8, 16, 0.6)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(px, py + 10);
        g.bezierCurveTo(px + 30, py - 20, px + 40, py + 50, px + 80, py + 14);
        g.stroke();
      }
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
  paintBackyard();

  const b = state.bossArena;
  const areas: Area[] = [];
  if (b) {
    paintBossFloor();
    const major = state.floor % 10 === 0;
    const top = (b.y + b.h) / TILE + 1;
    areas.push({ x: b.x / TILE, y: b.y / TILE, w: b.w / TILE, h: b.h / TILE, zone: 2, kind: major ? 'video' : 'prize' });
    areas.push({ x: 0, y: top, w: MAP_W, h: MAP_H - top, zone: 0, kind: major ? 'video' : 'prize' });
  } else {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (!open(x, y) || state.zoneMap[y][x] < state.rooms.length) continue;
        const px = x * TILE, py = y * TILE;
        R(px, py, TILE, TILE, '#1a1524');
        R(px, py, TILE, 1, 'rgba(0,0,0,0.3)');
        R(px, py, 1, TILE, 'rgba(0,0,0,0.3)');
        R(px + 14, py + 14, 4, 4, 'rgba(192, 132, 252, 0.25)');
      }
    }
    for (const r of state.rooms) {
      const a: Area = { x: r.x, y: r.y, w: r.w, h: r.h, zone: r.id, kind: KINDS[r.floorStyle % 3] };
      areas.push(a);
      paintArea(a);
    }
  }

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (open(x, y) && !open(x, y - 1) && state.zoneMap[y - 1]?.[x] !== state.zoneMap[y][x]) R(x * TILE, y * TILE, TILE, 6, 'rgba(0,0,0,0.3)');
    }
  }

  const blocks = new Set<number>();
  for (const a of b ? areas.slice(0, 1) : areas) for (const k of paintObstacles(a)) blocks.add(k);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) if (state.map[y][x] === TILE_WALL && !blocks.has(y * MAP_W + x)) paintWall(x, y);
  }
  areas.forEach((a, i) => paintWallDecor(a, b ? (i === 0 ? 'BOSS' : 'READY') : LABEL[a.kind]));
}

/** 焼き付けた絵をまとめて写す。未探索のマスはこの上から霧で覆う */
export function drawArcade() {
  if (builtFor !== state.map || !layer) build();
  ctx.drawImage(layer!, -MARGIN * TILE, -MARGIN * TILE);
}

/** ネオンの照り返し。いくつかは切れかけて明滅する */
export function drawArcadeLight(x: number, y: number) {
  const h = (Math.floor(x / TILE) * 7 + Math.floor(y / TILE) * 13) % 5;
  const t = state.time;
  const on = h > 1 || Math.sin(t * 15 + x) + Math.sin(t * 2.1 + y) > -0.6;
  const rgb = h % 2 ? '244, 114, 182' : '168, 85, 247';
  const a = on ? 0.2 + Math.sin(t * 2 + x) * 0.03 : 0.05;
  const grad = ctx.createRadialGradient(x, y, 4, x, y, 80);
  grad.addColorStop(0, `rgba(${rgb}, ${a})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(x - 80, y - 80, 160, 160);
}
