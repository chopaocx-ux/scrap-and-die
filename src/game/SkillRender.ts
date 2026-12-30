import { itemArt } from '../data/toolArt.ts';
import type { Point, Projectile, SkillField, SkillFx, SkillMotion, WeaponType } from '../types/index.ts';
import { CRANE_FALL, laserAngle, rayLength } from './SkillSystem.ts';
import { casterOf, sizeOf } from './ModSystem.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const out = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 決まった乱数 */
const rnd = (s: number, i: number) => {
  const v = Math.sin(s * 12.9898 + i * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// ── 描画の部品 ──
const alpha = (a: number) => { ctx.globalAlpha = clamp01(a); };
function disc(x: number, y: number, r: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fill();
}
function ring(x: number, y: number, r: number, c: string, w: number, a0 = 0, a1 = TAU) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), a0, a1);
  ctx.stroke();
}
function ln(x1: number, y1: number, x2: number, y2: number, c: string, w: number) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function box(x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}
function poly(c: string, ...p: number[]) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath();
  ctx.fill();
}
function glow(x: number, y: number, r: number, c: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  g.addColorStop(0, c);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function star(x: number, y: number, r: number, c: string, spikes = 4, rot = 0, inner = 0.3) {
  const p: number[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = rot + (i / (spikes * 2)) * TAU;
    const d = i % 2 ? r * inner : r;
    p.push(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  poly(c, ...p);
}
/** a0 から a1 へ太くなっていく弧 */
function trail(r: number, a0: number, a1: number, thick: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const a = lerp(a0, a1, i / N);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = N; i >= 0; i--) {
    const a = lerp(a0, a1, i / N);
    const k = r - thick * Math.pow(i / N, 1.4);
    ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}
function fan(r: number, half: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.arc(0, 0, r, -half, half);
  ctx.closePath();
  ctx.fill();
}
function bolt(x1: number, y1: number, x2: number, y2: number, c: string, w: number, seed: number, amp = 8) {
  const d = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / d;
  const ny = (x2 - x1) / d;
  const N = Math.max(3, Math.round(d / 14));
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < N; i++) {
    const o = (rnd(seed, i) - 0.5) * 2 * amp;
    ctx.lineTo(lerp(x1, x2, i / N) + nx * o, lerp(y1, y2, i / N) + ny * o);
  }
  ctx.lineTo(x2, y2);
  const a = ctx.globalAlpha;
  ctx.strokeStyle = c;
  ctx.lineWidth = w * 2.4;
  alpha(a * 0.35);
  ctx.stroke();
  alpha(a);
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = w * 0.4;
  ctx.stroke();
}
function gear(x: number, y: number, r: number, rot: number, c: string, teeth = 12) {
  const p: number[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = rot + (i / teeth) * TAU;
    const b = a + (TAU / teeth) * 0.65;
    p.push(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, x + Math.cos(b) * r, y + Math.sin(b) * r);
  }
  poly(c, ...p);
  disc(x, y, r * 0.62, '#94a3b8');
  disc(x, y, r * 0.22, '#1e293b');
  ln(x + Math.cos(rot) * r * 0.3, y + Math.sin(rot) * r * 0.3, x + Math.cos(rot) * r * 0.55, y + Math.sin(rot) * r * 0.55, '#475569', 2);
}
function cracks(x: number, y: number, r: number, seed: number, c: string, count = 7, w = 3) {
  ctx.strokeStyle = c;
  ctx.lineJoin = 'miter';
  for (let i = 0; i < count; i++) {
    let a = (i / count) * TAU + rnd(seed, i) * 0.6;
    let px = x;
    let py = y;
    const len = r * (0.6 + rnd(seed, i + 20) * 0.4);
    for (let j = 1; j <= 3; j++) {
      a += (rnd(seed, i * 7 + j) - 0.5) * 0.7;
      const qx = px + (Math.cos(a) * len) / 3;
      const qy = py + (Math.sin(a) * len) / 3;
      ctx.lineWidth = w * (1.2 - j * 0.3);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(qx, qy);
      ctx.stroke();
      px = qx;
      py = qy;
    }
  }
}
function crescent(w: number, depth: number, thick: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(-depth * 0.5, -w);
  ctx.quadraticCurveTo(depth * 1.5, 0, -depth * 0.5, w);
  ctx.quadraticCurveTo(depth * 1.5 - thick * 2, 0, -depth * 0.5, -w);
  ctx.closePath();
  ctx.fill();
}
function rot(a: number, f: () => void) {
  ctx.save();
  ctx.rotate(a);
  f();
  ctx.restore();
}

// ── 工具の絵 ──
const paths = new Map<string, [Path2D, string][]>();
/** (x, y) を中心に、一辺 size で描く */
export function drawTool(type: string, x: number, y: number, size: number, ang = 0, flip = false) {
  const art = itemArt(type);
  if (!art) return;
  let list = paths.get(type);
  if (!list) {
    list = art.parts.map(([d, c]) => [new Path2D(d), c]);
    paths.set(type, list);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const k = size / 32;
  ctx.scale(k, flip ? -k : k);
  ctx.translate(-16, -16);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  for (const [p] of list) ctx.stroke(p);
  for (const [p, c] of list) {
    ctx.fillStyle = c;
    ctx.fill(p);
  }
  ctx.restore();
}
export const drawToolIcon = (type: string, x: number, y: number, size = 20) =>
  drawTool(type, x, y, size, ((itemArt(type)?.tilt ?? 0) * Math.PI) / 180);

// ── 手に持った工具の動き ──
/** [角度のずれ, 前への出, 横へのずれ, 大きさ, 工具自体の回転] */
type Pose = [number, number, number, number, number?];
const kick = (t: number, d: number) => -d * (1 - out(t));
const jit = (t: number, a: number) => Math.sin(t * 90) * a;

const POSES: Record<WeaponType, (t: number) => Pose> = {
  pipe: t => [-1.5 + out(t * 2.2) * 2.4, 14, 0, 26],
  wrench: t => [-1.3 + out(t * 1.6) * 2.6, 12, 0, 0],
  crowbar: t => [t < 0.42 ? lerp(-1.1, 1, out(t / 0.42)) : lerp(1.1, -1.2, out((t - 0.42) / 0.4)), 14, 0, 0],
  driver: t => [0, 12 + Math.abs(Math.sin(t * Math.PI * 3)) * 10, [0, -5, 5][Math.min(2, Math.floor(t * 3))], 22],
  shovel: t => [lerp(1.3, -0.3, out(t * 1.8)), lerp(8, 18, out(t * 1.5)), 0, 28],
  cutter: t => [0, 12 + Math.sin(t * Math.PI) * 6, 0, 0],
  hammer: t => [t < 0.33 ? -2.4 : 0, 10, 0, 0],
  axe: t => [lerp(-2, 0.6, out(t * 1.6)), 12, 0, t < 0.25 ? 24 : 0],
  drill: t => [0, 12 + jit(t, 1.5), 2, 22],
  saw: t => [lerp(-0.8, 0.8, t), 12, 0, 0],
  nailgun: t => [kick(t, 0.25), 13 + kick(t, 5), 2, 22],
  grinder: t => [t * TAU * 1.5, 14, 0, 0],
  sander: t => [0, 13 + Math.sin(t * TAU * 3) * 4, 0, 0],
  chainsaw: t => [jit(t, 0.08), 12, jit(t * 1.3, 1.5), 0],
  riveter: t => [kick(t, 0.6), 12 + kick(t, 9), 2, 24],
  welder: t => [Math.sin(t * 30) * 0.15, 14, 0, 22],
  sprayer: t => [Math.sin(t * TAU) * 0.3, 14, 0, 20],
  washer: t => [0, 14 + jit(t, 1), jit(t * 0.7, 1.2), 26],
  winch: t => [0, t < 0.3 ? 14 + kick(t / 0.3, 4) : 10 - Math.sin(t * 20) * 2, 0, 22],
  burner: t => [kick(t, 0.15), 14 + kick(t, 6), 2, 24],
  jack: t => [0, 14, 0, 20 + Math.sin(seg(t, 0.2, 0.6) * Math.PI) * 6, t < 0.3 ? -0.5 : 0],
  stunner: t => [jit(t, 0.1), 15 + kick(t, 3), 1, 22],
  magnet: () => [0, 0, 0, 0],
  coil: t => [0, 14, jit(t, 1), 22],
  turret: t => [0, lerp(10, 22, out(t)), 0, t < 0.5 ? 20 : 0, t * 2],
  laser: t => [lerp(-0.55, 0.55, t), 14, 0, 24],
  crane: t => [lerp(0.4, -1.2, out(t * 2)), 14, 0, 22],
};

export function drawHeld(type: WeaponType, facing: number, m: SkillMotion | null, byPet = false) {
  if (m) {
    const t = 1 - m.life / m.maxLife;
    const [da, d, side, size, spin = 0] = POSES[m.tool](t);
    if (size <= 0) return;
    const left = Math.cos(m.ang) < 0;
    rot(m.ang, () => {
      if (left) ctx.scale(1, -1);
      rot(da, () => drawTool(m.tool, d, side, size, spin));
    });
    return;
  }
  if (type === 'axe' && state.projectiles.some(p => p.kind === 'axe' && !!p.shot?.cast.pet === byPet)) return;
  const left = Math.cos(facing) < 0;
  rot(facing, () => {
    if (left) ctx.scale(1, -1);
    drawTool(type, 13, 4, 18);
  });
}

// ── 技ごとのアニメーション ──
interface A { t: number; R: number; S: number; c: string; s: number; fx: SkillFx; sec: number }

const ANIMS: Record<WeaponType, (a: A) => void> = {
  // 細い弧を一瞬で残す
  pipe({ t, R, c }) {
    alpha((1 - t) * 0.7);
    trail(R, -1.4, -1.4 + out(t * 3) * 2.3, 7, c);
  },
  // 巨大なレンチが太い弧を描いて薙ぐ
  wrench({ t, R, S, c }) {
    const h = 1.25 * Math.min(1.6, S);
    const a = lerp(-h, h, out(t * 1.5));
    const fade = 1 - seg(t, 0.5, 1);
    alpha(0.55 * fade);
    trail(R, -h, a, R * 0.5, c);
    alpha(0.9 * fade);
    trail(R, lerp(-h, a, 0.3), a, 10, '#fffbeb');
    alpha(fade);
    rot(a, () => drawTool('wrench', R * 0.55, 0, R * 0.95));
  },
  // 行きと帰りで交差する二本の斬線
  crowbar({ t, R, S, c }) {
    const h = 1.05 * Math.min(1.5, S);
    const k1 = out(t / 0.35);
    const k2 = out((t - 0.4) / 0.35);
    const f1 = 1 - seg(t, 0.3, 0.65);
    const f2 = 1 - seg(t, 0.7, 1);
    if (f1 > 0) {
      alpha(f1 * 0.8);
      trail(R * 0.92, -h, lerp(-h, h, k1), 16, c);
      alpha(f1);
      trail(R * 0.92, -h * 0.6, lerp(-h, h, k1), 5, '#ffffff');
    }
    if (k2 > 0) {
      ctx.save();
      ctx.translate(10, 0);
      alpha(f2 * 0.85);
      trail(R, h * 1.1, lerp(h * 1.1, -h * 1.1, k2), 24, '#dc2626');
      alpha(f2);
      trail(R, h * 0.8, lerp(h * 1.1, -h * 1.1, k2), 7, '#fee2e2');
      for (let i = 0; i < 5; i++) {
        const a = -0.6 + i * 0.3;
        const d = R * (0.9 + k2 * 0.25);
        ln(Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * (d + 12), Math.sin(a) * (d + 12), c, 2);
      }
      ctx.restore();
    }
    const a = k2 > 0 ? lerp(h, -h, k2) : lerp(-h, h, k1);
    alpha(f2);
    rot(a, () => {
      if (k2 > 0) ctx.scale(1, -1);
      const L = R * 0.85;
      ctx.lineCap = 'round';
      for (const [col, w] of [['#0f172a', 10], ['#ef4444', 6]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(L - 12, 0);
        ctx.arc(L - 12, 10, 10, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
      }
      ln(L - 12, 20, L - 18, 20, '#e2e8f0', 5);
      ctx.lineCap = 'butt';
    });
  },
  // 位置をずらした三本の鋭い突き
  driver({ t, R, S, c }) {
    [0, -12, 12].forEach((y0, i) => {
      const k = (t - i * 0.27) / 0.45;
      if (k < 0 || k > 1) return;
      const y = y0 * S;
      const tip = lerp(R * 0.4, R + 6, out(k * 2));
      alpha(1 - k * 0.8);
      poly(c, 16, y - 1, tip * 0.7, y - 7 * S, tip + 8, y, tip * 0.7, y + 7 * S, 16, y + 1);
      poly('#ffffff', 20, y, tip * 0.7, y - 2, tip + 6, y, tip * 0.7, y + 2);
      ln(tip * 0.4, y - 7, tip * 0.75, y - 7, c, 1.5);
      if (k > 0.3) star(tip + 4, y, 11 * (1.2 - k), '#fffbeb', 4, 0.4);
    });
  },
  // すくい上げた土煙が前へ舞う
  shovel({ t, R, s, c }) {
    alpha((1 - t) * 0.6);
    trail(R * 0.8, 1.2, lerp(1.2, -0.4, out(t * 2)), 12, '#d6d3d1');
    for (let i = 0; i < 9; i++) {
      const a = (rnd(s, i) - 0.5) * 0.9;
      const d = 20 + out(t) * (R + rnd(s, i + 9) * 40);
      alpha((1 - t) * 0.5);
      disc(Math.cos(a) * d, Math.sin(a) * d, 5 + t * 9 + rnd(s, i + 3) * 4, i % 2 ? '#78716c' : c);
    }
  },
  // 左右の大刃が閉じて、一直線の断ち跡が残る
  cutter({ t, R, S, c }) {
    const close = seg(t, 0, 0.36) ** 2;
    const open = lerp(0.85 * Math.min(1.5, S), 0.02, close);
    const fade = 1 - seg(t, 0.6, 1);
    for (const sd of [-1, 1]) {
      alpha(0.25 * fade * (1 - seg(t, 0.36, 0.7)));
      trail(R, sd * 0.85, sd * open, R * 0.4, c);
      alpha(fade);
      ctx.save();
      ctx.translate(14, 0);
      ctx.rotate(sd * open);
      ctx.scale(1, sd);
      const L = R - 14;
      poly('#0f172a', -2, 0, L + 5, 0, L * 0.85, 14, L * 0.4, 22, 0, 18);
      poly('#cbd5e1', 0, 1, L, 1, L * 0.83, 12, L * 0.4, 19, 0, 15);
      poly('#ffffff', 0, 1, L, 1, L * 0.85, 6, 0, 6);
      poly(c, 6, 10, L * 0.7, 10, L * 0.4, 16, 6, 13);
      ctx.restore();
    }
    alpha(fade);
    disc(14, 0, 8, '#475569');
    disc(14, 0, 3, '#f8fafc');
    if (close >= 1) {
      const k = seg(t, 0.36, 1);
      alpha(1 - k);
      poly('#ffffff', 10, 0, R * 0.6, -6 * (1 - k), R * 1.35, 0, R * 0.6, 6 * (1 - k));
      star(R * 0.75, 0, 26 * (1 - k), '#f8fafc', 4, Math.PI / 4, 0.18);
    }
  },
  // 頭上へ振りかぶり、叩きつけて地面を割る
  hammer({ t, R, S, c, s, fx }) {
    const hitT = 0.24;
    const ix = R * 0.6;
    const k = seg(t, hitT, 1);
    if (t >= hitT) {
      alpha(1 - k * 0.9);
      cracks(ix, 0, R * 0.95 * S, s, '#1c1917', 8, 5);
      alpha((1 - k) * 0.9);
      cracks(ix, 0, R * 0.8 * S, s, c, 8, 2);
      alpha(1 - k);
      ring(ix, 0, R * (0.2 + out(k) * 0.75) * S, c, 7 * (1 - k) + 1);
      ring(ix, 0, R * (0.1 + out(k) * 0.45) * S, '#fffbeb', 3);
      if (k < 0.3) { alpha(1 - k / 0.3); star(ix, 0, 40, '#fef3c7', 8, s); }
    }
    // 画面の上方向から振り下ろす
    ctx.rotate(-fx.ang);
    const tx = Math.cos(fx.ang) * ix;
    const ty = Math.sin(fx.ang) * ix;
    const side = Math.cos(fx.ang) < 0 ? -1 : 1;
    const down = Math.atan2(ty, tx);
    const up = -Math.PI / 2 - side * 0.5;
    let diff = down - up;
    while (side > 0 && diff < 0) diff += TAU;
    while (side < 0 && diff > 0) diff -= TAU;
    const sw = seg(t, 0.08, hitT) ** 2;
    const a = up + diff * sw;
    const L = lerp(R * 0.7, ix + 8, sw);
    alpha(1 - seg(t, 0.65, 1));
    if (sw > 0 && k < 0.25) {
      ctx.save();
      alpha(0.5 * (1 - k / 0.25));
      trail(L + 10, up, a, 26, c);
      ctx.restore();
    }
    rot(a, () => {
      box(6, -4, L - 6, 8, '#451a03');
      box(6, -2.5, L - 6, 5, '#b7793f');
      box(L - 16, -24, 30, 48, '#1c1917');
      box(L - 14, -22, 26, 44, '#78716c');
      box(L - 12, -20, 7, 40, '#a8a29e');
      box(L - 14, -5, 26, 10, c);
      box(L - 16, -26, 30, 7, '#cbd5e1');
      box(L - 16, 19, 30, 7, '#cbd5e1');
    });
  },
  // 投げた手元に残る回転の風
  axe({ t, R, c }) {
    alpha(1 - t);
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * TAU) / 3;
      ctx.save();
      ctx.translate(R * 0.6 + t * 14, 0);
      trail(R * 0.5, a, a + 1.5, 6, c);
      ctx.restore();
    }
  },
  // 螺旋の溝が流れる円錐ドリル
  drill({ t, R, S, c, sec }) {
    const L = R * lerp(0.6, 1.05, out(t * 4));
    const w = 15 * S;
    alpha(1 - seg(t, 0.8, 1));
    const base = ctx.globalAlpha;
    alpha(base * 0.35);
    for (let i = 0; i < 3; i++) {
      const x = lerp(20, L, (sec * 5 + i / 3) % 1);
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, 0, 5, w * 1.5 * (1 - (x / L) * 0.6), 0, 0, TAU);
      ctx.stroke();
    }
    alpha(base);
    poly('#1e293b', 14, -w - 2, L + 4, 0, 14, w + 2);
    poly('#cbd5e1', 16, -w, L, 0, 16, w);
    poly('#94a3b8', 16, 0, L, 0, 16, w);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(16, -w);
    ctx.lineTo(L, 0);
    ctx.lineTo(16, w);
    ctx.clip();
    for (let x = ((sec * 160) % 14); x < L + 14; x += 14) ln(x, -w, x + 12, w, '#475569', 4);
    ctx.restore();
    box(10, -w - 2, 8, w * 2 + 4, c);
    star(L, 0, 9 + Math.sin(sec * 60) * 4, '#f7fee7', 4, sec * 20);
  },
  // 大きな丸ノコが弧に沿って走り、切り口が残る
  saw({ t, R, S, c, sec }) {
    const h = 0.85 * Math.min(1.6, S);
    const a = lerp(-h, h, seg(t, 0, 0.75));
    const fade = 1 - seg(t, 0.7, 1);
    alpha(0.3 * fade);
    trail(R, -h, a, R * 0.5, c);
    alpha(fade);
    ring(0, 0, R * 0.72, c, 5, -h, a);
    ring(0, 0, R * 0.72, '#ffffff', 1.5, -h, a);
    for (let b = -h; b < a; b += 0.22) ln(Math.cos(b) * R * 0.72, Math.sin(b) * R * 0.72, Math.cos(b + 0.08) * R * 0.8, Math.sin(b + 0.08) * R * 0.8, '#f8fafc', 1.5);
    const x = Math.cos(a) * R * 0.7;
    const y = Math.sin(a) * R * 0.7;
    const r = 24 * S;
    alpha(0.4 * fade);
    disc(x, y, r + 6, c);
    alpha(fade);
    gear(x, y, r, sec * 40, '#e2e8f0', 14);
    ring(x, y, r * 0.62, c, 3);
  },
  // 銃口の小さな火花と、横へ飛ぶ薬莢
  nailgun({ t, R, c }) {
    alpha(1 - t);
    poly('#fde68a', R, -3, R + 14, 0, R, 3);
    poly(c, R + 2, -2, R + 8, -8, R + 5, 0, R + 8, 8, R + 2, 2);
    box(10 - t * 6, 6 + t * 10, 4, 2, '#fbbf24');
  },
  // 二枚の砥石が周りを回り、接線方向へ火花を散らす
  grinder({ t, R, c, sec, s, fx }) {
    const fade = 1 - seg(t, 0.8, 1);
    const spin = t * TAU * 1.25;
    alpha(0.15 * fade);
    disc(0, 0, R, c);
    alpha(0.5 * fade);
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -sec * 120;
    ring(0, 0, R, c, 2);
    ctx.setLineDash([]);
    const blades = fx.step ? 1 : 2;
    for (let i = 0; i < blades; i++) {
      const a = spin + i * Math.PI;
      alpha(0.6 * fade);
      trail(R * 0.95, a - 2.2, a, R * 0.4, c);
      alpha(fade);
      trail(R * 0.95, a - 1.2, a, 4, '#fdf4ff');
      const x = Math.cos(a) * R * 0.75;
      const y = Math.sin(a) * R * 0.75;
      disc(x, y, 15, '#292524');
      disc(x, y, 13, '#a8a29e');
      ring(x, y, 9, c, 3, sec * 50, sec * 50 + 4);
      disc(x, y, 4, '#f8fafc');
      for (let j = 0; j < 6; j++) {
        const k = (sec * 6 + rnd(s, j + i * 9)) % 1;
        const d = a - Math.PI / 2 + (rnd(s, j) - 0.5) * 0.8;
        const l = 10 + k * 30;
        ln(x + Math.cos(d) * l, y + Math.sin(d) * l, x + Math.cos(d) * (l + 8), y + Math.sin(d) * (l + 8), j % 2 ? '#fde047' : '#fb923c', 2);
      }
    }
  },
  // 横に広いベルトが前後に擦れ、擦り跡と粉が舞う
  sander({ t, R, S, c, s, sec }) {
    const fade = 1 - seg(t, 0.8, 1);
    const h = 0.78 * Math.min(1.5, S);
    const W = R * 0.36 * S;
    alpha(0.18 * fade);
    fan(R, h, c);
    for (let i = 0; i < 12; i++) {
      const y = (rnd(s, i) - 0.5) * 3.2 * W;
      const x = 30 + ((rnd(s, i + 5) + sec * 3) % 1) * (R - 40);
      alpha(0.6 * fade);
      ln(x, y, x + 16, y, '#ffedd5', 1.5);
    }
    for (let i = 0; i < 8; i++) {
      const k = (t * 1.5 + rnd(s, i + 30)) % 1;
      const a = (rnd(s, i + 40) - 0.5) * 2 * h;
      alpha((1 - k) * 0.4 * fade);
      disc(Math.cos(a) * R * (0.7 + k * 0.4), Math.sin(a) * R * (0.7 + k * 0.4), 6 + k * 10, '#d6d3d1');
    }
    alpha(fade);
    ctx.rotate(Math.sin(sec * 22) * 0.3);
    const x = R * 0.62 + Math.sin(sec * 45) * 7;
    ctx.fillStyle = '#431407';
    ctx.beginPath();
    ctx.roundRect(x - 15, -W - 2, 30, W * 2 + 4, 14);
    ctx.fill();
    ctx.fillStyle = '#c2410c';
    ctx.beginPath();
    ctx.roundRect(x - 13, -W, 26, W * 2, 12);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let y = -W - 10 + ((sec * 200) % 10); y < W; y += 10) ln(x - 13, y, x + 13, y + 5, c, 3);
    ctx.restore();
    box(x - 8, -W * 0.5, 14, W, '#f97316');
    box(x - 5, -W * 0.4, 4, W * 0.8, '#ffedd5');
    box(12, -4, x - 24, 8, '#334155');
  },
  // 震えるガイドバーの周りを鎖の刃が回る
  chainsaw({ t, R, S, c, sec, s }) {
    const fade = 1 - seg(t, 0.85, 1);
    const L = R * lerp(0.7, 1, out(t * 5));
    alpha(0.16 * fade);
    fan(R, 0.62 * S, c);
    for (let i = 0; i < 10; i++) {
      const k = (sec * 4 + rnd(s, i)) % 1;
      const sd = i % 2 ? 1 : -1;
      alpha((1 - k) * fade);
      box(L * 0.8 - k * 50, sd * (12 + k * 40 * S * rnd(s, i + 3)), 4, 3, i % 3 ? '#fde047' : c);
    }
    alpha(fade);
    ctx.rotate(Math.sin(sec * 70) * 0.05 + Math.sin(sec * 18) * 0.28);
    const w = 11;
    ctx.lineCap = 'round';
    ln(16, 0, L - w, 0, '#1c1917', w * 2 + 6);
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -sec * 260;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(14, -w - 1, L - 12, w * 2 + 2, w);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ln(18, 0, L - w, 0, c, w * 2 - 4);
    ln(24, 0, L - w - 4, 0, '#7c2d12', 4);
    ctx.lineCap = 'butt';
    box(8, -15, 20, 30, '#1c1917');
    box(10, -13, 16, 26, c);
    box(13, -9, 4, 18, '#ffedd5');
  },
  // 銃口から前へ抜ける二重の衝撃輪と煙
  riveter({ t, R, c }) {
    alpha(1 - t);
    if (t < 0.4) star(26, 0, 20 * (1 - t * 2), '#fef9c3', 6, 0.3, 0.35);
    for (let i = 0; i < 2; i++) {
      const k = out(t * 1.3 - i * 0.25);
      if (k <= 0) continue;
      ctx.strokeStyle = i ? c : '#ffffff';
      ctx.lineWidth = 3 * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.ellipse(24 + k * (R - i * 18), 0, 4 + k * 3, 6 + k * 14, 0, 0, TAU);
      ctx.stroke();
    }
    alpha((1 - t) * 0.4);
    disc(24 + t * 10, -6 - t * 10, 5 + t * 8, '#94a3b8');
    disc(22 + t * 6, 7 + t * 8, 4 + t * 7, '#94a3b8');
  },
  // 目のくらむ閃光と、飛び散る溶接火花
  welder({ t, R, S, c, s, sec }) {
    const h = 0.72 * Math.min(1.6, S);
    const flick = 0.75 + rnd(Math.floor(sec * 40), 1) * 0.25;
    const g = ctx.createRadialGradient(10, 0, 0, 10, 0, R);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, c);
    g.addColorStop(1, 'rgba(103,232,249,0)');
    alpha((1 - t) * 0.7 * flick);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.arc(0, 0, R, -h, h);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 26; i++) {
      const a = (rnd(s, i) - 0.5) * 2 * h;
      const d = 16 + out(t * (0.8 + rnd(s, i + 50) * 0.8)) * R * (0.5 + rnd(s, i + 90) * 0.55);
      const l = 6 + rnd(s, i + 7) * 14;
      alpha(1 - t * 0.8);
      ln(Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * (d + l), Math.sin(a) * (d + l) + t * 6, i % 3 ? '#fde047' : '#ffffff', 2);
    }
    alpha(1 - t);
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * h * 0.6;
      bolt(18, 0, Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, c, 2, Math.floor(sec * 30) + i, 7);
    }
    glow(20, 0, 40, 'rgba(224,252,255,0.9)');
    star(20, 0, 30 * flick, '#ffffff', 4, 0, 0.12);
    star(20, 0, 18 * flick, c, 4, Math.PI / 4, 0.15);
  },
  // ふくらみながら流れる冷気の霧と氷の結晶
  sprayer({ t, R, S, s, sec }) {
    const h = 0.72 * Math.min(1.6, S);
    const fade = 1 - seg(t, 0.6, 1);
    const g = ctx.createRadialGradient(10, 0, 0, 10, 0, R);
    g.addColorStop(0, 'rgba(186,230,253,0.7)');
    g.addColorStop(1, 'rgba(56,189,248,0)');
    alpha(0.45 * fade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.arc(0, 0, R, -h, h);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 26; i++) {
      const k = (sec * 2.2 + rnd(s, i)) % 1;
      const a = (rnd(s, i + 30) - 0.5) * 2 * h;
      const d = 16 + k * Math.min(R, R * (0.3 + t * 2.5));
      alpha((1 - k * 0.7) * 0.8 * fade);
      glow(Math.cos(a) * d, Math.sin(a) * d, 12 + k * 36, i % 2 ? 'rgba(240,249,255,0.95)' : 'rgba(56,189,248,0.95)');
    }
    for (let i = 0; i < 12; i++) {
      const k = (sec * 2.8 + rnd(s, i + 60)) % 1;
      const a = (rnd(s, i + 80) - 0.5) * 1.8 * h;
      const x = Math.cos(a) * (20 + k * R * 0.95);
      const y = Math.sin(a) * (20 + k * R * 0.95);
      alpha((1 - k * 0.7) * fade);
      const r = 3 + k * 5;
      for (let j = 0; j < 3; j++) {
        const b = (j * Math.PI) / 3 + sec * 4 + i;
        ln(x - Math.cos(b) * r, y - Math.sin(b) * r, x + Math.cos(b) * r, y + Math.sin(b) * r, '#ffffff', 1.5);
      }
    }
  },
  // うねる水流と、先端で弾けるしぶき
  washer({ t, R, S, c, s, sec }) {
    const fade = 1 - seg(t, 0.8, 1);
    const L = R * out(t * 6);
    const w = 15 * S;
    const stream = (width: number, col: string, ph: number) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let x = 18; x <= L; x += 10) ctx.lineTo(x, -(width * (0.4 + (x / R) * 0.8)) + Math.sin(x * 0.15 - sec * 40 + ph) * 2.5);
      for (let x = L; x >= 18; x -= 10) ctx.lineTo(x, width * (0.4 + (x / R) * 0.8) + Math.sin(x * 0.13 - sec * 36 + ph) * 2.5);
      ctx.closePath();
      ctx.fill();
    };
    alpha(0.55 * fade);
    stream(w * 1.3, '#2563eb', 0);
    alpha(0.85 * fade);
    stream(w * 0.85, c, 2);
    alpha(fade);
    stream(w * 0.3, '#eff6ff', 4);
    for (let i = 0; i < 10; i++) {
      const x = 20 + ((rnd(s, i) + sec * 5) % 1) * Math.max(1, L - 30);
      const y = (rnd(s, i + 10) - 0.5) * w * 1.6;
      ln(x, y, x + 14, y, '#dbeafe', 2);
    }
    for (let i = 0; i < 14; i++) {
      const k = (sec * 3.5 + rnd(s, i + 20)) % 1;
      const a = (rnd(s, i + 40) - 0.5) * 4.4;
      const d = k * 40 * S;
      alpha((1 - k) * fade);
      disc(L + Math.cos(a) * d * 0.6, Math.sin(a) * d, 3.5 - k * 2, i % 2 ? '#ffffff' : '#93c5fd');
    }
  },
  // 巻き上げで手元に立つ火花
  winch({ t, R, c }) {
    alpha(1 - t);
    ring(14, 0, R * (1 - t), c, 3);
  },
  // 噴き出す炎の舌と立ちのぼる煙
  burner({ t, R, s }) {
    for (let i = 0; i < 7; i++) {
      const k = clamp01(t * 1.2 - i * 0.05);
      const y = (rnd(s, i) - 0.5) * 16 * k;
      alpha((1 - k) * 0.9);
      disc(22 + k * R, y, 4 + k * 9, k < 0.3 ? '#fef08a' : k < 0.6 ? '#fb923c' : '#dc2626');
    }
    alpha((1 - t) * 0.35);
    disc(26 + t * 20, -t * 14, 8 + t * 10, '#57534e');
  },
  // 地面から次々に突き上がるピストン
  jack({ t, R, S, c, fx }) {
    ctx.rotate(-fx.ang);
    const ca = Math.cos(fx.ang);
    const sa = Math.sin(fx.ang);
    const cx = ca * R * 0.55;
    const cy = sa * R * 0.55;
    const k = seg(t, 0.18, 1);
    if (k > 0) {
      alpha(1 - k);
      ctx.strokeStyle = c;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, R * (0.3 + out(k) * 0.8) * S, R * (0.2 + out(k) * 0.5) * S, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, R * (0.2 + out(k) * 0.5), R * (0.12 + out(k) * 0.3), 0, 0, TAU);
      ctx.stroke();
    }
    const spots: [number, number, number][] = [[0.55, 0, 1.3], [0.85, -0.5, 0.9], [0.85, 0.5, 0.9], [0.5, -1, 0.8], [0.5, 1, 0.8], [1, 0, 0.8]];
    const list = spots.map(([d, o, z], i) => {
      const a = fx.ang + o * Math.min(1.4, S);
      return { x: Math.cos(a) * R * d, y: Math.sin(a) * R * d, z, i };
    }).sort((p, q) => p.y - q.y);
    for (const { x, y, z, i } of list) {
      const st = 0.14 + i * 0.03;
      const up = out(seg(t, st, st + 0.1)) * (1 - seg(t, 0.6, 0.95));
      alpha(1 - seg(t, 0.8, 1));
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(x, y, 14 * z, 7 * z, 0, 0, TAU);
      ctx.fill();
      if (up <= 0) continue;
      const H = 44 * z * up;
      box(x - 5 * z, y - H, 10 * z, H, '#cbd5e1');
      box(x - 3 * z, y - H, 3 * z, H, '#ffffff');
      box(x - 10 * z, y - H * 0.45, 20 * z, H * 0.45, c);
      box(x - 7 * z, y - H * 0.45, 4 * z, H * 0.45, '#ffe4e6');
      box(x - 13 * z, y - H - 6 * z, 26 * z, 8 * z, '#334155');
      box(x - 12 * z, y - H - 6 * z, 24 * z, 3 * z, '#facc15');
      if (t < st + 0.3) {
        alpha(1 - seg(t, st, st + 0.3));
        ln(x - 16 * z, y - H, x - 16 * z, y - H - 16, '#ffffff', 2);
        ln(x + 16 * z, y - H, x + 16 * z, y - H - 16, '#ffffff', 2);
      }
    }
  },
  // 電極の間で弾けるアーク
  stunner({ t, R, c, sec, s }) {
    alpha(1 - t);
    const f = Math.floor(sec * 60) + s;
    glow(R - 6, 0, 18, 'rgba(253,224,71,0.8)');
    bolt(R - 8, -8, R - 6, 8, c, 2, f, 5);
    bolt(R - 8, 0, R + 12, (rnd(f, 2) - 0.5) * 16, c, 1.5, f + 1, 4);
  },
  // 磁力線が内側へ吸い込まれ、そのあと放電が弾ける
  magnet({ t, R, c, s, sec, fx }) {
    const burst = 0.4;
    const pull = seg(t, 0, burst);
    if (t < burst) {
      if (!fx.step) {
        for (let i = 0; i < 3; i++) {
          const k = (pull * 1.5 + i / 3) % 1;
          alpha(k * 0.8);
          ctx.setLineDash([14, 10]);
          ring(0, 0, lerp(R + 50, 20, k), i % 2 ? '#93c5fd' : '#fca5a5', 3);
          ctx.setLineDash([]);
        }
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + rnd(s, i);
          const d = lerp(R + 50, 24, out(pull));
          alpha(0.9);
          ln(Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * (d + 14), Math.sin(a) * (d + 14), '#c7d2fe', 2);
        }
      }
    } else {
      const k = seg(t, burst, 1);
      alpha((1 - k) * 0.35);
      disc(0, 0, R, c);
      alpha(1 - k);
      ring(0, 0, R * lerp(0.4, 1, out(k * 2)), '#e0e7ff', 5 * (1 - k) + 1);
      const f = Math.floor(sec * 25);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + rnd(s + f, i) * 0.5;
        bolt(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * R, Math.sin(a) * R, c, 2.5, f + i * 3 + s, 9);
      }
    }
    if (!fx.step) {
      alpha(1 - seg(t, 0.8, 1));
      ctx.rotate(-fx.ang);
      drawTool('magnet', 0, -26, 26 + Math.sin(t * Math.PI) * 8);
    }
  },
  // 敵から敵へ枝分かれしながら渡る稲妻
  coil({ t, c, s, sec, fx }) {
    const pts = fx.pts ?? [];
    const f = Math.floor(sec * 30) + s;
    alpha(1 - seg(t, 0.5, 1));
    for (let i = 1; i < pts.length; i++) {
      if (t < (i - 1) * 0.06) break;
      const a = pts[i - 1];
      const b = pts[i];
      bolt(a.x, a.y, b.x, b.y, c, 4, f + i, 12);
      bolt(a.x, a.y, b.x, b.y, '#818cf8', 1.5, f + i + 50, 16);
      const mx = lerp(a.x, b.x, 0.5);
      const my = lerp(a.y, b.y, 0.5);
      const br = rnd(f, i) * TAU;
      bolt(mx, my, mx + Math.cos(br) * 26, my + Math.sin(br) * 26, c, 1.5, f + i + 9, 5);
      glow(b.x, b.y, 26, 'rgba(196,181,253,0.8)');
      star(b.x, b.y, 14, '#ffffff', 6, f, 0.3);
    }
    if (pts[0]) glow(pts[0].x, pts[0].y, 22, 'rgba(233,213,255,0.9)');
  },
  // 設置した足元に広がる照準マーク
  turret({ t, R, c }) {
    alpha(1 - t);
    const r = R * lerp(1.4, 0.7, out(t));
    for (let i = 0; i < 4; i++) rot((i * Math.PI) / 2 + Math.PI / 4, () => {
      ln(r, -6, r, 6, c, 3);
      ln(r, 0, r + 6, 0, c, 3);
    });
    alpha((1 - t) * 0.4);
    for (let i = 0; i < 6; i++) disc(Math.cos(i) * R * t, Math.sin(i) * R * t, 5, '#a1a1aa');
  },
  laser({ t, R, c }) {
    alpha(1 - t);
    ring(16, 0, R * t, c, 2);
  },
  // 合図の指さしと、上へ伸びる光
  crane({ t, R, c, fx }) {
    alpha(1 - t);
    for (let i = 0; i < 3; i++) {
      const x = 18 + i * 10 + t * 10;
      ln(x, -7, x + 6, 0, '#facc15', 3);
      ln(x, 7, x + 6, 0, '#facc15', 3);
    }
    ctx.rotate(-fx.ang);
    alpha((1 - t) * 0.6);
    ln(0, -20 - t * 30, 0, -20 - t * 30 - R, c, 3);
  },
};

