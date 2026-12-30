import { TRAIN_LANES } from '../data/bosses.ts';
import { TILE } from './constants.ts';
import { R, crack, disc, frame, g, glow, line, pick, poly, ring, rnd, scatter, speckle, stageLayer, stageLight, text, tiles } from './StageLayer.ts';
import { state } from './state.ts';

/** 廃遊園地。0=広場、1=お化け屋敷、2=ミラーハウス */
const INK = '#17100e';
const RED = '#a8433a';
const CREAM = '#c9b48a';
const GOLD = '#c9963a';
const BULBS = ['#f6c453', '#ef6f5e', '#f3e2b3'];

function bulbs(x: number, y: number, w: number, step = 10) {
  for (let i = 0, k = 0; i <= w; i += step, k++) disc(x + i, y, 2, rnd() < 0.25 ? '#4a3c34' : BULBS[k % 3]);
}

function stripes(x: number, y: number, w: number, h: number, a = RED, b = CREAM, s = 8) {
  for (let i = 0; i < w; i += s) R(x + i, y, Math.min(s, w - i), h, (i / s) % 2 ? b : a);
}

function litter(x: number, y: number, w: number, h: number) {
  scatter(x, y, w, h, 7000, (px, py, i) => {
    switch (i % 4) {
      case 0: crack(px, py); break;
      case 1: disc(px, py, 20, 'rgba(0,0,0,0.15)', 11); break;
      case 2: for (let k = 0; k < 6; k++) R(px + rnd() * 14, py + rnd() * 8, 2, 4, 'rgba(110, 120, 60, 0.35)'); break;
      default:
        g.save(); g.translate(px, py); g.rotate(rnd() * 3);
        R(-6, -3, 12, 6, 'rgba(220, 190, 140, 0.2)'); R(-2, -3, 1, 6, 'rgba(0,0,0,0.3)');
        g.restore();
    }
  });
}

function star(x: number, y: number, r: number, c: string) {
  const p: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r;
    p.push(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  poly(c, ...p);
}

function plaza(x: number, y: number, w: number, h: number) {
  R(x, y, w, h, '#2e2521');
  for (let j = 0; j * 16 < h; j++) {
    for (let i = -1; i * 32 < w; i++) {
      const px = x + i * 32 + (j % 2) * 16;
      R(px + 1, y + j * 16 + 1, 30, 14, rnd() < 0.15 ? '#3a2a25' : (i + j) % 3 ? '#332924' : '#362b26');
    }
  }
  litter(x, y, w, h);
}

function haunted(x: number, y: number, w: number, h: number) {
  for (let j = 0; j * 12 < h; j++) {
    R(x, y + j * 12, w, 12, j % 3 === 0 ? '#261c26' : j % 3 === 1 ? '#221a23' : '#241b22');
    R(x, y + j * 12, w, 1, 'rgba(0,0,0,0.35)');
    for (let i = rnd() * 80; i < w; i += 70 + rnd() * 60) R(x + i, y + j * 12, 1, 12, 'rgba(0,0,0,0.35)');
  }
  // 色あせた赤い絨毯
  R(x + w / 2 - 22, y, 44, h, 'rgba(120, 30, 50, 0.22)');
  R(x + w / 2 - 20, y, 2, h, 'rgba(200, 150, 60, 0.15)');
  R(x + w / 2 + 18, y, 2, h, 'rgba(200, 150, 60, 0.15)');
  // 隅のクモの巣
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    const c = 'rgba(220, 210, 230, 0.16)';
    for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; line(c, 1, cx, cy, cx + Math.cos(a) * 50 * sx, cy + Math.sin(a) * 50 * sy); }
    for (const r of [16, 30, 44]) {
      const p: number[] = [];
      for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; p.push(cx + Math.cos(a) * r * sx, cy + Math.sin(a) * r * sy); }
      line(c, 1, ...p);
    }
  }
  litter(x, y, w, h);
}

