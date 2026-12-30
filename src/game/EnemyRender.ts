import type { Enemy, EnemyKind, Projectile } from '../types/index.ts';
import { blocksHit } from './EnemyMoves.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

const TAU = Math.PI * 2;
function box(x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}
function disc(x: number, y: number, r: number, c: string, ry = r) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, TAU);
  ctx.fill();
}
function poly(c: string, ...p: number[]) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath();
  ctx.fill();
}
function ln(x1: number, y1: number, x2: number, y2: number, c: string, w = 2) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function eyes(y: number, gap: number, c: string, s = 3) {
  box(-gap - s / 2, y, s, s, c);
  box(gap - s / 2, y, s, s, c);
}
/** 人型の胴と頭 */
function worker(body: string, skin = '#d6b48c') {
  box(-6, 5, 5, 6, '#1c1917');
  box(1, 5, 5, 6, '#1c1917');
  box(-8, -4, 16, 11, body);
  box(-5, -12, 10, 9, skin);
  eyes(-9, 2.5, '#18181b', 2);
}

/** k は構えの進み具合（0〜1） */
type Draw = (e: Enemy, col: string, k: number, t: number) => void;

const LOOKS: Partial<Record<EnemyKind, Draw>> = {
  rat(e, col, _k, t) {
    ctx.scale(state.player.x < e.x ? -1 : 1, 1);
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 2);
    ctx.quadraticCurveTo(-14, 6 + Math.sin(t * 14) * 4, -16, -2);
    ctx.stroke();
    disc(-1, 1, 8, col, 6);
    poly(col, 4, -4, 13, 2, 4, 6);
    disc(2, -5, 3.5, '#fda4af');
    box(6, -1, 3, 3, '#ef4444');
    box(-6, -1, 6, 2, '#57534e');
    box(12, 1, 2, 2, '#18181b');
  },
  trolley(_e, col, k, t) {
    if (k > 0) ctx.translate(Math.sin(t * 70) * 1.5, 0);
    disc(-6, -9, 5, '#57534e');
    disc(2, -11, 6, '#78716c');
    disc(8, -8, 4, '#57534e');
    poly('#292524', -15, -9, 15, -9, 11, 9, -11, 9);
    poly(col, -13, -7, 13, -7, 9.5, 7, -9.5, 7);
    box(-12, -3, 24, 3, '#facc15');
    for (let x = -10; x < 10; x += 7) box(x, -3, 3, 3, '#1c1917');
    disc(-7, 10, 4, '#18181b');
    disc(7, 10, 4, '#18181b');
    disc(-7, 10, 1.5, '#a1a1aa');
    disc(7, 10, 1.5, '#a1a1aa');
    eyes(2, 5, k > 0 ? '#ffffff' : '#fca5a5');
  },
  conductor(_e, col, k, t) {
    ctx.globalAlpha = 0.85;
    const w = Math.sin(t * 6) * 2;
    poly(col, -8, -4, 8, -4, 9, 10, 5, 8 + w, 2, 13, -2, 8 - w, -5, 12, -9, 8);
    disc(0, -7, 7, '#ccfbf1');
    ctx.globalAlpha = 1;
    box(-8, -16, 16, 6, '#1e3a8a');
    box(-10, -11, 20, 2.5, '#0f172a');
    box(-2, -15, 4, 3, '#facc15');
    eyes(-7, 3, '#134e4a');
    box(-1, 0, 2, 2, '#facc15');
    box(-1, 4, 2, 2, '#facc15');
    if (k > 0) for (let i = -1; i <= 1; i++) box(i * 9 - 3, -24 - k * 4 + Math.abs(i) * 3, 6, 4, '#fde7c7');
  },
  shield(e, col) {
    worker('#1e3a8a');
    box(-6, -15, 12, 5, col);
    box(-7, -11, 14, 2, '#0f172a');
    box(-8, 3, 16, 2, '#0f172a');
    const a = e.act?.ang ?? Math.PI / 2;
    const up = blocksHit(e);
    ctx.save();
    ctx.rotate(a);
    if (!up) ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 14, -0.9, 0.9);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.stroke();
    box(12, -5, 4, 10, '#e0f2fe');
    ctx.restore();
  },
  crawler(e, col, _k, t) { // 暴走ラジコン
    const dx = state.player.x - e.x, dy = state.player.y - e.y;
    const sway = Math.hypot(dx, dy) > 60 ? Math.sin(state.time * 7 + e.id) * 0.5 : 0;
    ctx.rotate(Math.atan2(dy, dx) + sway);
    for (const [x, y] of [[-10, -11], [4, -11], [-10, 7], [4, 7]]) box(x, y, 7, 4, '#18181b');
    poly('#0c4a6e', -13, -8, 9, -8, 14, -4, 14, 4, 9, 8, -13, 8);
    poly(col, -11, -6, 8, -6, 12, -3, 12, 3, 8, 6, -11, 6);
    box(-11, -1.5, 23, 3, '#f472b6');
    box(-3, -4.5, 8, 9, '#1e1b4b');
    box(2, -3.5, 2, 7, '#a5f3fc');
    box(-14, -9, 4, 18, '#f8fafc');
    ln(-6, 0, -16, Math.sin(t * 20) * 3, '#e4e4e7', 1.2);
    disc(-16, Math.sin(t * 20) * 3, 2, '#fde047');
  },
  bomber(e, col, _k, t) { // ドットボム
    const near = Math.hypot(state.player.x - e.x, state.player.y - e.y) < 90;
    const on = Math.floor(t * (near ? 14 : 4)) % 2 === 0;
    const st = Math.floor(t * 8) % 2 ? 2 : 0;
    box(-8, 8 + st, 6, 4, '#fde047');
    box(2, 10 - st, 6, 4, '#fde047');
    const body = on && near ? '#ef4444' : col;
    box(-8, -10, 16, 22, '#18181b');
    box(-12, -6, 24, 14, '#18181b');
    box(-10, -8, 20, 18, '#18181b');
    box(-6, -8, 12, 18, body);
    box(-10, -4, 20, 10, body);
    box(-8, -6, 16, 14, body);
    box(-7, -5, 4, 4, '#ffedd5');
    box(-3, -14, 6, 4, '#a1a1aa');
    box(2, -17, 4, 3, '#d6d3d1');
    box(5, -21, 5, 5, on ? '#fef08a' : '#f97316');
    box(6, -23, 3, 9, on ? '#ffffff' : '#fde047');
    eyes(-2, 4, '#18181b', 4);
  },
  plumber(_e, col, k) { // ホッケー番
    worker(col);
    box(-8, 0, 16, 3, '#f8fafc');
    box(-1, -4, 2, 11, '#1e3a8a');
    box(-6, -15, 12, 4, '#1e293b');
    box(-7, -12, 14, 2, '#f472b6');
    box(3, -2, 3, 2, '#fde047');
    const mx = 11 - k * 3, my = 3 - k * 12;
    disc(mx, my, 7, '#18181b');
    disc(mx, my, 6, '#ef4444');
    disc(mx, my - 1, 3, '#fca5a5');
    if (k > 0) disc(-11, -8 - k * 4, 4, '#67e8f9');
  },
  steamer(_e, col, k, t) { // 暴走両替機
    if (k > 0) ctx.translate(Math.sin(t * 60) * 1.5, 0);
    box(-8, 9, 5, 5, '#27272a');
    box(3, 9, 5, 5, '#27272a');
    box(-12, -16, 24, 27, '#18181b');
    box(-10.5, -14.5, 21, 24, col);
    box(-8, -12, 16, 6, '#14532d');
    box(-6, -10, 4, 2, '#86efac');
    box(0, -10, 6, 2, '#86efac');
    eyes(-4, 4.5, k > 0 ? '#ffffff' : '#dc2626', 4);
    box(-7, 2, 14, 5 + k * 2, '#18181b');
    for (let i = 0; i < 4; i++) box(-6 + i * 3.2, 4 + (i % 2), 3, 2, '#fde047');
  },
  sniper(e, col) { // ガンシューター
    worker('#3f3f46');
    box(-8, -4, 5, 11, col);
    box(3, -4, 5, 11, col);
    box(-6, -15, 12, 5, '#27272a');
    box(-6, -10, 12, 3.5, '#fb7185');
    box(-4, -9.5, 3, 1.5, '#fff1f2');
    ctx.save();
    ctx.rotate(Math.atan2(state.player.y - e.y, state.player.x - e.x));
    box(6, -3.5, 13, 6, '#18181b');
    box(7, -2.5, 11, 4, '#38bdf8');
    box(17, -2, 3, 3, '#f0f9ff');
    box(8, 1, 4, 5, '#0284c7');
    ctx.restore();
  },
  leech(e, col, _k, t) { // パンチングマシン
    const dir = state.player.x < e.x ? -1 : 1;
    ctx.scale(dir, 1);
    box(-11, 8, 18, 4, '#27272a');
    box(-10, -15, 11, 24, '#18181b');
    box(-8.5, -13.5, 8, 21, col);
    box(-7.5, -12, 6, 6, '#18181b');
    box(-6.5, -10, 4, 2, Math.floor(t * 6) % 2 ? '#fde047' : '#f87171');
    box(-10, -15, 16, 4, '#18181b');
    box(-9, -14, 14, 2, col);
    const reach = 5 + Math.max(0, Math.sin(state.time * 6 + e.id)) * 3 + (Math.hypot(e.vx, e.vy) > 80 ? 6 : 0);
    ln(0, 0, reach, 0, '#d4d4d8', 3);
    disc(reach + 3, 0, 7, '#18181b');
    disc(reach + 3, 0, 5.8, '#f43f5e');
    disc(reach + 4, -2, 2, '#fecdd3');
    box(reach - 4, -3.5, 3, 7, '#f8fafc');
  },
  golem(_e, col, _k, t) { // メカハリセンボン
    const puff = 1 + Math.sin(t * 4) * 0.06;
    ctx.scale(puff, puff);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      poly('#fef3c7', Math.cos(a - 0.18) * 12, Math.sin(a - 0.18) * 12, Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a + 0.18) * 12, Math.sin(a + 0.18) * 12);
    }
    disc(0, 0, 14.5, '#292524');
    disc(0, 0, 13, col);
    disc(0, 6, 9, '#fef3c7', 5);
    box(-13, 0, 26, 1.5, '#78531a');
    for (const s of [-1, 1]) {
      disc(s * 5.5, -4, 4, '#f8fafc');
      disc(s * 5.5, -4, 2, '#dc2626');
    }
    disc(0, 5, 2.5, '#7c2d12');
  },
  smith(e, col, k) { // 飼育員
    worker(col, '#c08a5a');
    box(-10, -4, 20, 5, col);
    box(-5, -2, 10, 11, '#facc15');
    box(-6, -15, 12, 5, '#f8fafc');
    box(-7, -11, 14, 2, '#cbd5e1');
    box(-6, 8, 5, 4, '#facc15');
    box(1, 8, 5, 4, '#facc15');
    const down = e.act?.phase === 'recover';
    ctx.save();
    ctx.translate(10, -2);
    ctx.rotate(down ? 2.2 : 0.3 - k * 0.9);
    box(-1.5, -22, 3, 26, '#94a3b8');
    box(-6, -4, 12, 3, '#94a3b8');
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -14, 9, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    poly('#cbd5e1', -12, -15, -6, -17, -10, -21);
    poly('#cbd5e1', 12, -15, 6, -17, 10, -21);
    ctx.restore();
  },
  shark(e, col, k, t) {
    const a = e.act && e.act.phase !== 'idle' ? e.act.ang : Math.atan2(state.player.y - e.y, state.player.x - e.x);
    if (k > 0) ctx.translate(Math.sin(t * 70) * 1.5, 0);
    ctx.rotate(a);
    if (Math.cos(a) < 0) ctx.scale(1, -1);
    const sw = Math.sin(t * 12) * 3;
    poly('#475569', -10, 0, -21, -9 + sw, -18, sw, -21, 9 + sw);
    poly('#475569', -4, -5, 5, -5, -5, -15);
    poly('#475569', 0, 4, 6, 4, -2, 12);
    disc(1, 0, 16, '#0f172a', 8.5);
    disc(1, 0, 14.5, col, 7);
    disc(3, 3, 11, '#e2e8f0', 3.5);
    for (let i = 0; i < 3; i++) box(-3 + i * 3, -3, 1.2, 5, '#334155');
    box(8, -4, 3.5, 3, k > 0 ? '#ffffff' : '#ef4444');
    poly('#7f1d1d', 7, 2, 15, 1, 10, 6);
    poly('#ffffff', 9, 2, 11, 2, 10, 4);
  },
  wisp(e, col, k, t) { // ヒートエイ
    ctx.rotate(Math.atan2(state.player.y - e.y, state.player.x - e.x));
    const f = Math.sin(t * 8) * 3;
    ctx.globalAlpha = 0.25 + k * 0.25;
    disc(0, 0, 14 + k * 4, '#fb923c');
    ctx.globalAlpha = 1;
    ln(-6, 0, -20, Math.sin(t * 10) * 3, '#9f1239', 2);
    poly('#881337', 12, 0, -1, -16 - f, -10, 0, -1, 16 + f);
    poly(col, 10, 0, -1, -13 - f, -8, 0, -1, 13 + f);
    disc(0, 0, 6, '#fdba74', 4);
    box(4, -4, 2.5, 2.5, '#450a0a');
    box(4, 1.5, 2.5, 2.5, '#450a0a');
  },
  freezer(_e, col, _k, t) { // スミフキイカ
    for (let i = -2; i <= 2; i++) ln(i * 3.5, 4, i * 4.5 + Math.sin(t * 8 + i) * 2, 14, '#c026d3', 2.5);
    poly('#701a75', 0, -18, 12, -6, 8, -4, 8, 7, -8, 7, -8, -4, -12, -6);
    poly(col, 0, -16, 10, -6.5, 6.5, -5, 6.5, 6, -6.5, 6, -6.5, -5, -10, -6.5);
    disc(-3.5, 1, 3, '#ffffff');
    disc(3.5, 1, 3, '#ffffff');
    disc(-3.5, 1.5, 1.6, '#1e1b4b');
    disc(3.5, 1.5, 1.6, '#1e1b4b');
    disc(0, -8, 2, '#e879f9');
  },
  spark(_e, col, k, t) { // クラゲ機
    ctx.translate(0, Math.sin(t * 3) * 2);
    for (let i = -2; i <= 2; i++) {
      ctx.strokeStyle = i % 2 ? '#a5f3fc' : '#22d3ee';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(i * 4, 2);
      ctx.quadraticCurveTo(i * 4 + Math.sin(t * 6 + i) * 4, 8, i * 4.5, 14);
      ctx.stroke();
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 3, 12, 15, 0, Math.PI, TAU);
    ctx.fill();
    box(-12, 2, 24, 3, '#0e7490');
    disc(-4, -6, 3, '#ecfeff', 2);
    eyes(-3, 4, k > 0 ? '#fde047' : '#164e63');
    const n = k > 0 ? 4 : 1;
    for (let i = 0; i < n; i++) {
      const a = t * 9 + i * 1.7, r = 15 + k * 6;
      ln(Math.cos(a) * 11, Math.sin(a) * 9, Math.cos(a + 0.3) * r, Math.sin(a + 0.3) * r, '#fef9c3', 1.5);
    }
  },
  walker(_e, col, _k, t) { // 着ぐるみロボ
    const st = Math.sin(t * 10) * 2;
    box(-9, 8, 7, 7 + st, '#7c4a2d');
    box(2, 8, 7, 7 - st, '#7c4a2d');
    disc(0, 5, 12, '#3b2416', 10);
    disc(0, 5, 10.5, col, 8.5);
    disc(0, 7, 6, '#f1d3b0', 5);
    for (const s of [-1, 1]) {
      disc(s * 10, -15, 5.5, '#3b2416');
      disc(s * 10, -15, 4, col);
    }
    disc(0, -7, 13, '#3b2416', 11);
    disc(0, -7, 11.5, col, 9.5);
    disc(0, -3, 5.5, '#f1d3b0', 4);
    disc(0, -5, 2, '#1c1917');
    // 破れた顔から機械がのぞく
    box(2, -13, 8, 7, '#52525b');
    box(4, -11, 4, 3, '#ef4444');
    disc(-5, -9, 2.2, '#1c1917');
    poly('#dc2626', 0, 3, -6, 0, -6, 6);
    poly('#dc2626', 0, 3, 6, 0, 6, 6);
  },
  medic(_e, col, _k, t) { // 整備ドローン
    const w = 4 + Math.abs(Math.sin(t * 30)) * 4;
    ln(-6, -5, -11, -10, '#52525b');
    ln(6, -5, 11, -10, '#52525b');
    box(-11 - w / 2, -12, w, 2, '#e4e4e7');
    box(11 - w / 2, -12, w, 2, '#e4e4e7');
    disc(0, 1, 10, '#14532d');
    disc(0, 1, 8.5, '#f0fdf4');
    box(-2, -4, 4, 10, col === '#ffffff' ? '#bbf7d0' : '#16a34a');
    box(-5, -1, 10, 4, col === '#ffffff' ? '#bbf7d0' : '#16a34a');
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -5, 8, Math.PI, TAU);
    ctx.fill();
    box(-10, -6, 20, 2.5, '#ca8a04');
    box(-5, 10, 10, 3, col);
  },
  kart(e, col, k, t) { // 暴走ゴーカート
    const a = e.act && e.act.phase !== 'idle' ? e.act.ang : Math.atan2(state.player.y - e.y, state.player.x - e.x);
    if (k > 0) ctx.translate(Math.sin(t * 70) * 1.5, 0);
    ctx.rotate(a);
    for (const [x, y] of [[-12, -13], [5, -12], [-12, 8], [5, 7]]) box(x, y, 8, 5, '#18181b');
    poly('#18181b', -14, -10, 8, -9, 16, -5, 16, 5, 8, 9, -14, 10);
    poly(col, -12.5, -8.5, 8, -7.5, 14.5, -4, 14.5, 4, 8, 7.5, -12.5, 8.5);
    box(-9, -5, 10, 10, '#27272a');
    box(3, -5, 2.5, 10, '#e5e7eb');
    disc(10, 0, 3.5, '#f8fafc');
    box(9, -2, 2, 4, '#18181b');
    box(14, -7, 3, 14, '#facc15');
    if (k > 0) poly('#fb923c', -14, -4, -22 - Math.random() * 5, 0, -14, 4);
  },
  pod(_e, col, k, t) { // 風船ピエロ人形
    const bob = Math.sin(t * 4) * 2;
    ln(8, 0, 13, -14 + bob, '#e7e5e4', 1);
    ln(-8, 0, -13, -12 - bob, '#e7e5e4', 1);
    disc(13, -19 + bob - k * 3, 5.5, '#facc15', 6.5);
    disc(-13, -17 - bob - k * 3, 5.5, '#ef4444', 6.5);
    box(-10, 8, 20, 6, '#44403c');
    poly('#1c1917', -11, 10, -6, -3, 6, -3, 11, 10);
    poly(col, -9.5, 9, -5, -2, 5, -2, 9.5, 9);
    disc(0, 3, 1.8, '#2563eb');
    disc(0, 7, 1.8, '#2563eb');
    disc(-8, -9, 4, '#f97316');
    disc(8, -9, 4, '#f97316');
    disc(0, -8, 7.5, '#fafaf9');
    eyes(-11, 3, '#1c1917', 2.5);
    disc(0, -7, 2.3, '#ef4444');
    box(-3, -4, 6, 1.5, '#b91c1c');
    poly('#2563eb', -5, -14, 5, -14, 0, -23);
  },
  stalker(e, col, k, t) { // からくりオバケ
    ctx.globalAlpha = e.act && e.act.phase !== 'idle' ? 1 : 0.55 + Math.sin(t * 5) * 0.15;
    const w = Math.sin(t * 8) * 2;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, -4, 10, Math.PI, TAU);
    ctx.lineTo(10, 11);
    ctx.lineTo(6, 8 + w); ctx.lineTo(3, 12); ctx.lineTo(0, 8 - w); ctx.lineTo(-3, 12); ctx.lineTo(-6, 8 + w);
    ctx.lineTo(-10, 11);
    ctx.fill();
    poly('#f8fafc', -4, -11, 4, -11, 0, -17);
    disc(-4, -4, 2.5, '#1e1b4b', 3.5);
    disc(4, -4, 2.5, '#1e1b4b', 3.5);
    disc(0, 3, 2.5, '#1e1b4b', 3);
    const s = 12 + k * 5;
    poly('#e4e4e7', -10, 0, -s - 6, -8 - k * 6, -s - 2, 4, -9, 6);
    poly('#e4e4e7', 10, 0, s + 6, -8 - k * 6, s + 2, 4, 9, 6);
    ctx.globalAlpha = 1;
  },
  lockerMimic(_e, col, k, t) {
    const open = 4 + Math.abs(Math.sin(t * 9)) * 4 + k * 5;
    const st = Math.sin(t * 14) * 2;
    box(-8, 10, 4, 5 + st, '#1c1917');
    box(4, 10, 4, 5 - st, '#1c1917');
    box(-12, -16, 24, 28, col);
    box(-10, -14, 20, 24, '#3f4a3a');
    box(-8, -11, 16, 2, '#84cc16');
    eyes(-7, 4.5, '#fde047', 4);
    box(-10, 8 - open - 4, 20, open + 4, '#450a0a');
    box(-3, 5, 6, 4 + k * 4, '#f43f5e');
    for (let x = -10; x < 10; x += 5) {
      poly('#fafaf9', x, 4 - open, x + 5, 4 - open, x + 2.5, 8 - open);
      poly('#fafaf9', x, 8, x + 5, 8, x + 2.5, 5);
    }
    // 開いた扉
    poly('#3f4a3a', -12, -16, -19 - k * 3, -12, -19 - k * 3, 9, -12, 12);
    ln(-19 - k * 3, -12, -19 - k * 3, 9, col, 2);
  },
};