// ── 弾 ──
const SHOTS: Partial<Record<WeaponType, (pr: Projectile, age: number) => void>> = {
  pipe(pr, age) {
    const w = 15 + Math.min(1, age * 5) * 3;
    const base = age > 0.7 ? Math.max(0, (1 - age) / 0.3) : 1;
    alpha(base * 0.25);
    ctx.save(); ctx.translate(-9, 0); crescent(w * 0.85, 14, 6, '#c7d2fe'); ctx.restore();
    alpha(base);
    ctx.save(); ctx.translate(-1, 0); crescent(w, 16, 8, '#b4b8f5'); ctx.restore();
    crescent(w, 16, 4.5, pr.color);
  },
  // 放物線を描いて回る瓦礫
  shovel(pr, age) {
    const lift = Math.sin(age * Math.PI) * 16;
    alpha(0.3);
    ln(-22, 0, -6, 0, '#a8a29e', 5);
    alpha(1);
    ctx.rotate(-Math.atan2(pr.vy, pr.vx));
    ctx.translate(0, -lift);
    ctx.rotate(pr.rot * 0.8);
    poly('#292524', -9, -4, -3, -10, 7, -7, 10, 2, 4, 9, -6, 7);
    poly('#78716c', -7, -3, -2, -8, 6, -5, 8, 2, 3, 7, -5, 5);
    poly(pr.color, -6, -3, -2, -7, 5, -5, 0, 0);
    box(2, 2, 3, 3, '#44403c');
  },
  // 残像を引いて回る斧
  axe(pr) {
    alpha(0.25);
    disc(0, 0, 20, pr.color);
    alpha(0.8);
    trail(21, pr.rot - 2.6, pr.rot, 9, pr.color);
    trail(21, pr.rot + Math.PI - 2, pr.rot + Math.PI, 5, '#fee2e2');
    alpha(1);
    drawTool('axe', 0, 0, 38, pr.rot * 1.2);
  },
  // 細い釘と光の尾
  nailgun(pr) {
    alpha(0.3);
    ln(-26, 0, 0, 0, pr.color, 3);
    alpha(1);
    poly('#f8fafc', -8, -1.5, 6, -1.5, 11, 0, 6, 1.5, -8, 1.5);
    box(-10, -3.5, 2.5, 7, pr.color);
  },
  // 赤熱した太い鋲と空気の渦
  riveter(pr) {
    const g = ctx.createLinearGradient(-60, 0, 0, 0);
    g.addColorStop(0, 'rgba(251,146,60,0)');
    g.addColorStop(1, 'rgba(253,186,116,0.8)');
    ctx.fillStyle = g;
    ctx.fillRect(-60, -4, 60, 8);
    alpha(0.5);
    for (let i = 1; i < 4; i++) {
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(-i * 13 - (pr.rot % 1) * 10, 0, 3, 5 + i * 2, 0, 0, TAU);
      ctx.stroke();
    }
    alpha(1);
    box(-12, -6, 6, 12, '#64748b');
    box(-7, -3.5, 14, 7, '#e2e8f0');
    poly('#fdba74', 7, -3.5, 14, 0, 7, 3.5);
  },
  // ワイヤーにつながった鉤爪
  winch(pr) {
    const p = casterOf(pr.shot!.cast.pet);
    const a = Math.atan2(pr.vy, pr.vx);
    ctx.save();
    ctx.rotate(-a);
    const k = pr.shot!.size * (SHOT_SCALE.winch ?? 1);
    const dx = (p.x - pr.x) / k;
    const dy = (p.y - pr.y) / k;
    ln(0, 0, dx, dy, '#1c1917', 5);
    ln(0, 0, dx, dy, '#a8a29e', 2.5);
    ctx.setLineDash([4, 8]);
    ctx.lineDashOffset = pr.rot * 4;
    ln(0, 0, dx, dy, pr.color, 2.5);
    ctx.setLineDash([]);
    ctx.restore();
    if (pr.shot!.returning) ctx.rotate(Math.PI);
    ctx.lineCap = 'round';
    for (const [col, w] of [['#1c1917', 7], ['#e2e8f0', 4]] as const) {
      ln(-8, 0, 8, 0, col, w);
      ring(4, -6, 6, col, w, 0, Math.PI * 1.1);
      ring(4, 6, 6, col, w, -Math.PI * 1.1, 0);
    }
    ctx.lineCap = 'butt';
    box(-10, -4, 6, 8, pr.color);
  },
  // 尾を引いて燃える火球
  burner(pr) {
    glow(0, 0, 28, 'rgba(251,146,60,0.6)');
    for (let i = 6; i >= 1; i--) {
      const w = Math.sin(pr.rot * 1.5 + i) * 3;
      alpha(0.9 - i * 0.12);
      disc(-i * 6, w, 10 - i * 1.2, i > 4 ? '#b91c1c' : i > 2 ? '#f97316' : '#fbbf24');
    }
    alpha(1);
    disc(0, 0, 11, '#ea580c');
    disc(2, 0, 8, '#fbbf24');
    disc(3, 0, 4.5, '#fffbeb');
  },
  // 二本の導線に引かれる電極と電弧
  stunner(pr, age) {
    const f = Math.floor(pr.rot * 3);
    alpha(0.5);
    const L = Math.min(120, age * pr.maxLife * 460);
    ln(-L, -2, 0, -5, '#a16207', 1);
    ln(-L, 2, 0, 5, '#a16207', 1);
    alpha(1);
    glow(0, 0, 18, 'rgba(253,224,71,0.7)');
    bolt(0, -7, 4, 7, pr.color, 2, f, 5);
    bolt(-18, 0, 6, 0, '#fef08a', 1.5, f + 7, 5);
    disc(2, -6, 3, '#f8fafc');
    disc(2, 6, 3, '#f8fafc');
  },
  // 緑の曳光弾
  turret(pr) {
    alpha(0.35);
    ln(-20, 0, 0, 0, pr.color, 5);
    alpha(1);
    ctx.lineCap = 'round';
    ln(-7, 0, 4, 0, pr.color, 4);
    ln(-3, 0, 4, 0, '#f0fdf4', 2);
  },
};