function mirrorFloor(x: number, y: number, w: number, h: number) {
  tiles(x, y, w, h, 32, '#2c2a33', '#1f1d25', 'rgba(200, 160, 80, 0.12)');
  for (let i = -h; i < w; i += 120) poly('rgba(200, 220, 255, 0.04)', x + i, y + h, x + i + 30, y + h, x + i + 30 + h, y, x + i + h, y);
  litter(x, y, w, h);
}

const FLOORS = [plaza, haunted, mirrorFloor];

function ferris(x: number, y: number, r: number) {
  line('#5a4a44', 6, x - r * 0.6, y + r * 1.1, x, y, x + r * 0.6, y + r * 1.1);
  ring(x, y, r, '#6e5a50', 4);
  ring(x, y, r * 0.7, '#5a4a44', 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    line('#5a4a44', 2, x, y, px, py);
    if (i === 4 || i === 9) continue; // 落ちたゴンドラ
    R(px - 9, py, 18, 14, INK);
    R(px - 8, py + 1, 16, 12, ['#7a3a34', '#8a6a30', '#4a5a6a'][i % 3]);
    R(px - 5, py + 3, 10, 4, '#2a2226');
  }
  disc(x, y, 10, '#8a6a30');
}

function coaster(x: number, y: number, w: number, amp: number) {
  const at = (i: number) => y + Math.sin(i / 160) * amp + Math.sin(i / 70) * amp * 0.25;
  for (let i = 0; i < w; i += 40) R(x + i, at(i), 4, amp * 1.4 + y - at(i), '#3a302c');
  for (let i = 0; i < w; i += 10) R(x + i, at(i) - 6, 3, 12, '#4a3c34');
  for (const o of [-5, 5]) {
    const p: number[] = [];
    for (let i = 0; i <= w; i += 10) p.push(x + i, at(i) + o);
    line('#7a3a34', 3, ...p);
  }
}

function tent(x: number, y: number) {
  stripes(x - 30, y, 60, 30, '#6a3330', '#7d705a', 10);
  for (let i = 0; i < 6; i++) poly(i % 2 ? '#7d705a' : '#6a3330', x, y - 34, x - 36 + i * 12, y, x - 24 + i * 12, y);
  R(x - 8, y + 12, 16, 18, '#1e1816');
}

