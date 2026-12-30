import { WASH_STRIPS } from '../data/bosses.ts';
import { TILE } from './constants.ts';
import { R, crack, disc, frame, g, glow, line, pick, poly, ring, rnd, scatter, speckle, stageLayer, stageLight, text, tiles } from './StageLayer.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

/** 廃水族館。0=水槽ギャラリー、1=水中トンネル、2=バックヤード */
const INK = '#08121a';
const CORAL = ['#c2607a', '#c98a4b', '#8f6fc0', '#3f9f8f'];

/** 機械の魚が泳ぐ水槽。座標はピクセル */
interface Tank { x: number; y: number; w: number; h: number; zone: number; n: number }
let tanks: Tank[] = [];

function fish(x: number, y: number, s: number, dir: number, c: string) {
  disc(x, y, 7 * s, c, 3.6 * s);
  poly(c, x - dir * 5 * s, y, x - dir * 11 * s, y - 4 * s, x - dir * 11 * s, y + 4 * s);
}

/** 水面の揺らぎ */
function caustics(x: number, y: number, w: number, h: number, a = 0.07) {
  g.strokeStyle = `rgba(125, 220, 230, ${a})`;
  g.lineWidth = 1.5;
  g.beginPath();
  for (let j = 0; j < h + 24; j += 24) {
    for (let i = 0; i < w + 28; i += 28) {
      const cx = x + i + rnd() * 10, cy = y + j + rnd() * 10, r = 9 + rnd() * 6;
      g.moveTo(cx + r, cy);
      g.quadraticCurveTo(cx + r, cy + r, cx, cy + r * 0.8);
      g.quadraticCurveTo(cx - r, cy + r, cx - r, cy);
      g.quadraticCurveTo(cx - r * 0.8, cy - r, cx, cy - r * 0.8);
      g.quadraticCurveTo(cx + r, cy - r, cx + r, cy);
    }
  }
  g.stroke();
}

function grime(x: number, y: number, w: number, h: number) {
  scatter(x, y, w, h, 7000, (px, py, i) => {
    switch (i % 4) {
      case 0: disc(px, py, 18 + rnd() * 10, 'rgba(80, 160, 190, 0.1)', 8); R(px - 8, py - 2, 10, 1, 'rgba(180, 230, 240, 0.14)'); break;
      case 1: crack(px, py); break;
      case 2: for (let k = 0; k < 6; k++) disc(px + rnd() * 16, py + rnd() * 10, 3, 'rgba(60, 120, 80, 0.18)'); break;
      default: for (let k = 0; k < 4; k++) poly('rgba(180, 220, 230, 0.18)', px + k * 5, py + (k % 2) * 5, px + k * 5 + 5, py + 2 + (k % 2) * 5, px + k * 5 + 1, py + 5 + (k % 2) * 5);
    }
  });
}

function weed(x: number, y: number, h: number, c = '#2f7d5b') {
  g.strokeStyle = c;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x, y);
  g.bezierCurveTo(x - 5, y - h * 0.3, x + 5, y - h * 0.6, x, y - h);
  g.stroke();
}

function coral(x: number, y: number, c: string) {
  line(c, 2.5, x, y, x, y - 12);
  line(c, 2, x, y - 4, x - 5, y - 9, x - 5, y - 13);
  line(c, 2, x, y - 6, x + 5, y - 10, x + 6, y - 14);
}

function water(x: number, y: number, w: number, h: number) {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#1d6f8f');
  grad.addColorStop(1, '#0f3550');
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
}

function gallery(x: number, y: number, w: number, h: number) {
  tiles(x, y, w, h, 32, '#16263a', '#142233');
  caustics(x, y, w, h);
  grime(x, y, w, h);
}