/** 小さすぎて見えにくい弾を大きく描く */
const SHOT_SCALE: Partial<Record<WeaponType, number>> = { nailgun: 1.2, riveter: 1.3, stunner: 1.4, turret: 1.3, burner: 1.15 };

// ── 着弾 ──
const HITS: Partial<Record<WeaponType, (a: A) => void>> = {
  shovel({ t, R, s }) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rnd(s, i);
      const d = out(t) * R * 1.4;
      alpha(1 - t);
      box(Math.cos(a) * d - 2, Math.sin(a) * d - 2, 5, 4, i % 2 ? '#a8a29e' : '#57534e');
    }
    alpha((1 - t) * 0.4);
    disc(0, 0, R * (0.5 + t), '#a8a29e');
  },
  axe({ t, R, c }) {
    alpha(1 - t);
    const L = R * 1.6;
    poly(c, -L, -L * 0.6, 2, -4, L, L * 0.6, -2, 4);
    poly('#ffffff', -L * 0.8, -L * 0.48, 1, -1.5, L * 0.8, L * 0.48, -1, 1.5);
  },
  nailgun({ t, R, c }) {
    alpha(1 - t);
    for (const a of [-0.7, 0, 0.7]) {
      const b = Math.PI + a;
      ln(Math.cos(b) * R * t, Math.sin(b) * R * t, Math.cos(b) * (R * t + 7), Math.sin(b) * (R * t + 7), c, 2);
    }
    disc(0, 0, 4 * (1 - t), '#ffffff');
  },
  riveter({ t, R, c }) {
    alpha(1 - t);
    poly('#fed7aa', -6, -5 * (1 - t), R * 3, 0, -6, 5 * (1 - t));
    ctx.strokeStyle = c;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, R * (0.6 + t), 0, 0, TAU);
    ctx.stroke();
  },
  winch({ t, R, c }) {
    alpha(1 - t);
    const r = R * (1.5 - out(t));
    for (let i = 0; i < 4; i++) rot((i * TAU) / 4 + t * 2, () => ring(0, 0, r, c, 3, -0.5, 0.5));
  },
  // 火球がふくらみ、黒煙が残る
  burner({ t, R, s }) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rnd(s, i);
      const d = R * 0.55 * out(t);
      alpha((1 - t) * 0.5);
      disc(Math.cos(a) * d, Math.sin(a) * d - t * 16, R * (0.25 + t * 0.2), '#44403c');
    }
    alpha(1 - t);
    ring(0, 0, R * out(t * 1.6), '#fb923c', 8 * (1 - t) + 1);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + rnd(s, i + 9);
      const d = R * 0.45 * out(t * 1.5);
      const r = R * 0.38 * (1 - t);
      disc(Math.cos(a) * d, Math.sin(a) * d, r, '#ea580c');
      disc(Math.cos(a) * d, Math.sin(a) * d, r * 0.65, '#fbbf24');
    }
    disc(0, 0, R * 0.5 * (1 - t * 1.2), '#fef9c3');
  },
  stunner({ t, R, c, s, sec }) {
    alpha(1 - t);
    const f = Math.floor(sec * 40) + s;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rnd(f, i);
      bolt(0, 0, Math.cos(a) * R * 1.4, Math.sin(a) * R * 1.4, c, 1.8, f + i, 5);
    }
  },
  turret({ t, R, c }) {
    alpha(1 - t);
    star(0, 0, R * (1 - t * 0.5), c, 4, 0.78, 0.25);
    disc(0, 0, 3, '#ffffff');
  },
  laser({ t, R, c }) {
    alpha(1 - t);
    glow(0, 0, R * 1.5, 'rgba(251,113,133,0.8)');
    ln(0, -R * 1.6, 0, R * 1.6, c, 5 * (1 - t) + 1);
    ln(0, -R * 1.4, 0, R * 1.4, '#ffffff', 2);
  },
  // 放射状の地割れと土煙の輪
  crane({ t, R, s, c }) {
    alpha(1 - t * 0.9);
    cracks(0, 0, R * 1.15, s, '#0c0a09', 10, 6);
    alpha(1 - t);
    cracks(0, 0, R, s, c, 10, 1.5);
    ring(0, 0, R * lerp(0.4, 1.15, out(t)), '#f5f5f4', 8 * (1 - t) + 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const d = R * lerp(0.5, 1.05, out(t));
      alpha((1 - t) * 0.5);
      disc(Math.cos(a) * d, Math.sin(a) * d, 10 + t * 12, '#a8a29e');
    }
  },
};

