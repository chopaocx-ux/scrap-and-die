import { BOSSES } from '../data/bosses.ts';
import type { BossArena, BossTier, BossZone, Enemy, Projectile } from '../types/index.ts';
import { TRAIN_PASS } from './BossSystem.ts';
import { TILE, TILE_VOID, TILE_WALL, clamp } from './constants.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

const TAU = Math.PI * 2;
/** 予兆の色は段階で揃える。大技ほど赤い */
const WARN: Record<BossTier, string> = { light: '255, 214, 102', mid: '255, 140, 40', heavy: '255, 40, 60' };
const FADE = 0.35;
let clipFor: BossArena | null = null;
let clip: Path2D | null = null;

function zonePath(z: BossZone, k = 1) {
  ctx.beginPath();
  switch (z.shape) {
    case 'circle': ctx.arc(z.x, z.y, z.r * k, 0, TAU); break;
    case 'ring': {
      const r = z.inner + (z.r - z.inner) * k;
      ctx.arc(z.x, z.y, r, 0, TAU);
      ctx.moveTo(z.x + z.inner, z.y);
      ctx.arc(z.x, z.y, z.inner, 0, TAU, true);
      break;
    }
    case 'cone':
      ctx.moveTo(z.x, z.y);
      ctx.arc(z.x, z.y, z.r * k, z.ang - z.half, z.ang + z.half);
      ctx.closePath();
      break;
    case 'line': {
      const c = Math.cos(z.ang);
      const s = Math.sin(z.ang);
      const hw = (z.w / 2) * k;
      ctx.moveTo(z.x - s * hw, z.y + c * hw);
      ctx.lineTo(z.x + c * z.len - s * hw, z.y + s * z.len + c * hw);
      ctx.lineTo(z.x + c * z.len + s * hw, z.y + s * z.len - c * hw);
      ctx.lineTo(z.x + s * hw, z.y - c * hw);
      ctx.closePath();
      break;
    }
    case 'rect': ctx.rect(z.x - (z.w * k) / 2, z.y - (z.h * k) / 2, z.w * k, z.h * k); break;
    case 'field':
      ctx.rect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h);
      for (const s of z.safe) {
        ctx.moveTo(s.x + s.r, s.y);
        ctx.arc(s.x, s.y, s.r, 0, TAU, true);
      }
      break;
  }
}

function drawPassingTrain(x: number, y: number, w: number, h: number, dir: number, k: number, color: string) {
  const len = w * 0.9;
  const run = len * 0.55 + (w + len * 0.45) * k;
  const head = dir > 0 ? x - w / 2 + run : x + w / 2 - run;
  const left = dir > 0 ? head - len : head;
  const top = y - h / 2 + 12;
  const bh = h - 24;
  ctx.globalAlpha = 0.45 * (1 - k);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.globalAlpha = 0.92;
  for (let c = 0; c < 4; c++) {
    const cw = len / 4;
    const cx = left + c * cw;
    ctx.fillStyle = '#3f6f6a';
    ctx.fillRect(cx + 3, top, cw - 6, bh);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx + 3, top, cw - 6, 4);
    ctx.fillRect(cx + 3, top + bh - 4, cw - 6, 4);
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const wx = cx + 12 + i * ((cw - 24) / 5);
      ctx.fillRect(wx, top + 8, (cw - 24) / 5 - 8, 8);
      ctx.fillRect(wx, top + bh - 16, (cw - 24) / 5 - 8, 8);
    }
    ctx.fillStyle = '#2c4f4c';
    ctx.fillRect(cx + 24, top + bh / 2 - 9, 28, 18);
    ctx.fillRect(cx + cw - 52, top + bh / 2 - 9, 28, 18);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 4; i++) ctx.fillRect(dir > 0 ? left - 90 + i * 15 : left + len, top + 8 + i * ((bh - 16) / 3), 90, 2);
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(dir > 0 ? head - 8 : head + 2, top + 8, 6, 10);
  ctx.fillRect(dir > 0 ? head - 8 : head + 2, top + bh - 18, 6, 10);
  ctx.globalAlpha = 1;
}

/** 通路をふさぐ改札の扉。k=1 で閉じきる */
function drawGateFlaps(x: number, y: number, w: number, h: number, k: number, color: string) {
  const fw = (w / 2 - 3) * k;
  for (let fy = y - h / 2 + 32; fy < y + h / 2; fy += 64) {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(x - w / 2, fy - 10, 4, 20);
    ctx.fillRect(x + w / 2 - 4, fy - 10, 4, 20);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2 + 2, fy - 6, fw, 12);
    ctx.fillRect(x + w / 2 - 2 - fw, fy - 6, fw, 12);
  }
}

const PRIZES = ['#f9a8d4', '#fde68a', '#a5f3fc', '#c4b5fd', '#bbf7d0'];
const PIXELS = ['#f472b6', '#c084fc', '#38bdf8', '#fde047'];
const fill = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const ball = (x: number, y: number, r: number, c: string) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