function tunnel(x: number, y: number, w: number, h: number) {
  R(x, y, w, h, '#122a33');
  caustics(x, y, w, h, 0.11);
  const horiz = w >= h;
  const len = horiz ? w : h, side = horiz ? h : w;
  g.save();
  g.translate(x, y);
  if (!horiz) { g.translate(w, 0); g.rotate(Math.PI / 2); }
  // 動く歩道の跡
  R(0, side / 2 - 28, len, 56, 'rgba(0,0,0,0.22)');
  for (let i = 0; i < len; i += 8) R(i, side / 2 - 26, 1, 52, 'rgba(255,255,255,0.04)');
  R(0, side / 2 - 29, len, 2, 'rgba(94, 234, 212, 0.2)');
  R(0, side / 2 + 27, len, 2, 'rgba(94, 234, 212, 0.2)');
  // アーチの骨組みの影
  for (let i = 48; i < len; i += 96) {
    g.strokeStyle = 'rgba(160, 220, 230, 0.1)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(i, 0);
    g.quadraticCurveTo(i + 30, side / 2, i, side);
    g.stroke();
  }
  g.restore();
  grime(x, y, w, h);
}

function backyard(x: number, y: number, w: number, h: number) {
  tiles(x, y, w, h, 64, '#222a2e', '#1f272b', 'rgba(0,0,0,0.3)');
  speckle(x, y, w, h, 200);
  // 排水溝
  const gy = y + h - 44;
  R(x, gy, w, 12, '#11171a');
  for (let i = 2; i < w; i += 6) R(x + i, gy + 1, 3, 10, '#3a454a');
  grime(x, y, w, h);
  scatter(x, y, w, h, 20000, (px, py) => {
    g.strokeStyle = 'rgba(50, 110, 160, 0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(px, py, 10, 0, 5.5);
    g.arc(px, py, 6, 5.5, 0, true);
    g.stroke();
  });
}

const FLOORS = [gallery, tunnel, backyard];

function rock(x: number, y: number, w: number, h: number) {
  R(x + 1, y + 1, w - 2, h - 2, INK);
  R(x + 2, y + 2, w - 4, h - 4, '#3d4a52');
  for (let i = 0; i < w; i += 16) for (let j = 0; j < h; j += 16) {
    disc(x + i + 9, y + j + 9, 7, (i + j) % 32 ? '#4b5a62' : '#55656d', 6);
  }
  for (let i = 0; i < (w * h) / 400; i++) {
    const px = x + 8 + rnd() * (w - 16), py = y + 18 + rnd() * (h - 22);
    if (i % 2) coral(px, py, pick(CORAL)); else weed(px, py, 12);
  }
}

/** 壁一面の水槽 */
function tankWall(x: number, y: number, n: number, zone: number) {
  const w = n * TILE;
  R(x, y + 2, w, 28, INK);
  water(x + 2, y + 4, w - 4, 23);
  R(x + 2, y + 23, w - 4, 4, '#8a7a58');
  for (let i = 10; i < w - 8; i += 18 + rnd() * 20) {
    if (rnd() < 0.5) weed(x + i, y + 25, 10 + rnd() * 8); else coral(x + i, y + 25, pick(CORAL));
  }
  for (let i = 64; i < w - 8; i += 64) R(x + i - 1, y + 4, 2, 23, 'rgba(8, 18, 26, 0.6)');
  for (let i = 12; i < w - 20; i += 90) poly('rgba(255,255,255,0.1)', x + i, y + 4, x + i + 8, y + 4, x + i - 2, y + 27, x + i - 10, y + 27);
  if (rnd() < 0.5) crack(x + 6 + rnd() * Math.max(1, w - 40), y + 10, 'rgba(230, 250, 255, 0.5)');
  const grad = g.createLinearGradient(0, y + 32, 0, y + 80);
  grad.addColorStop(0, 'rgba(56, 189, 220, 0.2)');
  grad.addColorStop(1, 'rgba(56, 189, 220, 0)');
  g.fillStyle = grad;
  g.fillRect(x, y + 32, w, 48);
  tanks.push({ x: x + 10, y: y + 9, w: w - 20, h: 10, zone, n: Math.max(1, Math.floor(n * 0.8)) });
}