/** 固有の見た目があれば描いて true を返す */
export function drawEnemyLook(e: Enemy, col: string) {
  const draw = LOOKS[e.kind as EnemyKind];
  if (!draw) return false;
  const k = e.act?.phase === 'windup' ? Math.min(1, e.act.t / e.act.dur) : 0;
  ctx.save();
  draw(e, col, k, state.time + e.id);
  ctx.restore();
  if (k > 0) {
    ctx.font = 'bold 13px DotGothic16, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fb923c';
    ctx.fillText('!', e.r + 6, -e.r - 4);
  }
  return true;
}

export function drawEnemyShot(pr: Projectile) {
  const r = pr.r;
  ctx.translate(pr.x, pr.y);
  ctx.rotate(Math.atan2(pr.vy, pr.vx));
  switch (pr.foe!.look) {
    case 'ticket':
      ctx.rotate(Math.sin(pr.rot) * 0.5);
      box(-7, -4.5, 14, 9, '#fde7c7');
      box(-7, -1, 14, 2.5, '#c2410c');
      break;
    case 'puck':
      ctx.globalAlpha = 0.3;
      box(-22, -5, 22, 10, pr.color);
      ctx.globalAlpha = 1;
      disc(0, 0, r + 1, pr.color);
      disc(0, 0, r - 1.5, '#18181b');
      ctx.rotate(pr.rot);
      box(-4, -1, 8, 2, '#e0f2fe');
      break;
    case 'ray':
      ctx.globalAlpha = 0.35;
      box(-24, -4, 28, 8, pr.color);
      ctx.globalAlpha = 1;
      box(-14, -2.5, 20, 5, pr.color);
      box(-8, -1, 13, 2, '#fff1f2');
      break;
    case 'ember':
      ctx.globalAlpha = 0.35;
      disc(-3, 0, r + 4, '#f97316', r + 1);
      ctx.globalAlpha = 1;
      disc(0, 0, r + 1, '#ea580c');
      disc(1, 0, r - 1.5, '#fde047');
      break;
    case 'balloon':
      ctx.rotate(-Math.atan2(pr.vy, pr.vx));
      ln(0, 6, Math.sin(pr.rot) * 3, 16, '#e7e5e4', 1);
      disc(0, 0, r + 2.5, '#18181b', r + 3.5);
      disc(0, 0, r + 1.5, pr.color, r + 2.5);
      disc(-2.5, -3, 2, 'rgba(255,255,255,0.7)');
      break;
    case 'spine':
      poly('#292524', 11, 0, -8, -4.5, -8, 4.5);
      poly(pr.color, 9, 0, -7, -3, -7, 3);
      break;
    case 'ink':
      disc(-6, 2, 3, pr.color);
      disc(0, 0, r + 2, pr.color);
      disc(0, 0, r + 0.5, '#1e1b4b');
      disc(1.5, -1.5, 1.5, '#c7d2fe');
      break;
    case 'confetti':
      ctx.rotate(pr.rot);
      disc(0, 0, r + 1.5, '#18181b');
      disc(0, 0, r + 0.5, pr.color);
      box(-r, -1.5, r * 2, 3, '#fde047');
      break;
    case 'scrap':
      ctx.rotate(pr.rot);
      box(-r, -r * 0.7, r * 2, r * 1.4, '#a8a29e');
      box(-r / 2, -r * 0.4, r, r * 0.8, pr.color);
      break;
    default:
      disc(0, 0, r, pr.color);
      disc(0, 0, r * 0.5, '#f0fdf4');
  }
}