/** クレーンのアーム。open=1 で開き、0 で閉じる */
function drawClaw(x: number, y: number, s: number, open: number, cable: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const line = ctx.createLinearGradient(0, -cable, 0, 0);
  line.addColorStop(0, 'rgba(212, 212, 216, 0)');
  line.addColorStop(1, '#d4d4d8');
  ctx.fillStyle = line;
  ctx.fillRect(-1.5, -cable, 3, cable);
  for (const [c, lw] of [['#18181b', 8 * s], ['#e4e4e7', 4.5 * s]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 5 * s, 4 * s);
      ctx.lineTo(d * (12 + open * 12) * s, 16 * s);
      ctx.lineTo(d * (3 + open * 16) * s, 30 * s);
      ctx.stroke();
    }
  }
  fill(-10 * s, -7 * s, 20 * s, 13 * s, '#18181b');
  fill(-8 * s, -5 * s, 16 * s, 9 * s, '#ec4899');
  fill(-4 * s, -2 * s, 8 * s, 3 * s, '#fdf2f8');
  ctx.restore();
}

/** 降ってくる景品。ぬいぐるみとプレゼント箱 */
function drawPrize(x: number, y: number, i: number, s = 1) {
  const c = PRIZES[i % PRIZES.length];
  if (i % 3 === 2) {
    fill(x - 11 * s, y - 10 * s, 22 * s, 20 * s, '#18181b');
    fill(x - 9.5 * s, y - 8.5 * s, 19 * s, 17 * s, c);
    fill(x - 2 * s, y - 8.5 * s, 4 * s, 17 * s, '#db2777');
    fill(x - 9.5 * s, y - 2 * s, 19 * s, 4 * s, '#db2777');
    return;
  }
  for (const [r, col] of [[1.6 * s, '#18181b'], [0, c]] as const) {
    ball(x - 8 * s, y - 8 * s, 4.5 * s + r, col);
    ball(x + 8 * s, y - 8 * s, 4.5 * s + r, col);
    ball(x, y, 11 * s + r, col);
  }
  ball(x, y + 4 * s, 4.5 * s, '#ffffff');
  fill(x - 6 * s, y - 4 * s, 3 * s, 3.5 * s, '#18181b');
  fill(x + 3 * s, y - 4 * s, 3 * s, 3.5 * s, '#18181b');
}

const BALLS = ['#ef4444', '#facc15', '#3b82f6', '#22c55e'];

function drawBall(x: number, y: number, r: number, c: string) {
  ball(x, y, r + 1.5, '#18181b');
  ball(x, y, r, c);
  ctx.fillStyle = '#fafaf9';
  ctx.beginPath();
  ctx.arc(x, y, r, state.time * 10, state.time * 10 + 1.4);
  ctx.lineTo(x, y);
  ctx.fill();
}

/** 駆け抜ける木馬 */
function drawHorse(x: number, y: number, dir: number, c: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * 1.3, 1.3);
  fill(-1.5, -30, 3, 60, '#facc15');
  ctx.strokeStyle = c;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, 4); ctx.lineTo(-20, 14);
  ctx.moveTo(10, 4); ctx.lineTo(20, 12);
  ctx.moveTo(-9, 4); ctx.lineTo(-12, 16);
  ctx.moveTo(9, 4); ctx.lineTo(14, 16);
  ctx.stroke();
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 8, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -4); ctx.lineTo(14, -18); ctx.lineTo(26, -12); ctx.lineTo(24, -8); ctx.lineTo(18, -9); ctx.lineTo(15, 4);
  ctx.fill();
  fill(10, -18, 4, 13, '#f59e0b');
  fill(-22, -5, 8, 5, '#f59e0b');
  fill(-6, -8, 11, 9, '#dc2626');
  fill(18, -14, 2.5, 2.5, '#18181b');
  ctx.restore();
}

function drawParade(x: number, y: number, w: number, h: number, dir: number, k: number) {
  ctx.globalAlpha = 0.4 * (1 - k);
  fill(x - w / 2, y - h / 2, w, h, '#fcd34d');
  ctx.globalAlpha = 1 - k * 0.5;
  for (let i = 0; i < 6; i++) {
    const run = (i / 6) * w * 0.9 + k * w * 0.5;
    const hx = dir > 0 ? x - w / 2 + run : x + w / 2 - run;
    drawHorse(hx, y + Math.sin(i * 1.7 + k * 8) * 8, dir, i % 2 ? '#fbcfe8' : '#fafaf9');
  }
  ctx.globalAlpha = 1;
}

/** からくりピエロ。s は大きさ */
function drawClown(s: number, t: number, body: string, glow: string, juggling: boolean) {
  ctx.save();
  ctx.scale(s, s);
  // 背中のゼンマイ
  const key = Math.abs(Math.cos(t * 5)) * 7 + 1;
  fill(10, 6, 10, 3, '#d4a017');
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(22, 7.5, 3, key, 0, 0, TAU);
  ctx.stroke();
  fill(-11, 17, 9, 5, '#18181b');
  fill(2, 17, 9, 5, '#18181b');
  const tri = (c: string, ...p: number[]) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.fill();
  };
  tri('#18181b', -15, 19, -9, -2, 9, -2, 15, 19);
  tri(body, -13, 17.5, -8, -1, 0, -1, 0, 17.5);
  tri('#eab308', 0, 17.5, 0, -1, 8, -1, 13, 17.5);
  ball(0, 6, 2.2, '#fafaf9');
  ball(0, 12, 2.2, '#fafaf9');
  for (let i = -2; i <= 2; i++) ball(i * 5, -1, 4, '#fafaf9');
  ball(-12, -11, 6, '#f97316');
  ball(12, -11, 6, '#f97316');
  ball(0, -11, 12, '#18181b');
  ball(0, -11, 10.8, '#f5f5f4');
  tri('#7c3aed', -7, -13, -4.5, -19, -2, -13, -4.5, -8);
  tri('#7c3aed', 2, -13, 4.5, -19, 7, -13, 4.5, -8);
  ball(-4.5, -13, 1.8, glow);
  ball(4.5, -13, 1.8, glow);
  ball(0, -10, 3, '#ef4444');
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -9, 6.5, 0.3, Math.PI - 0.3);
  ctx.stroke();
  tri(body, -8, -20, 8, -20, 2, -36);
  ball(2, -36, 3.5, '#facc15');
  const n = juggling ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const a = t * (juggling ? 9 : 4) + (i * TAU) / n;
    if (juggling) drawBall(Math.cos(a) * 20, -14 - Math.abs(Math.sin(a)) * 26, 3.5, BALLS[i]);
    else drawBall(i ? 19 : -19, 4 - Math.abs(Math.sin(a * 0.5)) * 10, 3.5, BALLS[i + 2]);
  }
  ctx.restore();
}