function drawZap(pts: Point[], c: string, w: number, seed: number, t: number) {
  alpha(1 - t);
  for (let i = 1; i < pts.length; i++) bolt(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, c, w, seed + i + Math.floor(t * 5), 8);
}

/** 処理したら true */
export function drawSkillFx(fx: SkillFx): boolean {
  const t = 1 - fx.life / fx.maxLife;
  const seed = fx.seed ?? 0;
  if (fx.kind === 'zap') {
    ctx.save();
    drawZap(fx.pts ?? [], fx.color, fx.radius, seed, t);
    ctx.restore();
    return true;
  }
  if (fx.kind === 'quake') {
    ctx.save();
    ctx.translate(fx.x, fx.y);
    const r = fx.radius * out(t);
    alpha((1 - t) * 0.2);
    disc(0, 0, r, fx.color);
    alpha(1 - t);
    ring(0, 0, r, fx.color, 8 * (1 - t) + 1);
    ring(0, 0, r * 0.75, '#ffffff', 2);
    for (let i = 0; i < 12; i++) rot((i / 12) * TAU, () => ln(r * 0.8, 0, r * 1.1, 0, fx.color, 2));
    ctx.restore();
    return true;
  }
  if ((fx.kind !== 'tool' && fx.kind !== 'hit') || !fx.tool) return false;
  const draw = fx.kind === 'tool' ? ANIMS[fx.tool] : HITS[fx.tool];
  const o = fx.follow ? casterOf(fx.byPet) : fx;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(fx.ang);
  const a: A = { t, R: fx.radius, S: fx.size ?? 1, c: fx.color, s: seed, fx, sec: t * fx.maxLife };
  if (draw) draw(a);
  else { alpha(1 - t); ring(0, 0, fx.radius * t, fx.color, 2); }
  ctx.restore();
  return true;
}