const layer = stageLayer({
  rim: '#c9963a',
  edge: INK,
  yard(x, y, w, h) {
    R(x, y, w, h, '#2b2622');
    speckle(x, y, w, h, 300);
    for (let i = 0; i < 200; i++) disc(x + rnd() * w, y + rnd() * h, 20 + rnd() * 30, 'rgba(70, 80, 45, 0.18)', 12 + rnd() * 14);
    for (let cy = y + 150; cy < y + h; cy += 420) coaster(x, cy, w, 60);
    let k = 0;
    for (let cy = y + 330; cy < y + h; cy += 420) {
      for (let cx = x + 120 + (k % 2) * 150; cx < x + w; cx += 340) {
        if (k++ % 2) ferris(cx, cy - 40, 90); else tent(cx, cy);
      }
    }
    const b = state.bossArena;
    if (b) {
      // ボス階ではアリーナの両脇に見せる
      R(b.x - 260, b.y - 100, b.w + 520, b.h + 200, '#2b2622');
      ferris(b.x - 150, b.y + 130, 95);
      coaster(b.x + b.w + 40, b.y + 120, 400, 50);
      tent(b.x + b.w + 110, b.y + b.h - 60);
      tent(b.x - 110, b.y + b.h - 40);
    }
    for (let i = 0; i < 120; i++) {
      const px = x + rnd() * w, py = y + rnd() * h;
      if (b && Math.abs(py - b.y - b.h / 2) < b.h / 2 + 100) continue;
      disc(px + 4, py + 6, 14, 'rgba(0,0,0,0.3)');
      disc(px, py, 14, '#343d2a');
      disc(px - 4, py - 4, 8, '#3e4a30');
    }
  },
  corridor(x, y, tx, ty) {
    R(x, y, TILE, TILE, '#2a231f');
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) R(x + i * 16 + 1, y + j * 16 + 1, 14, 14, (tx + ty + i + j) % 2 ? '#332a25' : '#302722');
  },
  floor(a, x, y, w, h) {
    FLOORS[a.kind](x, y, w, h);
    if (a.kind === 0) {
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * 0.36;
      ring(cx, cy, r, 'rgba(201, 150, 58, 0.18)', 4);
      ring(cx, cy, r - 10, 'rgba(168, 67, 58, 0.22)', 6);
      star(cx, cy, r * 0.6, 'rgba(201, 150, 58, 0.1)');
    }
  },
  lobby(x, y, w, h) {
    plaza(x, y, w, h);
    R(x + w / 2 - 24, y, 48, h, 'rgba(150, 40, 40, 0.3)');
  },
  bossKinds: () => [0, 0],
  arena(b, major) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (major) {
      const lh = b.h / TRAIN_LANES;
      for (let i = 0; i < TRAIN_LANES; i++) {
        const ly = b.y + i * lh;
        R(b.x, ly, b.w, lh, i % 2 ? '#33251f' : '#2b201c');
        for (let px = b.x; px < b.x + b.w; px += 48) R(px + (i % 2) * 24, ly, 1, lh, 'rgba(0,0,0,0.25)');
        if (i > 0) R(b.x, ly - 1.5, b.w, 3, 'rgba(201, 150, 58, 0.3)');
        for (let px = b.x + 64; px < b.x + b.w; px += 128) star(px, ly + lh / 2, 12, 'rgba(201, 150, 58, 0.12)');
      }
      ring(cx, cy, 200, 'rgba(168, 67, 58, 0.2)', 8);
    } else {
      R(b.x, b.y, b.w, b.h, '#2a1f1c');
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? 'rgba(168, 67, 58, 0.16)' : 'rgba(201, 180, 138, 0.06)';
        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, 400, (i * Math.PI) / 8, ((i + 1) * Math.PI) / 8);
        g.fill();
      }
      ring(cx, cy, 160, 'rgba(201, 150, 58, 0.3)', 6);
      ring(cx, cy, 150, 'rgba(168, 67, 58, 0.3)', 4);
      star(cx, cy, 70, 'rgba(201, 150, 58, 0.12)');
      litter(b.x, b.y, b.w, b.h);
    }
  },
  block(a, x, y, w, h) {
    const cx = x + w / 2, cy = y + h / 2;
    if (a.kind === 1) {
      // 古い木の仕切り
      R(x, y, w, h, INK);
      R(x + 2, y + 2, w - 4, h - 4, '#4a3540');
      R(x + 2, y + 2, w - 4, 4, '#6a4d5c');
      if (w >= h) for (let i = 10; i < w; i += 10) R(x + i, y + 6, 1, h - 8, '#2e2029');
      else for (let j = 12; j < h; j += 10) R(x + 2, y + j, w - 4, 1, '#2e2029');
      glow(cx, cy, 22, '#a78bfa', 0.3);
      R(cx - 3, cy - 4, 6, 9, '#d6cfc0');
      disc(cx, cy - 7, 3, '#c4b5fd', 4);
      return;
    }
    if (a.kind === 2) {
      // 鏡の柱
      R(x + 2, y, w - 4, h, INK);
      R(x + 3, y + 1, w - 6, h - 2, GOLD);
      R(x + 6, y + 4, w - 12, h - 8, '#6f8496');
      poly('rgba(255,255,255,0.35)', x + 8, y + h - 8, x + 8, y + h - 14, x + 18, y + 6, x + 23, y + 6);
      if (rnd() < 0.4) line('#2a3440', 1, x + 10, y + 8, cx, cy, cx + 6, cy + 8);
      return;
    }
    if (w > 32 || h > 32) {
      // 止まった噴水
      R(x, y, w, h, INK);
      R(x + 2, y + 2, w - 4, h - 4, '#8a8070');
      R(x + 6, y + 6, w - 12, h - 12, '#2f5560');
      ring(cx, cy, 9, 'rgba(200, 230, 240, 0.3)', 1.5);
      disc(cx, cy, 5, '#a89e8c');
      disc(cx, cy - 1, 2.5, '#cfe8ee');
      return;
    }
    // 花壇
    disc(cx, cy, 15, INK);
    disc(cx, cy, 13.5, '#8a8070');
    disc(cx, cy, 10.5, '#3d4a2a');
    for (let i = 0; i < 7; i++) disc(cx + Math.cos(i * 2.4) * (i ? 6.5 : 0), cy + Math.sin(i * 2.4) * (i ? 6.5 : 0), 2.8, pick(['#d9534a', '#e8b84a', '#e8dcc0']));
  },
  wall(x, y, face) {
    R(x, y, TILE, TILE, '#4a3a34');
    if (face) {
      R(x, y, TILE, 3, '#8a7060');
      R(x, y + 3, TILE, 26, '#3a2c28');
      R(x, y + 29, TILE, 3, INK);
    } else {
      R(x + 3, y + 3, TILE - 6, TILE - 6, '#54433b');
    }
  },
  decor(a, x, y, n) {
    const w = n * TILE;
    const mid = n >= 3 ? Math.floor(n / 2) - 1 : -9;
    const sign = (label: string, bg: string, fg: string) => {
      const sx = x + mid * TILE;
      R(sx + 2, y + 5, 60, 21, INK);
      R(sx + 4, y + 7, 56, 17, bg);
      bulbs(sx + 6, y + 5, 52, 8.6);
      text(label, sx + 32, y + 16, 11, fg);
    };
    if (a.kind === 0) {
      stripes(x, y + 3, w, 8);
      for (let i = 0; i < w; i += 8) disc(x + i + 4, y + 11, 4, (i / 8) % 2 ? CREAM : RED);
      bulbs(x + 5, y + 20, w - 10);
      if (mid >= 0) sign(state.bossArena ? 'SHOW' : 'PARK', '#5a1f1c', '#f6d58a');
    } else if (a.kind === 1) {
      R(x, y + 3, w, 26, '#2c2030');
      for (let i = 0; i < n; i++) {
        const px = x + i * TILE;
        if (i === mid) { sign('HORROR', '#1a1020', '#c4b5fd'); i++; continue; }
        if (i % 2) {
          R(px + 8, y + 6, 16, 18, '#7a6030');
          R(px + 10, y + 8, 12, 14, '#1a1420');
          disc(px + 16, y + 14, 4, '#8a8494');
          R(px + 14, y + 13, 1.5, 1.5, '#ef4444'); R(px + 17, y + 13, 1.5, 1.5, '#ef4444');
        } else {
          glow(px + 16, y + 14, 16, '#a78bfa', 0.35);
          R(px + 14, y + 14, 4, 8, '#cfc6b4');
          disc(px + 16, y + 11, 2.5, '#c4b5fd', 3.5);
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const px = x + i * TILE;
        if (i === mid) { sign('MIRROR', '#2a3440', '#e0f2fe'); i++; continue; }
        R(px + 3, y + 4, 26, 24, GOLD);
        R(px + 5, y + 6, 22, 20, '#5f7486');
        poly('rgba(255,255,255,0.25)', px + 7, y + 24, px + 7, y + 18, px + 19, y + 8, px + 25, y + 8);
        if (rnd() < 0.3) line('#26303a', 1, px + 16, y + 15, px + 8, y + 8, px + 16, y + 15, px + 25, y + 12, px + 16, y + 15, px + 14, y + 25);
        frame(px + 3, y + 4, 26, 24, INK, 1);
      }
    }
  },
});

export const drawPark = layer;

/** 色あせた電飾の明かり */
export function drawParkLight(x: number, y: number) {
  const h = (Math.floor(x / TILE) * 7 + Math.floor(y / TILE) * 13) % 4;
  const t = state.time;
  const on = h > 0 || Math.sin(t * 13 + x) + Math.sin(t * 1.9 + y) > -0.7;
  stageLight(x, y, 75, h === 2 ? '240, 120, 90' : '250, 190, 90', on ? 0.17 : 0.05);
}