/** 床に描く予兆と炸裂 */
export function drawBossZones() {
  if (!state.bossZones.length) return;
  ctx.save();
  const a = state.bossArena;
  if (a) {
    // 壁や切り欠きにはみ出さないよう、床の形で切り抜く
    if (clipFor !== a) {
      clipFor = a;
      clip = new Path2D();
      for (let y = a.y; y < a.y + a.h; y += TILE) {
        for (let x = a.x; x < a.x + a.w; x += TILE) {
          const t = state.map[y / TILE]?.[x / TILE];
          if (t !== TILE_VOID && t !== TILE_WALL) clip.rect(x, y, TILE, TILE);
        }
      }
    }
    ctx.clip(clip!);
  }
  for (const z of state.bossZones) {
    const rgb = WARN[z.tier];
    if (z.t < z.warn) {
      const k = clamp(z.t / z.warn, 0, 1);
      const blink = k > 0.75 && Math.floor(z.t * 16) % 2 === 0;
      zonePath(z);
      ctx.fillStyle = `rgba(${rgb}, ${z.shape === 'field' ? 0.12 + k * 0.25 : 0.16})`;
      ctx.fill();
      if (z.shape !== 'field') {
        zonePath(z, Math.max(0.02, k));
        ctx.fillStyle = `rgba(${rgb}, ${blink ? 0.5 : 0.32})`;
        ctx.fill();
      }
      zonePath(z);
      ctx.strokeStyle = blink ? '#fff1f2' : `rgba(${rgb}, 0.9)`;
      ctx.lineWidth = z.tier === 'heavy' ? 2.5 : 1.5;
      ctx.stroke();
      if (z.train && z.shape === 'rect') {
        // 線路と進行方向の矢印
        ctx.fillStyle = `rgba(${rgb}, 0.55)`;
        ctx.fillRect(z.x - z.w / 2, z.y - z.h * 0.22, z.w, 2);
        ctx.fillRect(z.x - z.w / 2, z.y + z.h * 0.22, z.w, 2);
        ctx.strokeStyle = `rgba(255, 220, 220, ${0.35 + k * 0.4})`;
        ctx.lineWidth = 3;
        const shift = ((z.t * 120) % 80) * z.train;
        for (let x = z.x - z.w / 2; x < z.x + z.w / 2; x += 80) {
          ctx.beginPath();
          ctx.moveTo(x + shift - 7 * z.train, z.y - 10);
          ctx.lineTo(x + shift + 7 * z.train, z.y);
          ctx.lineTo(x + shift - 7 * z.train, z.y + 10);
          ctx.stroke();
        }
      }
      if (z.look === 'ticket' && z.shape === 'rect') {
        ctx.globalAlpha = 0.7;
        drawGateFlaps(z.x, z.y, z.w, z.h, 0.15 + k * 0.5, `rgb(${rgb})`);
        ctx.globalAlpha = 1;
      }
      if (z.look === 'pixel' && z.shape === 'rect') {
        // ゲーム画面のマスのように、ドットの×印が浮かぶ
        ctx.fillStyle = `rgba(255, 220, 230, ${0.25 + k * 0.45})`;
        for (let i = -2; i <= 2; i++) {
          ctx.fillRect(z.x + i * 7 - 3.5, z.y + i * 7 - 3.5, 7, 7);
          ctx.fillRect(z.x + i * 7 - 3.5, z.y - i * 7 - 3.5, 7, 7);
        }
      }
      if (z.look === 'bubble' && z.shape === 'rect') {
        ctx.strokeStyle = `rgba(204, 251, 241, ${0.3 + k * 0.4})`;
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 18; i++) {
          ctx.beginPath();
          ctx.arc(z.x - z.w / 2 + ((i * 97) % z.w), z.y - z.h / 2 + 10 + ((i * 53 + z.t * 20) % (z.h - 20)), 3 + (i % 4) * 2, 0, TAU);
          ctx.stroke();
        }
        // 洗浄が進む向きの矢印
        const dir = z.sweep ?? 1;
        ctx.strokeStyle = `rgba(255, 220, 220, ${0.4 + k * 0.4})`;
        ctx.lineWidth = 3;
        const shift = ((z.t * 60) % 30 - 15) * dir;
        for (let x = z.x - z.w / 2 + 40; x < z.x + z.w / 2; x += 86) {
          ctx.beginPath();
          ctx.moveTo(x - 12, z.y + shift - 7 * dir);
          ctx.lineTo(x, z.y + shift + 7 * dir);
          ctx.lineTo(x + 12, z.y + shift - 7 * dir);
          ctx.stroke();
        }
      }
      if (z.shape === 'field') {
        for (const s of z.safe) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, TAU);
          ctx.fillStyle = 'rgba(74, 222, 128, 0.18)';
          ctx.fill();
          ctx.strokeStyle = '#86efac';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
      continue;
    }
    const since = z.t - z.warn;
    const fade = since <= z.hold ? 1 : clamp(1 - (since - z.hold) / FADE, 0, 1);
    if (z.train && z.shape === 'rect' && z.look === 'carousel') {
      drawParade(z.x, z.y, z.w, z.h, z.train, clamp(since / TRAIN_PASS, 0, 1));
      continue;
    }
    if (z.train && z.shape === 'rect') {
      drawPassingTrain(z.x, z.y, z.w, z.h, z.train, clamp(since / TRAIN_PASS, 0, 1), z.color);
      continue;
    }
    zonePath(z);
    ctx.globalAlpha = fade * (z.hold > 0 && since > 0.15 ? 0.45 + Math.sin(state.time * 14) * 0.08 : 0.75);
    ctx.fillStyle = since < 0.07 ? '#ffffff' : z.color;
    ctx.fill();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (z.look === 'ticket' && z.shape === 'rect') drawGateFlaps(z.x, z.y, z.w, z.h, 1, '#ef4444');
    if (z.look === 'pixel' && z.shape === 'rect') {
      const n = 4, s = z.w / n, out = (since / FADE) * 14;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const ox = (i - 1.5) * (s + out), oy = (j - 1.5) * (s + out);
          fill(z.x + ox - s * 0.4, z.y + oy - s * 0.4, s * 0.8, s * 0.8, PIXELS[(i + j * 3 + Math.floor(z.x / s)) % 4]);
        }
      }
    }
    if (z.look === 'bubble' && z.shape === 'rect') {
      // 水の波が端から端へ走る
      const p = since / FADE;
      for (let i = 0; i < 26; i++) {
        const bx = z.x - z.w / 2 + ((i * 71 + p * 200) % z.w), by = z.y - z.h / 2 + 8 + ((i * 41) % (z.h - 16));
        ball(bx, by, 4 + (i % 3) * 3, i % 2 ? '#ffffff' : '#2dd4bf');
      }
      const front = z.y + (z.sweep ?? 1) * (clamp(p, 0, 1) - 0.5) * (z.h - 12);
      for (let x = z.x - z.w / 2; x <= z.x + z.w / 2; x += 14) ball(x, front + Math.sin(x / 20) * 4, 8, '#ffffff');
    }
    if (z.look === 'tide' && z.shape === 'circle') {
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        for (let j = 2; j < 20; j++) {
          const ang = (i * TAU) / 5 + j * 0.16 + since * 12, d = (j / 20) * z.r;
          ctx.lineTo(z.x + Math.cos(ang) * d, z.y + Math.sin(ang) * d);
        }
        ctx.stroke();
      }
    }
    if (z.look === 'tide' && z.shape === 'field') {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      for (let row = 0; row * 64 + 30 < z.h; row++) {
        ctx.beginPath();
        for (let i = 0; i <= z.w; i += 16) ctx.lineTo(z.x - z.w / 2 + i, z.y - z.h / 2 + 30 + row * 64 + Math.sin(i / 30 + since * 20) * 6);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (z.look === 'medal' && z.shape === 'cone') {
      for (let i = 0; i < 22; i++) {
        const d = 14 + ((since * 260 + i * 37) % (z.r - 14));
        const ang = z.ang + (((i * 0.618) % 1) * 2 - 1) * z.half * 0.9;
        const mx = z.x + Math.cos(ang) * d, my = z.y + Math.sin(ang) * d;
        ball(mx, my, 5, '#92400e');
        ball(mx, my, 4, '#fde047');
        fill(mx - 1, my - 2, 2, 4, '#ca8a04');
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** 放物線を描いて飛んでくる弾 */
export function drawBossLobs() {
  for (const z of state.bossZones) {
    if (z.look === 'juggle' && z.shape === 'line') {
      // 通り道の端で分身が構え、炸裂と同時に駆け抜ける
      const c = Math.cos(z.ang), s = Math.sin(z.ang);
      const k = clamp(z.t / z.warn, 0, 1);
      const since = z.t - z.warn;
      const run = since < 0 ? 0 : clamp(since / FADE, 0, 1);
      const d = z.len / 2 - 140 + run * 280;
      const a = state.bossArena;
      const x = z.x + c * d, y = z.y + s * d;
      ctx.save();
      ctx.globalAlpha = since < 0 ? 0.35 + k * 0.5 : 1 - run;
      ctx.translate(a ? clamp(x, a.x + 20, a.x + a.w - 20) : x, a ? clamp(y, a.y + 30, a.y + a.h - 20) : y);
      drawClown(0.9, state.time, '#dc2626', '#fde047', false);
      ctx.restore();
      continue;
    }
    if (z.look === 'prize') {
      const k = clamp(z.t / z.warn, 0, 1);
      const since = z.t - z.warn;
      if (z.shape === 'circle') {
        // 頭上で狙いを定め、最後に一気に降りてつかむ
        const drop = clamp((k - 0.6) / 0.4, 0, 1);
        const lift = since < 0 ? 50 * (1 - drop * drop) : Math.max(0, since - 0.12) * 250;
        ctx.globalAlpha = since < 0 ? Math.min(1, k * 5) : clamp(1 - since / FADE, 0, 1);
        drawClaw(z.x, z.y - 26 - lift, 1.3, since < 0 ? 1 - drop * 0.3 : 0, 120);
        ctx.globalAlpha = 1;
      } else if (z.shape === 'rect') {
        const base = Math.floor(z.x / 7 + z.y / 11);
        for (let i = 0; i < 4; i++) {
          const px = z.x + (i % 2 ? 0.22 : -0.22) * z.w + (i > 1 ? 8 : -6);
          const py = z.y + (i < 2 ? -0.2 : 0.22) * z.h;
          const fall = clamp((k - 0.45 - i * 0.06) / (0.55 - i * 0.06), 0, 1);
          if (fall <= 0) continue;
          // 安全なマスに重なって見えないよう、落ちる先のマスの真上から縮みながら降りる
          ctx.globalAlpha = since < 0 ? Math.min(0.85, fall * 3) : clamp(1 - since / FADE, 0, 1);
          const up = 1 - fall * fall;
          drawPrize(px, py - 30 * up, base + i, 1 + up * 0.6);
          ctx.globalAlpha = 1;
        }
      }
      continue;
    }
    if (!z.lob || z.t >= z.warn) continue;
    const k = z.t / z.warn;
    const x = z.lob.x + (z.x - z.lob.x) * k;
    const y = z.lob.y + (z.y - z.lob.y) * k - Math.sin(k * Math.PI) * 90;
    drawBall(x, y, 9, BALLS[Math.abs(Math.floor(z.x)) % 4]);
  }
}

export function drawBossShot(pr: Projectile) {
  const s = pr.boss!;
  const r = pr.r;
  ctx.translate(pr.x, pr.y);
  ctx.rotate(Math.atan2(pr.vy, pr.vx));
  const dot = (x: number, y: number, rad: number, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, TAU);
    ctx.fill();
  };
  if (s.tier === 'light') {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pr.color;
    ctx.fillRect(-r * 5, -r * 0.5, r * 5, r);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 0.3;
    dot(0, 0, r + 5, '#fb923c');
    ctx.globalAlpha = 1;
  }
  switch (s.look) {
    case 'ticket':
      ctx.rotate(Math.sin(pr.rot) * 0.5);
      ctx.fillStyle = '#fde7c7';
      ctx.fillRect(-r * 1.4, -r * 0.9, r * 2.8, r * 1.8);
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(-r * 1.4, -r * 0.2, r * 2.8, r * 0.5);
      break;
    case 'ghost':
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.ellipse(-r, 0, r * 2, r * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      dot(0, 0, r, '#67e8f9');
      dot(r * 0.2, 0, r * 0.55, '#ecfeff');
      break;
    case 'scrap':
      ctx.rotate(pr.rot);
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(-r, -r * 0.7, r * 2, r * 1.4);
      ctx.fillStyle = pr.color;
      ctx.fillRect(-r * 0.5, -r * 0.4, r, r * 0.8);
      break;
    case 'spike':
      ctx.fillStyle = '#e4e4e7';
      ctx.beginPath();
      ctx.moveTo(r * 1.8, 0);
      ctx.lineTo(-r, -r * 0.8);
      ctx.lineTo(-r * 0.5, 0);
      ctx.lineTo(-r, r * 0.8);
      ctx.closePath();
      ctx.fill();
      dot(0, 0, r * 0.4, '#ef4444');
      break;
    case 'prize': // ガチャのカプセル
      ctx.rotate(pr.rot);
      dot(0, 0, r + 1.5, '#18181b');
      dot(0, 0, r + 0.5, '#f8fafc');
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(0, 0, r + 0.5, 0, Math.PI);
      ctx.fill();
      dot(-r * 0.3, -r * 0.4, r * 0.25, '#fbcfe8');
      break;
    case 'pixel': { // ドットの弾
      ctx.rotate(-Math.atan2(pr.vy, pr.vx));
      const c = s.homing ? '#38bdf8' : '#e879f9';
      fill(-r, -r * 0.6, r * 2, r * 1.2, c);
      fill(-r * 0.6, -r, r * 1.2, r * 2, c);
      fill(-r * 0.45, -r * 0.45, r * 0.9, r * 0.9, '#ffffff');
      break;
    }
    case 'bubble':
      dot(0, 0, r + 1, 'rgba(153, 246, 228, 0.45)');
      ctx.strokeStyle = '#ccfbf1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      dot(-r * 0.35, -r * 0.35, r * 0.3, '#ffffff');
      break;
    case 'tide':
      if (s.tier === 'light') {
        dot(0, 0, r + 1.5, '#7dd3fc');
        dot(0, 0, r, '#1e1b4b');
        dot(r * 0.3, -r * 0.3, r * 0.3, '#bae6fd');
      } else {
        dot(0, 0, r, '#0284c7');
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 20; i++) {
          const a = pr.rot * 2 + i * 0.5, d = (i / 20) * r;
          ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        ctx.stroke();
      }
      break;
    case 'juggle':
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.moveTo(r * 2.4, 0);
      ctx.lineTo(-r * 0.4, -r * 0.7);
      ctx.lineTo(-r * 0.4, r * 0.7);
      ctx.fill();
      fill(-r * 0.8, -r, r * 0.5, r * 2, '#facc15');
      fill(-r * 2.2, -r * 0.4, r * 1.5, r * 0.8, '#dc2626');
      break;
    case 'carousel':
      ctx.rotate(pr.rot);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5, d = i % 2 ? r * 0.6 : r * 1.45;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.fill();
      dot(0, 0, r * 0.55, '#fffbeb');
      break;
  }
}

/** 呼び出し側で中心へ移動済み */
export function drawBoss(e: Enemy) {
  const b = e.boss!;
  const def = BOSSES[b.kind];
  const r = e.r;
  const k = clamp(b.t / Math.max(0.01, b.dur), 0, 1);
  const winding = b.phase === 'windup';
  const col = e.hitFlash > 0 ? '#ffffff' : e.color;
  const dark = '#18181b';
  const steel = '#52525b';
  const glow = winding && b.tier === 'heavy' ? '#ff3b4f' : def.accent;
  const box = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const disc = (x: number, y: number, rad: number, c: string) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill(); };
  const poly = (pts: number[], c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  };

  if (b.enraged) {
    ctx.globalAlpha = 0.25 + Math.sin(state.time * 8) * 0.1;
    disc(0, 0, r + 10, '#ef4444');
    ctx.globalAlpha = 1;
  }
  if (winding) {
    // 溜め。大技は輪が収束し、体が震える
    const rgb = WARN[b.tier];
    ctx.strokeStyle = `rgba(${rgb}, 0.9)`;
    ctx.lineWidth = b.tier === 'heavy' ? 4 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 6 + (1 - k) * (b.tier === 'heavy' ? 50 : 16), 0, TAU);
    ctx.stroke();
    if (b.tier === 'heavy') ctx.translate(Math.sin(state.time * 70) * 2 * k, 0);
  }
  if (b.lift > 0) {
    ctx.translate(0, -b.lift);
    ctx.scale(1 + b.lift / 250, 1 + b.lift / 250);
  }
  if (b.phase === 'recover' && b.tier === 'heavy') ctx.translate(0, 3);

  const fx = Math.cos(b.ang);
  const fy = Math.sin(b.ang);
  const t = state.time;

  switch (b.kind) {
    case 'midBoss': { // 2台一組の改札機
      const open = winding ? 4 * k : 0;
      ctx.save();
      ctx.scale(1.15, 1.15);
      box(-26, -r + 14, 52, 10, dark);
      box(-24, -r + 16, 48, 6, steel);
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? -r - 2 : 6;
        box(x0 - 2, -r - 2, 20, r * 2 + 4, dark);
        box(x0, -r, 16, r * 2, col);
        box(x0, r - 6, 16, 6, '#b91c1c');
        box(x0, -4, 16, 2, '#dc2626');
        box(x0 + 2, -r + 2, 12, 12, '#334155');
        disc(x0 + 8, -r + 8, 4.5, glow);
        box(x0 + 4, 0, 8, 3, dark);
        box(x0 + 3, 5, 10, 7, '#1f2937');
        box(x0 + 5, 7.5, 6, 2, '#ef4444');
        // 扉
        box(sx < 0 ? -6 - open / 2 : 0.5 + open / 2, -3, 5.5, 14, '#ef4444');
      }
      box(-10, -r - 14, 20, 11, dark);
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, -r - 12); ctx.lineTo(3, -r - 5);
      ctx.moveTo(3, -r - 12); ctx.lineTo(-3, -r - 5);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'majorBoss': { // 幽霊列車。進む向きに車体を向ける
      ctx.globalAlpha = 0.18 + Math.sin(t * 5) * 0.06;
      disc(0, 0, r + 14, def.accent);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.rotate(b.ang);
      // 後ろに霞む2両目
      ctx.globalAlpha = 0.3;
      box(-r - 62, -r + 5, 44, r * 2 - 10, col);
      ctx.globalAlpha = 0.4;
      for (let i = 0; i < 3; i++) {
        box(-r - 57 + i * 13, -r + 9, 9, 4, def.accent);
        box(-r - 57 + i * 13, r - 13, 9, 4, def.accent);
      }
      ctx.globalAlpha = 0.12;
      box(-r - 96, -r + 9, 30, r * 2 - 18, def.accent);
      ctx.globalAlpha = 0.94;
      // 前照灯
      poly([r + 8, -12, r + 70, -30, r + 70, 30, r + 8, 12], 'rgba(254, 249, 195, 0.12)');
      box(-r - 14, -r + 1, r * 2 + 22, r * 2 - 2, dark);
      poly([r + 8, -r + 1, r + 16, -r + 9, r + 16, r - 9, r + 8, r - 1], dark);
      box(-r - 12, -r + 3, r * 2 + 20, r * 2 - 6, col);
      poly([r + 8, -r + 3, r + 14, -r + 10, r + 14, r - 10, r + 8, r - 3], col);
      box(-r - 12, -r + 3, r * 2 + 20, 4, '#cbd5e1');
      box(-r - 12, r - 7, r * 2 + 20, 4, '#cbd5e1');
      for (let i = 0; i < 4; i++) {
        box(-r - 8 + i * 11, -r + 8, 8, 5, glow);
        box(-r - 8 + i * 11, r - 13, 8, 5, glow);
      }
      box(-r - 4, -6, 14, 12, '#2c4f4c');
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6, 0); ctx.lineTo(2, -8); ctx.lineTo(10, 0); ctx.lineTo(2, 8); ctx.closePath();
      ctx.stroke();
      box(r + 2, -r + 8, 7, r * 2 - 16, '#0f172a');
      box(r + 4, -8, 3, 16, '#fb923c');
      disc(r + 12, -12, 4, '#fef9c3');
      disc(r + 12, 12, 4, '#fef9c3');
      ctx.restore();
      break;
    }
    case 'valve': { // 暴走クレーン機
      ctx.save();
      ctx.scale(1.15, 1.15);
      const st = b.phase === 'idle' ? Math.sin(t * 12) * 2 : 0;
      box(-18, 20, 8, 6 + st, dark);
      box(10, 20, 8, 6 - st, dark);
      box(-24, -30, 48, 52, dark);
      box(-22, -28, 44, 48, col);
      // 看板
      box(-19, -26, 38, 8, '#fdf2f8');
      for (let i = 0; i < 7; i++) box(-17 + i * 5, -23.5, 3, 3, (i + Math.floor(t * 6)) % 2 ? '#ec4899' : '#facc15');
      // ガラスケース
      box(-19, -16, 38, 22, '#1e1b3a');
      ['#fde68a', '#a5f3fc', '#f9a8d4', '#c4b5fd', '#bbf7d0'].forEach((c, i) => disc(-14 + i * 7, 2 - (i % 2) * 3, 5, c));
      const ax = clamp(fx * 10 + Math.sin(t * 2) * 4, -11, 11);
      box(ax - 0.75, -16, 1.5, 6, '#e4e4e7');
      box(ax - 4, -10, 8, 3, '#e4e4e7');
      box(ax - 5, -8, 2, 5, '#e4e4e7');
      box(ax + 3, -8, 2, 5, '#e4e4e7');
      box(-17, -14, 2, 10, 'rgba(255,255,255,0.3)');
      // 操作盤と目
      box(-22, 7, 44, 6, '#f9a8d4');
      poly([-15, 8, -4, 10, -4, 12.5, -15, 11.5], '#7f1d1d');
      poly([15, 8, 4, 10, 4, 12.5, 15, 11.5], '#7f1d1d');
      box(-12 + fx, 10, 5, 1.8, glow);
      box(7 + fx, 10, 5, 1.8, glow);
      box(-16, 14.5, 14, 5, dark);
      box(8, 15, 3, 4, '#fde047');
      ctx.restore();
      break;
    }
    case 'pump': { // キング筐体
      ctx.globalAlpha = 0.16 + Math.sin(t * 4) * 0.05;
      disc(0, 0, r + 16, def.accent);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.scale(1.2, 1.2);
      // 両脇のスピーカー
      for (const sx of [-1, 1]) {
        box(sx * 28 - 6, -18, 12, 30, dark);
        box(sx * 28 - 4.5, -16.5, 9, 27, '#4c1d95');
        disc(sx * 28, -9, 3.5, glow);
        disc(sx * 28, 3, 3.5 + (winding ? k : 0), glow);
      }
      poly([-24, -34, 24, -34, 24, 26, -24, 26], dark);
      box(-22, -32, 44, 56, col);
      box(-22, -32, 3, 56, '#f0abfc');
      box(19, -32, 3, 56, '#f0abfc');
      // 王冠の看板
      poly([-16, -33, -18, -46, -8, -39, 0, -49, 8, -39, 18, -46, 16, -33], '#facc15');
      disc(0, -38, 2.5, '#ef4444');
      box(-17, -30, 34, 6, '#2e1065');
      for (let i = 0; i < 8; i++) box(-15 + i * 4, -28.5, 2.5, 3, (i + Math.floor(t * 8)) % 3 ? '#a78bfa' : '#fde047');
      // 画面に映る顔
      box(-17, -22, 34, 26, '#0b0618');
      const face = b.enraged || (winding && b.tier === 'heavy') ? '#ff4d6d' : '#e879f9';
      const ox = Math.round(fx * 2), oy = Math.round(fy * 1.5);
      for (const sx of [-1, 1]) {
        box(ox + sx * 8 - 4, -15 + oy, 8, 6, face);
        box(ox + (sx < 0 ? -12 : 4), -18 + oy, 8, 2, face);
        box(ox + (sx < 0 ? -8 : 4), -16 + oy, 4, 2, face);
        box(ox + sx * 8 - 1.5, -13.5 + oy, 3, 3, '#ffffff');
      }
      const mouth = winding || b.phase === 'active' ? 5 : 2;
      box(ox - 8, -5 + oy, 16, mouth, face);
      for (let i = 0; i < 4; i++) box(ox - 7 + i * 4, -5 + oy, 2, 1.5, '#0b0618');
      for (let y = -21; y < 4; y += 3) box(-17, y, 34, 1, 'rgba(255,255,255,0.06)');
      // 操作盤
      poly([-25, 6, 25, 6, 27, 14, -27, 14], dark);
      poly([-23, 7, 23, 7, 25, 13, -25, 13], '#c4b5fd');
      box(-13, 4, 2, 6, dark);
      disc(-12, 4, 3, '#ef4444');
      ['#facc15', '#22d3ee', '#f472b6', '#4ade80'].forEach((c, i) => disc(2 + i * 5, 10, 1.8, c));
      box(-7, 16, 14, 7, '#2e1065');
      box(-4, 18, 2.5, 3, '#fb923c');
      box(1.5, 18, 2.5, 3, '#fb923c');
      ctx.restore();
      break;
    }
    case 'stoker': { // 巨大清掃ロボ
      ctx.save();
      ctx.rotate(b.ang);
      ctx.scale(1.15, 1.15);
      const spin = t * (winding || b.phase === 'active' ? 30 : 10);
      for (const sy of [-1, 1]) {
        ctx.save();
        ctx.translate(r - 2, sy * 13);
        ctx.rotate(spin * sy);
        disc(0, 0, 11, '#a16207');
        for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); box(2, -1.5, 11, 3, '#fde047'); }
        disc(0, 0, 3, dark);
        ctx.restore();
      }
      box(-10, -r - 3, 18, 6, dark);
      box(-10, r - 3, 18, 6, dark);
      disc(0, 0, r + 1, dark);
      disc(0, 0, r - 1.5, col);
      disc(-3, 0, r - 8, '#ccfbf1');
      disc(-3, 0, r - 12, '#5eead4');
      box(8, -11, 7, 22, dark);
      box(10, -8, 3.5, 6, glow);
      box(10, 2, 3.5, 6, glow);
      box(-r + 2, -8, 4, 16, '#facc15');
      ctx.restore();
      break;
    }
    case 'colossus': { // 機械仕掛けの大ダコ
      ctx.save();
      ctx.scale(1.15, 1.15);
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.4;
        const reach = r + 14 + (winding ? k * 8 : 0);
        const pts: number[] = [];
        for (let j = 0; j <= 6; j++) {
          const d = 10 + ((reach - 10) * j) / 6;
          const w = a + Math.sin(t * 4 + i + j * 0.7) * 0.08 * j;
          pts.push(Math.cos(w) * d, Math.sin(w) * d * 0.85 + 6);
        }
        for (const [c, lw] of [[dark, 10], ['#9d174d', 7]] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = lw;
          ctx.beginPath();
          for (let j = 0; j < pts.length; j += 2) ctx.lineTo(pts[j], pts[j + 1]);
          ctx.stroke();
        }
        for (let j = 4; j < pts.length; j += 4) disc(pts[j], pts[j + 1], 2, '#e5e7eb');
      }
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.ellipse(0, -8, 23, 26, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(0, -8, 21, 24, 0, 0, TAU); ctx.fill();
      // 継ぎはぎの装甲板
      poly([-20, -14, -12, -28, 0, -32, 0, -14], '#94a3b8');
      for (const [x, y] of [[-15, -17], [-8, -26], [-4, -17]]) disc(x, y, 1.5, '#334155');
      disc(9, -20, 3, '#f9a8d4');
      disc(13, -12, 2, '#f9a8d4');
      for (const sx of [-1, 1]) {
        disc(sx * 9, 2, 7.5, dark);
        disc(sx * 9, 2, 6, '#fde047');
        box(sx * 9 - 4 + fx * 1.5, 0.5 + fy, 8, 3, dark);
        poly([sx * 18, -9, sx * 2, -4, sx * 2, -1, sx * 18, -5], dark);
      }
      disc(0, 12, 4, dark);
      disc(0, 12, 2, glow);
      ctx.restore();
      break;
    }
    case 'arm': // からくりピエロ
      drawClown(1.35, t, col, winding ? glow : '#18181b', b.tier === 'mid' && (winding || b.phase === 'active'));
      break;
    case 'core': { // 暴走メリーゴーランド
      ctx.save();
      ctx.scale(1.2, 1.2);
      const rot = t * (winding || b.phase === 'active' ? 5 : 1.5);
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.ellipse(0, 18, 30, 11, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a16207';
      ctx.beginPath(); ctx.ellipse(0, 17, 28, 9, 0, 0, TAU); ctx.fill();
      const horses = [0, 1, 2, 3, 4].map(i => ({ a: rot + (i * TAU) / 5, i })).sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
      const horse = (a: number, i: number) => {
        const x = Math.cos(a) * 22, y = 6 + Math.sin(a) * 6 + Math.sin(t * 5 + i) * 3;
        box(x - 1, -14, 2, 30 + Math.sin(a) * 6, '#facc15');
        const c = Math.sin(a) < 0 ? '#a8a29e' : '#fafaf9';
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.ellipse(x, y, 7, 4, 0, 0, TAU); ctx.fill();
        const d = Math.sin(a) < 0 ? 1 : -1;
        poly([x + d * 3, y - 2, x + d * 6, y - 10, x + d * 11, y - 7, x + d * 7, y + 2], c);
        box(x - 2.5, y - 4, 5, 4, '#7c3aed');
      };
      for (const h of horses) if (Math.sin(h.a) < 0) horse(h.a, h.i);
      box(-5, -14, 10, 30, '#7f1d1d');
      box(-3, -8, 6, 16, glow);
      for (const h of horses) if (Math.sin(h.a) >= 0) horse(h.a, h.i);
      // 屋根
      for (let i = 0; i < 8; i++) {
        const x0 = -32 + i * 8;
        poly([0, -40, x0, -14, x0 + 8, -14], i % 2 ? '#f5e6c8' : col);
        disc(x0 + 4, -13, 4, i % 2 ? '#f5e6c8' : col);
        disc(x0 + 4, -12, 1.8, (i + Math.floor(t * 6)) % 2 ? '#fde047' : glow);
      }
      box(-1, -50, 2, 12, '#facc15');
      poly([1, -50, 12, -46, 1, -42], '#facc15');
      ctx.restore();
      break;
    }
  }
}