const layer = stageLayer({
  rim: '#5aa9b8',
  edge: INK,
  yard(x, y, w, h) {
    // 部屋の外は大水槽の中
    tanks = [];
    // 未探索の霧と見分けられるよう、深い水底の暗さにする
    R(x, y, w, h, '#06121a');
    for (let i = 0; i < 60; i++) glow(x + rnd() * w, y + rnd() * h, 160, '#14566a', 0.3);
    speckle(x, y, w, h, 500);
    for (let i = 0; i < 260; i++) {
      const px = x + rnd() * w, py = y + rnd() * h;
      const r = rnd();
      if (r < 0.3) {
        disc(px, py, 20 + rnd() * 16, '#0f242c', 12 + rnd() * 8);
        for (let k = 0; k < 4; k++) weed(px - 12 + k * 8, py, 20 + rnd() * 20, '#16402f');
      } else if (r < 0.5) {
        disc(px, py, 14, '#0f242c', 8);
        g.globalAlpha = 0.45;
        coral(px - 5, py, pick(CORAL)); coral(px + 6, py + 2, pick(CORAL));
        g.globalAlpha = 1;
      } else {
        const dir = rnd() < 0.5 ? 1 : -1;
        for (let k = 0; k < 6; k++) fish(px + rnd() * 50, py + rnd() * 30, 0.8, dir, 'rgba(120, 190, 210, 0.16)');
      }
    }
    for (let i = 0; i < 14; i++) {
      // 大きな魚の影
      const px = x + rnd() * w, py = y + rnd() * h;
      fish(px, py, 6, 1, 'rgba(60, 130, 150, 0.12)');
      poly('rgba(60, 130, 150, 0.12)', px - 8, py - 18, px + 10, py - 18, px - 10, py - 38);
    }
  },
  corridor(x, y, tx, ty) {
    R(x, y, TILE, TILE, '#121c26');
    R(x, y, TILE, 1, 'rgba(0,0,0,0.3)');
    R(x, y, 1, TILE, 'rgba(0,0,0,0.3)');
    if ((tx + ty) % 2 === 0) fish(x + 16, y + 16, 0.8, 1, 'rgba(94, 234, 212, 0.16)');
  },
  floor(a, x, y, w, h) { FLOORS[a.kind](x, y, w, h); },
  lobby(x, y, w, h, major) { (major ? gallery : backyard)(x, y, w, h); },
  bossKinds: major => (major ? [0, 0] : [2, 2]),
  arena(b, major) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (major) {
      R(b.x, b.y, b.w, b.h, '#13283a');
      speckle(b.x, b.y, b.w, b.h, 150);
      caustics(b.x, b.y, b.w, b.h, 0.09);
      for (let r = 60; r < 260; r += 60) ring(cx, cy, r, 'rgba(125, 211, 252, 0.08)', 3);
      for (let i = 0; i < 8; i++) {
        g.save();
        g.translate(cx, cy);
        g.rotate((i * Math.PI) / 4);
        g.strokeStyle = 'rgba(190, 60, 110, 0.12)';
        g.lineWidth = 12;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(30, 0);
        g.bezierCurveTo(90, -40, 120, 40, 170, 0);
        g.stroke();
        g.restore();
      }
      text('大水槽', cx, b.y + b.h - 26, 18, 'rgba(186, 230, 253, 0.22)');
    } else {
      const sh = b.h / WASH_STRIPS;
      tiles(b.x, b.y, b.w, b.h, 16, '#1b3038', '#192c34', 'rgba(0,0,0,0.18)');
      for (let i = 0; i < WASH_STRIPS; i++) {
        const sy = b.y + i * sh;
        if (i % 2) R(b.x, sy, b.w, sh, 'rgba(255,255,255,0.025)');
        if (i > 0) R(b.x, sy - 1, b.w, 2, 'rgba(94, 234, 212, 0.16)');
        for (const fx of [0.2, 0.8]) ring(b.x + b.w * fx, sy + sh / 2, 12, 'rgba(0,0,0,0.35)', 3);
      }
      grime(b.x, b.y, b.w, b.h);
      text('清掃中', cx, b.y + b.h - 22, 16, 'rgba(250, 204, 21, 0.25)');
    }
  },
  block(a, x, y, w, h) {
    if (a.kind === 1) return rock(x, y, w, h);
    if (a.kind === 2) {
      // ろ過装置と配管
      R(x, y, w, h, INK);
      R(x + 2, y + 2, w - 4, h - 4, '#46545a');
      if (w >= h) { R(x + 2, y + h / 2 - 4, w - 4, 8, '#2f6f9a'); R(x + 2, y + h / 2 - 4, w - 4, 2, '#5b9bc4'); }
      else { R(x + w / 2 - 4, y + 2, 8, h - 4, '#2f6f9a'); R(x + w / 2 - 4, y + 2, 2, h - 4, '#5b9bc4'); }
      for (let i = 0; i < w; i += 32) for (let j = 0; j < h; j += 32) {
        disc(x + i + 16, y + j + 16, 10, INK);
        disc(x + i + 16, y + j + 16, 8.5, '#7d8c92');
        ring(x + i + 16, y + j + 16, 4.5, '#c2410c', 2.5);
      }
      return;
    }
    // 円柱や角型の水槽
    glow(x + w / 2, y + h / 2, Math.max(w, h) * 0.8, '#38bdf8', 0.2);
    R(x, y, w, h, INK);
    R(x + 2, y + 2, w - 4, h - 4, '#5d7480');
    water(x + 5, y + 5, w - 10, h - 10);
    R(x + 5, y + h - 10, w - 10, 5, '#8a7a58');
    weed(x + 12, y + h - 8, Math.min(24, h - 16));
    coral(x + w - 14, y + h - 8, pick(CORAL));
    R(x + 8, y + 8, 3, h - 22, 'rgba(255,255,255,0.18)');
    tanks.push({ x: x + 14, y: y + 12, w: w - 28, h: Math.max(2, h - 30), zone: a.zone, n: w > 40 && h > 40 ? 4 : 1 });
  },
  wall(x, y, face) {
    R(x, y, TILE, TILE, '#22384a');
    if (face) {
      R(x, y, TILE, 3, '#4d6f84');
      R(x, y + 3, TILE, 26, '#1a2b38');
      R(x, y + 29, TILE, 3, INK);
    } else {
      R(x + 3, y + 3, TILE - 6, TILE - 6, '#294257');
    }
  },
  decor(a, x, y, n) {
    if (a.kind !== 2) return tankWall(x, y, n, a.zone);
    const w = n * TILE;
    R(x, y + 6, w, 5, '#2f6f9a');
    R(x, y + 6, w, 1, '#5b9bc4');
    R(x, y + 14, w, 3, '#6b7a80');
    for (let i = 0; i < n; i++) {
      const px = x + i * TILE;
      if (i % 4 === 1 && i + 1 < n) {
        R(px + 6, y + 10, 52, 16, INK);
        R(px + 7, y + 11, 50, 14, '#b8a04a');
        text('STAFF', px + 32, y + 18.5, 10, INK);
        i++;
      } else if (i % 4 === 3) {
        R(px + 8, y + 12, 16, 16, '#2b5f8a');
        R(px + 6, y + 11, 20, 4, '#4a86b8');
        frame(px + 8, y + 15, 16, 13, INK, 1);
      } else {
        R(px + 14, y + 4, 4, 9, '#8a979c');
      }
    }
  },
});

/** 水槽の中を機械の魚の影が行き来する */
export function drawAquarium() {
  layer();
  const t = state.time;
  for (const k of tanks) {
    if (!state.exploredZones.has(k.zone)) continue;
    for (let i = 0; i < k.n; i++) {
      const ph = t * (0.35 + (i % 3) * 0.12) + i * 2.1 + k.x * 0.01;
      const x = k.x + k.w * (0.5 + Math.sin(ph) * 0.5);
      const y = k.y + k.h * ((i * 0.37 + 0.2) % 1) + Math.sin(t * 2 + i) * 1.5;
      const d = Math.cos(ph) > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(4, 16, 28, 0.7)';
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 3.2, 0, 0, Math.PI * 2);
      ctx.moveTo(x - d * 4, y);
      ctx.lineTo(x - d * 10, y - 3.5);
      ctx.lineTo(x - d * 10, y + 3.5);
      ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.fillRect(x + d * 3 - 0.75, y - 1.5, 1.5, 1.5);
    }
  }
}

export function drawAquariumLight(x: number, y: number) {
  stageLight(x, y, 80, '56, 200, 220', 0.16 + Math.sin(state.time * 1.6 + x) * 0.04);
}