export function drawShot(pr: Projectile): boolean {
  const draw = pr.shot && SHOTS[pr.kind as WeaponType];
  if (!draw) return false;
  ctx.save();
  ctx.translate(pr.x, pr.y);
  ctx.rotate(Math.atan2(pr.vy, pr.vx));
  const k = pr.shot!.size * (SHOT_SCALE[pr.kind as WeaponType] ?? 1);
  ctx.scale(k, k);
  draw(pr, clamp01(1 - pr.life / pr.maxLife));
  ctx.restore();
  return true;
}

// ── その場に残る技 ──
function drawField(f: SkillField, ground: boolean) {
  const c = f.cast.w.color;
  const k = clamp01(f.t / f.dur);
  const fade = Math.min(1, (f.dur - f.t) * 4, f.t * 8 + 0.01);
  switch (f.kind) {
    case 'frost':
      if (!ground) return;
      alpha(0.7 * fade);
      glow(0, 0, f.r * 1.2, 'rgba(125,211,252,0.55)');
      alpha(0.5 * fade);
      for (let i = 0; i < 7; i++) {
        const a = rnd(f.x, i) * TAU;
        const d = f.r * 0.8 * rnd(f.y, i);
        star(Math.cos(a) * d, Math.sin(a) * d, 6, '#f0f9ff', 3, a, 0.25);
      }
      return;
    case 'pillar': {
      if (ground) {
        alpha(0.5 * fade);
        glow(0, 0, f.r * 1.4, 'rgba(249,115,22,0.9)');
        return;
      }
      alpha(fade);
      const H = 70 * out(f.t * 5);
      for (const [col, w, hh] of [['#dc2626', 1, 1], ['#f97316', 0.72, 0.85], ['#fde047', 0.4, 0.6]] as const) {
        for (let i = -1; i <= 1; i++) {
          const x = i * f.r * 0.4 * w;
          const h = H * hh * (i ? 0.65 : 1) * (0.85 + Math.sin(f.t * 25 + i * 2) * 0.15);
          const b = f.r * 0.45 * w;
          const sway = Math.sin(f.t * 18 + i) * 5;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(x - b, 6);
          ctx.quadraticCurveTo(x - b, -h * 0.5, x + sway, -h);
          ctx.quadraticCurveTo(x + b, -h * 0.5, x + b, 6);
          ctx.closePath();
          ctx.fill();
        }
      }
      for (let i = 0; i < 5; i++) {
        const q = (f.t * 1.5 + i / 5) % 1;
        box((rnd(i, 3) - 0.5) * f.r * 1.4, -q * H * 1.3, 3, 3, '#fde047');
      }
      return;
    }
    case 'turret': {
      if (ground) {
        alpha(0.12 * fade);
        ctx.setLineDash([6, 10]);
        ring(0, 0, f.r, c, 2);
        ctx.setLineDash([]);
        alpha(0.8 * fade);
        ring(0, 0, 17, c, 2, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k));
        return;
      }
      const pop = out(f.t * 4);
      alpha(Math.min(1, (f.dur - f.t) * 4));
      ctx.scale(pop, pop);
      for (let i = 0; i < 3; i++) rot((i / 3) * TAU + 0.5, () => ln(0, 0, 14, 0, '#334155', 5));
      disc(0, 0, 11, '#0f172a');
      rot(f.ang, () => {
        const back = -(f.k ?? 0) * 40;
        box(4 + back, -6, 16, 4, '#cbd5e1');
        box(4 + back, 2, 16, 4, '#cbd5e1');
        box(-10, -9, 18, 18, '#0f172a');
        box(-8, -7, 14, 14, c);
        box(-6, -5, 8, 3, '#f0fdf4');
        if ((f.k ?? 0) > 0.04) star(24, 0, 10, '#fef08a', 5, f.t * 9);
      });
      disc(0, 0, 3.5, '#14532d');
      return;
    }
    case 'laser': {
      if (ground) return;
      const a = laserAngle(f);
      const len = rayLength(f, a, f.r);
      const S = sizeOf(f.cast.w);
      const dir = f.k ?? 1;
      const swept = Math.min(0.5, k * 1.1);
      alpha(0.12 * fade);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, len, a - dir * swept, a, dir < 0);
      ctx.closePath();
      ctx.fill();
      alpha(0.5 * fade);
      ring(0, 0, len, c, 4, Math.min(a, a - dir * swept), Math.max(a, a - dir * swept));
      rot(a, () => {
        const w = (9 + Math.sin(f.t * 80) * 1.5) * S;
        alpha(0.3 * fade);
        box(20, -w * 1.5, len - 20, w * 3, c);
        alpha(0.9 * fade);
        box(20, -w * 0.7, len - 20, w * 1.4, c);
        alpha(fade);
        box(20, -w * 0.28, len - 20, w * 0.56, '#ffffff');
        for (let i = 0; i < 4; i++) {
          const x = 24 + ((f.t * 4 + i / 4) % 1) * Math.max(1, len - 30);
          ln(x, -w, x + 6, 0, '#ffffff', 1.5);
          ln(x, w, x + 6, 0, '#ffffff', 1.5);
        }
        glow(len, 0, 30 * S, 'rgba(255,228,230,0.9)');
        star(len, 0, 16 * S, '#ffffff', 6, f.t * 20);
        glow(22, 0, 18, 'rgba(255,228,230,0.9)');
      });
      return;
    }
    case 'crane': {
      if (f.t < 0) return;
      const fall = clamp01(f.t / CRANE_FALL);
      if (ground) {
        if (fall >= 1) return;
        alpha(0.15 + fall * 0.2);
        disc(0, 0, f.r, '#000000');
        alpha(0.8);
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = f.t * 60;
        ring(0, 0, f.r, '#facc15', 2.5);
        ctx.setLineDash([]);
        ring(0, 0, f.r * fall, c, 2);
        alpha(0.3 + fall * 0.4);
        disc(0, 0, f.r * 0.45 * (0.4 + fall * 0.6), '#000000');
        return;
      }
      const after = seg(f.t, CRANE_FALL, f.dur);
      const lift = fall < 1 ? (1 - fall * fall) * 320 : Math.sin(Math.min(1, after * 2) * Math.PI) * 14;
      const r = f.r * 0.45;
      alpha(1 - seg(after, 0.6, 1));
      const y = -lift - r * 0.5;
      for (let i = 0; i < 14; i++) {
        const cy = y - r - i * 12;
        ctx.strokeStyle = i % 2 ? '#71717a' : '#a1a1aa';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, cy, i % 2 ? 2 : 4.5, 6, 0, 0, TAU);
        ctx.stroke();
      }
      if (fall < 1) {
        ctx.save();
        alpha(0.4);
        for (const o of [-0.7, 0, 0.7]) ln(o * r, y - r - 10, o * r, y - r - 70, '#e7e5e4', 2);
        ctx.restore();
      }
      const sq = after > 0 && after < 0.2 ? 1 - after / 0.2 : 0;
      ctx.translate(0, y);
      ctx.scale(1 + sq * 0.15, 1 - sq * 0.15);
      box(-8, -r - 8, 16, 12, '#eab308');
      disc(0, 0, r + 2, '#0c0a09');
      disc(0, 0, r, '#3f3f46');
      disc(-r * 0.15, -r * 0.15, r * 0.78, '#52525b');
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.clip();
      box(-r, r * 0.2, r * 2, r * 0.28, '#eab308');
      for (let x = -r; x < r; x += 12) poly('#18181b', x, r * 0.48, x + 5, r * 0.2, x + 10, r * 0.2, x + 5, r * 0.48);
      ctx.restore();
      disc(-r * 0.4, -r * 0.42, r * 0.2, '#d4d4d8');
      return;
    }
  }
}

export function drawFields(ground: boolean) {
  for (const f of state.fields) {
    ctx.save();
    ctx.translate(f.x, f.y);
    drawField(f, ground);
    ctx.restore();
  }
}
