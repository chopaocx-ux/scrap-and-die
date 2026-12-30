import { BOSSES, GATE_LANES, PIXEL_GRID, PRIZE_GRID, TRAIN_LANES, WASH_STRIPS, bossDamage, type BossAction, type BossMove } from '../data/bosses.ts';
import type { BossArena, BossBrain, BossKind, BossShape, BossTier, BossZone, Enemy, Point, Projectile } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { clamp, dist, rand } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EntitySystem } from './EntitySystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';

const TAU = Math.PI * 2;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function createBossBrain(kind: BossKind): BossBrain {
  return {
    kind, phase: 'idle', tier: 'light', t: 0, dur: 1.0, step: 0, ang: Math.PI / 2,
    tx: 0, ty: 0, count: 0, lift: 0, fromX: 0, fromY: 0, stunGuard: 0, enraged: false,
    strafe: 1, queue: [], clock: 0,
  };
}

function arenaOf(e: Point): BossArena {
  return state.bossArena ?? { x: e.x - 280, y: e.y - 220, w: 560, h: 440 };
}

function inArena(a: BossArena, x: number, y: number, pad = 0) {
  return x >= a.x - pad && y >= a.y - pad && x <= a.x + a.w + pad && y <= a.y + a.h + pad;
}

/** 範囲に体が触れているか。判定は見た目より少し甘くする */
export function inBossZone(z: Point & BossShape, x: number, y: number, bodyR = 0) {
  const m = bodyR * 0.5;
  const dx = x - z.x;
  const dy = y - z.y;
  const d = Math.hypot(dx, dy);
  switch (z.shape) {
    case 'circle': return d <= z.r + m;
    case 'ring': return d <= z.r + m && d >= z.inner - m;
    case 'rect': return Math.abs(dx) <= z.w / 2 + m && Math.abs(dy) <= z.h / 2 + m;
    case 'field':
      return Math.abs(dx) <= z.w / 2 && Math.abs(dy) <= z.h / 2 && !z.safe.some(s => dist(s.x, s.y, x, y) <= s.r);
    case 'line': {
      const along = dx * Math.cos(z.ang) + dy * Math.sin(z.ang);
      const side = -dx * Math.sin(z.ang) + dy * Math.cos(z.ang);
      return along >= -m && along <= z.len + m && Math.abs(side) <= z.w / 2 + m;
    }
    case 'cone':
      if (d > z.r + m) return false;
      return d < 16 || Math.abs(angDiff(Math.atan2(dy, dx), z.ang)) <= z.half;
  }
}

/** 小ダメージ直後の無敵で大技が消えないようにする */
export function bossHit(dmg: number, tier: BossTier) {
  const p = state.player;
  if (tier !== 'light' && p.invuln > 0 && state.bossGrace) p.invuln = 0;
  if (p.invuln > 0) return;
  CombatSystem.damagePlayer(dmg, state.enemies.find(e => e.isBoss));
  state.bossGrace = tier === 'light';
  if (tier === 'light') {
    p.invuln = 0.4;
    state.hurtFlash = 0.2;
  } else if (tier === 'heavy') {
    state.shake = Math.max(state.shake, 14);
  }
}

function aimAt(e: Enemy, lead = 0) {
  const p = state.player;
  const t = (dist(e.x, e.y, p.x, p.y) / 520) * lead;
  return Math.atan2(p.y + state.playerVel.y * t - e.y, p.x + state.playerVel.x * t - e.x);
}

type ZoneOpts = Partial<Pick<BossZone, 'hold' | 'ghost' | 'lob' | 'wave' | 'train' | 'chain' | 'sweep'>>;

function zone(e: Enemy, b: BossBrain, x: number, y: number, shape: BossShape, warn: number, opts: ZoneOpts = {}) {
  const def = BOSSES[b.kind];
  state.bossZones.push({
    ...shape, x, y, tier: b.tier, look: def.look, color: def.accent,
    dmg: bossDamage(e.atk, b.tier), t: 0, warn, hold: 0, fired: false, wave: { hit: false }, ...opts,
  });
}

function later(b: BossBrain, delay: number, run: () => void) {
  if (delay <= 0) run();
  else b.queue.push({ at: b.clock + delay, run });
}

/** アリーナ内の歩ける点に寄せる */
function floorPoint(a: BossArena, x: number, y: number, pad = 40): Point {
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  let px = clamp(x, a.x + pad, a.x + a.w - pad);
  let py = clamp(y, a.y + pad, a.y + a.h - pad);
  for (let i = 0; i < 30; i++) {
    const k = 26;
    if (![[0, 0], [k, 0], [-k, 0], [0, k], [0, -k]].some(([ox, oy]) => Pathfinding.isSolid(px + ox, py + oy))) break;
    px += (cx - px) * 0.12;
    py += (cy - py) * 0.12;
  }
  return { x: px, y: py };
}

function fireShots(e: Enemy, b: BossBrain, act: Extract<BossAction, { do: 'shoot' }>, base: number) {
  const def = BOSSES[b.kind];
  const full = act.spread >= TAU - 0.01;
  const life = act.life ?? 1.5;
  for (let i = 0; i < act.count; i++) {
    const off = act.count === 1 ? 0 : full ? (i / act.count) * TAU : (i / (act.count - 1) - 0.5) * act.spread;
    const ang = base + off;
    state.projectiles.push({
      from: 'enemy', kind: 'enemyShot',
      x: e.x + Math.cos(ang) * e.r * 0.6, y: e.y + Math.sin(ang) * e.r * 0.6,
      vx: Math.cos(ang) * act.speed, vy: Math.sin(ang) * act.speed,
      atk: bossDamage(e.atk, b.tier), color: def.accent, r: act.r, pierce: 0,
      life, maxLife: life, hitIds: new Set(), rot: 0,
      boss: { tier: b.tier, look: def.look, homing: act.homing, bounce: act.bounce },
    });
  }
  AudioSystem.play('enemyShot');
}

function arenaPattern(e: Enemy, b: BossBrain, pattern: Extract<BossAction, { do: 'arena' }>['pattern'], warn: number, gap: number) {
  const a = arenaOf(e);
  const p = state.player;
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  const w1 = { hit: false };
  const w2 = { hit: false };
  const rect = (x: number, y: number, w: number, h: number, t: number, wave: { hit: boolean }) =>
    zone(e, b, x + w / 2, y + h / 2, { shape: 'rect', w, h }, t, { wave });

  switch (pattern) {
    case 'cross': {
      // 相手の位置を貫く十字、続いて斜めの十字
      const len = 900;
      for (const ang of [0, Math.PI / 2]) zone(e, b, p.x - Math.cos(ang) * len / 2, p.y - Math.sin(ang) * len / 2, { shape: 'line', ang, len, w: 110 }, warn, { wave: w1 });
      later(b, warn, () => {
        const { x, y } = state.player;
        for (const ang of [Math.PI / 4, (Math.PI * 3) / 4]) zone(e, b, x - Math.cos(ang) * len / 2, y - Math.sin(ang) * len / 2, { shape: 'line', ang, len, w: 110 }, gap, { wave: w2 });
      });
      break;
    }
    case 'lanes': {
      // 縦の列を1本おきに破裂させ、続けて残りの列
      const n = GATE_LANES;
      const w = a.w / n;
      const first = clamp(Math.floor((p.x - a.x) / w), 0, n - 1) % 2;
      for (let i = 0; i < n; i++) {
        if (i % 2 === first) rect(a.x + i * w, a.y, w, a.h, warn, w1);
        else later(b, warn, () => rect(a.x + i * w, a.y, w, a.h, gap, w2));
      }
      break;
    }
    case 'trains': {
      // 横の番線を1本おきに列車が通過し、続けて残りの番線
      const n = TRAIN_LANES;
      const h = a.h / n;
      const first = clamp(Math.floor((p.y - a.y) / h), 0, n - 1) % 2;
      for (let i = 0; i < n; i++) {
        const run = (t: number, wave: { hit: boolean }) =>
          zone(e, b, cx, a.y + (i + 0.5) * h, { shape: 'rect', w: a.w, h }, t, { wave, train: i % 2 ? -1 : 1 });
        if (i % 2 === first) run(warn, w1);
        else later(b, warn, () => run(gap, w2));
      }
      break;
    }
    case 'prizes': {
      // 互い違いのマスに景品を降らせ、続けて残りのマス
      const [cols, rows] = PRIZE_GRID;
      const w = a.w / cols;
      const h = a.h / rows;
      const first = (clamp(Math.floor((p.x - a.x) / w), 0, cols - 1) + clamp(Math.floor((p.y - a.y) / h), 0, rows - 1)) % 2;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          if ((i + j) % 2 === first) rect(a.x + i * w, a.y + j * h, w, h, warn, w1);
          else later(b, warn, () => rect(a.x + i * w, a.y + j * h, w, h, gap, w2));
        }
      }
      break;
    }
    case 'pixels': {
      // 斜めの縞を1本おきに、相手の足元から順に爆破する。続けて残りの縞
      const [cols, rows] = PIXEL_GRID;
      const w = a.w / cols;
      const h = a.h / rows;
      const pi = clamp(Math.floor((p.x - a.x) / w), 0, cols - 1);
      const pj = clamp(Math.floor((p.y - a.y) / h), 0, rows - 1);
      const STEP = 0.1;
      const LAST = 4;
      const lay = (parity: number, t: number, wave: { hit: boolean }) => {
        for (let i = 0; i < cols; i++) {
          for (let j = 0; j < rows; j++) {
            if (Math.floor((i + j) / 2) % 2 !== parity) continue;
            const order = Math.min(LAST, Math.floor((Math.abs(i - pi) + Math.abs(j - pj)) / 2));
            zone(e, b, a.x + (i + 0.5) * w, a.y + (j + 0.5) * h, { shape: 'rect', w, h }, t + order * STEP, { wave, chain: order > 0 });
          }
        }
      };
      const first = Math.floor((pi + pj) / 2) % 2;
      lay(first, warn, w1);
      later(b, warn + LAST * STEP, () => lay(1 - first, gap, w2));
      break;
    }
    case 'wash': {
      // 相手に近い端から、帯ごとに順に洗い流す。洗い終えた側へ抜ける
      const n = WASH_STRIPS;
      const h = a.h / n;
      const down = p.y < cy;
      for (let k = 0; k < n; k++) {
        const i = down ? k : n - 1 - k;
        const run = (t: number) => zone(e, b, cx, a.y + (i + 0.5) * h, { shape: 'rect', w: a.w, h }, t, { wave: w1, chain: k > 0, sweep: down ? 1 : -1 });
        if (k === 0) run(warn);
        else later(b, warn + (k - 1) * gap, () => run(gap));
      }
      break;
    }
    case 'clones': {
      // 分身が相手を貫く十字に駆け抜け、続けて斜めの十字と平行線
      const len = 900;
      const line = (x: number, y: number, ang: number, t: number, wave: { hit: boolean }) =>
        zone(e, b, x - Math.cos(ang) * len / 2, y - Math.sin(ang) * len / 2, { shape: 'line', ang, len, w: 84 }, t, { wave });
      for (const ang of [0, Math.PI / 2]) line(p.x, p.y, ang, warn, w1);
      line(p.x, p.y + (p.y < cy ? 190 : -190), 0, warn, w1);
      line(p.x + (p.x < cx ? 190 : -190), p.y, Math.PI / 2, warn, w1);
      later(b, warn, () => {
        const { x, y } = state.player;
        for (const ang of [Math.PI / 4, (Math.PI * 3) / 4]) line(x, y, ang, gap, w2);
        line(x + 200, y, Math.PI / 4, gap, w2);
        line(x - 200, y, Math.PI / 4, gap, w2);
      });
      break;
    }
    case 'pockets': {
      // 部屋全体が危険。相手の近くに必ず逃げ場を1つ作る
      const safe: (Point & { r: number })[] = [];
      // ボスと重ならず、画面に収まる候補から選ぶ
      const cands: (Point & { r: number })[] = [];
      const base = rand(0, TAU);
      for (let i = 0; i < 16; i++) {
        const ang = base + (i / 16) * TAU;
        const c = floorPoint(a, p.x + Math.cos(ang) * 150, p.y + Math.sin(ang) * 120, 50);
        if (dist(c.x, c.y, p.x, p.y) > 90 && dist(c.x, c.y, e.x, e.y) > e.r + 60) cands.push({ ...c, r: 46 });
      }
      for (const c of cands) {
        if (safe.length < 3 && safe.every(s => dist(s.x, s.y, c.x, c.y) > 150)) safe.push(c);
      }
      if (!safe.length) safe.push({ ...floorPoint(a, cx, cy, 50), r: 46 });
      zone(e, b, cx, cy, { shape: 'field', w: a.w, h: a.h, safe }, warn, { wave: w1 });
      break;
    }
    case 'flood': {
      // 相手のいる側を満たし、続けて反対側。境目は必ず走って越えられる位置に引く
      const left = p.x < cx;
      const edge = clamp(p.x + (left ? 120 : -120), a.x + 110, a.x + a.w - 110);
      const L = (t: number, wave: { hit: boolean }) => rect(a.x, a.y, edge - a.x, a.h, t, wave);
      const R = (t: number, wave: { hit: boolean }) => rect(edge, a.y, a.x + a.w - edge, a.h, t, wave);
      (left ? L : R)(warn, w1);
      later(b, warn, () => (left ? R : L)(gap, w2));
      break;
    }
    case 'checker': {
      const cols = 6;
      const rows = 4;
      const w = a.w / cols;
      const h = a.h / rows;
      const first = (clamp(Math.floor((p.x - a.x) / w), 0, cols - 1) + clamp(Math.floor((p.y - a.y) / h), 0, rows - 1)) % 2;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          if ((i + j) % 2 === first) rect(a.x + i * w, a.y + j * h, w, h, warn, w1);
          else later(b, warn, () => rect(a.x + i * w, a.y + j * h, w, h, gap, w2));
        }
      }
      break;
    }
    case 'grid': {
      // 相手を通る格子。2波目は半マスずらす
      const pitch = 200;
      const w = 90;
      const lay = (ox: number, oy: number, t: number, wave: { hit: boolean }) => {
        for (let x = ox - pitch * 4; x < a.x + a.w + w; x += pitch) if (x > a.x - w) rect(x - w / 2, a.y, w, a.h, t, wave);
        for (let y = oy - pitch * 4; y < a.y + a.h + w; y += pitch) if (y > a.y - w) rect(a.x, y - w / 2, a.w, w, t, wave);
      };
      const { x, y } = p;
      lay(x, y, warn, w1);
      later(b, warn, () => lay(x + pitch / 2, y + pitch / 2, gap, w2));
      break;
    }
    case 'quake': {
      // 巨像から外へ広がる三重の衝撃。炸裂した内側へ逃げ込む
      const { x, y } = e;
      const wave = { hit: false };
      zone(e, b, x, y, { shape: 'circle', r: 150 }, warn, { wave });
      later(b, warn, () => zone(e, b, x, y, { shape: 'ring', inner: 150, r: 290 }, gap, { wave }));
      later(b, warn + gap, () => zone(e, b, x, y, { shape: 'ring', inner: 290, r: 460 }, gap, { wave }));
      break;
    }
  }
}

/** 予兆の開始時に範囲を置く */
function prepare(e: Enemy, b: BossBrain, move: BossMove, act: BossAction) {
  const p = state.player;
  const warn = move.windup;
  switch (act.do) {
    case 'burst': {
      const shape: BossShape = act.inner ? { shape: 'ring', r: act.r, inner: act.inner } : { shape: 'circle', r: act.r };
      const { x, y } = e;
      // 時間差の範囲は、先の範囲が炸裂してから予兆を出す
      if (act.delay) later(b, warn, () => zone(e, b, x, y, shape, act.delay!, { hold: act.hold ?? 0 }));
      else zone(e, b, x, y, shape, warn, { hold: act.hold ?? 0 });
      break;
    }
    case 'cone':
      zone(e, b, e.x, e.y, { shape: 'cone', ang: b.ang, r: act.r, half: act.half }, warn);
      break;
    case 'beam': {
      const n = act.count ?? 1;
      const base = act.lead ? aimAt(e, act.lead) : b.ang;
      const wave = { hit: false };
      for (let i = 0; i < n; i++) zone(e, b, e.x, e.y, { shape: 'line', ang: base + (i - (n - 1) / 2) * (act.step ?? 0), len: act.len, w: act.w }, warn, { wave });
      break;
    }
    case 'strike':
      for (let i = 0; i < act.count; i++) {
        if (act.layout === 'chain') {
          const d = e.r + (act.spread ?? 50) * (i + 0.6);
          zone(e, b, e.x + Math.cos(b.ang) * d, e.y + Math.sin(b.ang) * d, { shape: 'rect', w: act.r * 1.6, h: act.r * 1.6 }, warn + i * act.gap);
        } else {
          later(b, i * act.gap, () => {
            const jitter = i === 0 ? 0 : 30;
            zone(e, b, state.player.x + rand(-jitter, jitter), state.player.y + rand(-jitter, jitter), { shape: 'circle', r: act.r }, warn, {
              hold: act.hold ?? 0, lob: act.lob ? { x: e.x, y: e.y } : undefined,
            });
          });
        }
      }
      break;
    case 'charge': {
      // 壁に当たる手前まで
      let len = 0;
      while (len < act.len) {
        const nx = e.x + Math.cos(b.ang) * (len + 10);
        const ny = e.y + Math.sin(b.ang) * (len + 10);
        if (!inArena(arenaOf(e), nx, ny, -e.r) || Pathfinding.isSolid(nx + Math.cos(b.ang) * e.r, ny + Math.sin(b.ang) * e.r)) break;
        len += 10;
      }
      b.tx = e.x + Math.cos(b.ang) * len;
      b.ty = e.y + Math.sin(b.ang) * len;
      zone(e, b, e.x, e.y, { shape: 'line', ang: b.ang, len: len + e.r, w: e.r * 2 + 12 }, warn, { ghost: true });
      break;
    }
    case 'leap': {
      const to = floorPoint(arenaOf(e), p.x, p.y, e.r + 6);
      b.tx = to.x;
      b.ty = to.y;
      zone(e, b, to.x, to.y, { shape: 'circle', r: act.r }, warn);
      break;
    }
    case 'arena':
      arenaPattern(e, b, act.pattern, warn, act.gap ?? 1.2);
      break;
    case 'shoot':
      break;
  }
}

function release(e: Enemy, b: BossBrain, move: BossMove) {
  for (const act of move.actions) {
    if (act.do !== 'shoot') continue;
    const base = act.lead ? aimAt(e, act.lead) : b.ang;
    for (let i = 0; i < (act.waves ?? 1); i++) {
      later(b, i * (act.gap ?? 0), () => fireShots(e, b, act, (act.reaim ? aimAt(e, act.lead) : base) + i * (act.spin ?? 0)));
    }
  }
  if (move.actions.some(a => a.do === 'charge')) AudioSystem.play('dash');
}

function setPhase(b: BossBrain, phase: BossBrain['phase'], dur: number) {
  b.phase = phase;
  b.t = 0;
  b.dur = dur;
}

export function startBossMove(e: Enemy, tier: BossTier) {
  const b = e.boss!;
  const move = BOSSES[b.kind].moves[tier];
  b.tier = tier;
  b.ang = aimAt(e);
  b.fromX = e.x;
  b.fromY = e.y;
  b.count = 0;
  setPhase(b, 'windup', move.windup);
  for (const act of move.actions) prepare(e, b, move, act);
  if (tier === 'heavy') AudioSystem.play('bossCharge', { fit: move.windup });
  else if (tier === 'mid') AudioSystem.play('bossWarn');
}

function moveBoss(e: Enemy, b: BossBrain, dt: number) {
  const def = BOSSES[b.kind];
  const p = state.player;
  const a = arenaOf(e);
  const d = dist(e.x, e.y, p.x, p.y);
  const ang = aimAt(e);
  const spd = e.speed * (e.slowTimer > 0 ? 0.7 : 1) * (b.enraged ? 1.2 : 1);
  const target = floorPoint(a, p.x, p.y, e.r);
  if (d > def.keep + 30) Pathfinding.moveSmart(e, target.x, target.y, spd, dt);
  else {
    const back = d < def.keep - 40 ? -0.8 : 0;
    const mx = Math.cos(ang) * back - Math.sin(ang) * b.strafe * 0.7;
    const my = Math.sin(ang) * back + Math.cos(ang) * b.strafe * 0.7;
    const ox = e.x;
    const oy = e.y;
    Pathfinding.moveWithCollision(e, mx * spd * dt, my * spd * dt);
    if (dist(ox, oy, e.x, e.y) < spd * dt * 0.2) b.strafe *= -1;
  }
  e.x = clamp(e.x, a.x + e.r, a.x + a.w - e.r);
  e.y = clamp(e.y, a.y + e.r, a.y + a.h - e.r);
}

function chooseTier(e: Enemy, b: BossBrain): BossTier {
  const def = BOSSES[b.kind];
  let tier = def.order[b.step % def.order.length];
  b.step++;
  // 怒っている間は小技を1つ飛ばして大技を早める
  if (b.enraged && tier === 'light' && def.order[b.step % def.order.length] !== 'light' && Math.random() < 0.5) {
    tier = def.order[b.step % def.order.length];
    b.step++;
  }
  // 中技が届かない間合いなら小技に替える
  const far = dist(e.x, e.y, state.player.x, state.player.y) > 300;
  const short = def.moves.mid.actions.every(a => a.do === 'charge' || a.do === 'cone');
  return tier === 'mid' && far && short ? 'light' : tier;
}

/** スタンは短く、続けては入らない。行動中は怯まない。止まっている間は true */
export function bossStunned(e: Enemy, dt: number) {
  const b = e.boss!;
  b.stunGuard = Math.max(0, b.stunGuard - dt);
  if (e.stunTimer <= 0) return false;
  if (b.stunned) return true;
  if (b.phase === 'windup' || b.phase === 'active' || b.stunGuard > 0) {
    e.stunTimer = 0;
    return false;
  }
  e.stunTimer = Math.min(e.stunTimer, 0.6);
  b.stunGuard = 6;
  b.stunned = true;
  return true;
}

export function updateBoss(e: Enemy, dt: number) {
  const b = e.boss!;
  const def = BOSSES[b.kind];
  const p = state.player;
  const a = arenaOf(e);
  e.vx = 0;
  e.vy = 0;
  b.stunned = false;

  if (!b.enraged && e.hp < e.maxHp * 0.5) {
    b.enraged = true;
    state.shake = Math.max(state.shake, 8);
    EntitySystem.addFx('ring', e.x, e.y, 0, def.accent, 70, 0.5);
    AudioSystem.play('bossRage');
  }

  b.clock += dt;
  if (b.queue.length) {
    const due = b.queue.filter(q => q.at <= b.clock);
    b.queue = b.queue.filter(q => q.at > b.clock);
    for (const q of due) q.run();
  }

  const move = def.moves[b.tier];
  b.t += dt;

  if (b.phase === 'idle') {
    // 相手がアリーナに入るまでは待つ
    if (!inArena(a, p.x, p.y, 48)) {
      b.t = 0;
      return;
    }
    b.ang = aimAt(e);
    moveBoss(e, b, dt);
    if (b.t >= b.dur) startBossMove(e, chooseTier(e, b));
  } else if (b.phase === 'windup') {
    if (move.actions.some(x => x.do === 'leap')) {
      const k = clamp(b.t / b.dur, 0, 1);
      const air = clamp((k - 0.35) / 0.65, 0, 1);
      e.x = b.fromX + (b.tx - b.fromX) * air;
      e.y = b.fromY + (b.ty - b.fromY) * air;
      b.lift = Math.sin(air * Math.PI) * 70;
    } else if (b.tier !== 'heavy' && move.actions.every(x => x.do === 'shoot')) {
      b.ang = aimAt(e);
    }
    if (b.t >= b.dur) {
      b.lift = 0;
      setPhase(b, 'active', move.active);
      release(e, b, move);
    }
  } else if (b.phase === 'active') {
    const charge = move.actions.find(x => x.do === 'charge');
    if (charge && charge.do === 'charge') {
      const left = dist(e.x, e.y, b.tx, b.ty);
      const stepLen = Math.min(left, charge.speed * dt);
      if (left > 0.5) {
        e.x += ((b.tx - e.x) / left) * stepLen;
        e.y += ((b.ty - e.y) / left) * stepLen;
        if (Math.random() < 0.6) EntitySystem.spawnDebris(e.x, e.y + e.r * 0.6, 1, ['#a8a29e', def.color], false);
      } else b.t = b.dur;
      if (b.count === 0 && dist(e.x, e.y, p.x, p.y) < e.r + p.r + 6) {
        b.count = 1;
        bossHit(bossDamage(e.atk, b.tier), b.tier);
      }
    }
    if (b.t >= b.dur) setPhase(b, 'recover', move.recover * (b.enraged ? 0.8 : 1));
  } else if (b.t >= b.dur) {
    if (Math.random() < 0.4) b.strafe *= -1;
    setPhase(b, 'idle', def.rest * (b.enraged ? 0.7 : 1) * rand(0.8, 1.2));
  }

  if (b.lift <= 0 && b.phase !== 'active' && dist(e.x, e.y, p.x, p.y) < e.r + p.r) bossHit(bossDamage(e.atk, 'light'), 'light');
}

const FADE = 0.35;
/** 通過する列車を見せる時間。当たり判定は炸裂の瞬間だけ */
export const TRAIN_PASS = 0.6;

export function updateBossZones(dt: number) {
  const p = state.player;
  if (p.invuln <= 0) state.bossGrace = false;
  // ボスが倒れたら残りの攻撃も消す
  if ((state.bossZones.length || state.projectiles.some(pr => pr.boss)) && !state.enemies.some(e => e.boss)) {
    state.bossZones = state.bossZones.filter(z => z.owner);
    state.projectiles = state.projectiles.filter(pr => !pr.boss);
  }
  if (state.bossZones.some(z => z.owner)) {
    state.bossZones = state.bossZones.filter(z => !z.owner || z.fired || (z.owner.hp > 0 && z.owner.stunTimer <= 0 && !z.owner.confuseTimer));
  }
  let sounded = false;
  for (const z of state.bossZones) {
    z.t += dt;
    if (z.t < z.warn || z.ghost) continue;
    const since = z.t - z.warn;
    if (!z.fired) {
      z.fired = true;
      if (!sounded) {
        sounded = true;
        if (z.owner) {
          // 通常の敵の範囲攻撃は控えめに鳴らす。斬撃と電撃は EnemyMoves が鳴らす
          if (z.owner.kind === 'steamer') AudioSystem.play('spray');
          else if (z.owner.kind === 'shield') AudioSystem.play('swingHeavy', { vol: 0.7 });
          else if (z.owner.kind !== 'spark' && z.owner.kind !== 'stalker') AudioSystem.play('bossImpact', { vol: 0.6 });
        } else if (z.chain) AudioSystem.play('bossImpact');
        else if (z.tier === 'heavy') AudioSystem.play('bossSlam');
        else if (z.tier === 'mid') AudioSystem.play('bossImpact');
        else AudioSystem.play('enemyShot');
      }
      state.shake = Math.max(state.shake, z.chain ? 4 : z.tier === 'heavy' ? 12 : z.tier === 'mid' ? 5 : 1.5);
      if (z.shape === 'circle') {
        EntitySystem.spawnDebris(z.x, z.y, z.tier === 'heavy' ? 24 : 8, [z.color, '#ffffff', '#52525b'], false);
        if (z.tier !== 'light') DecalLayer.stampScorch(z.x, z.y, Math.min(z.r, 120) * 0.5);
      }
    }
    if (since > z.hold + (z.hold > 0 ? 0 : dt)) continue;
    // 残り火は小ダメージとして当たり続ける
    if (z.owner) {
      if (!inBossZone(z, p.x, p.y, p.r)) continue;
      if (z.hold > 0 && since > 0.1) CombatSystem.damagePlayer(Math.max(1, Math.round(z.dmg * 0.35)), z.owner);
      else if (!z.wave.hit) {
        z.wave.hit = true;
        const open = p.invuln <= 0;
        CombatSystem.damagePlayer(z.dmg, z.owner);
        if (open && z.stun && p.resistTimer <= 0) p.stunTimer = Math.max(p.stunTimer, z.stun);
      }
    } else if (z.hold > 0 && since > 0.1) {
      if (inBossZone(z, p.x, p.y, p.r)) bossHit(Math.max(1, Math.round(z.dmg * 0.35)), 'light');
    } else if (!z.wave.hit && inBossZone(z, p.x, p.y, p.r)) {
      z.wave.hit = true;
      bossHit(z.dmg, z.tier);
    }
  }
  state.bossZones = state.bossZones.filter(z => z.t < z.warn + (z.ghost ? 0 : z.hold + (z.train ? TRAIN_PASS : FADE)));
}

/** ボス弾の追尾と跳ね返り。移動の前に呼ぶ */
export function steerBossShot(pr: Projectile, dt: number) {
  const s = pr.boss!;
  const p = state.player;
  if (s.homing && pr.life > pr.maxLife * 0.3) {
    const cur = Math.atan2(pr.vy, pr.vx);
    const turn = clamp(angDiff(Math.atan2(p.y - pr.y, p.x - pr.x), cur), -s.homing * dt, s.homing * dt);
    const spd = Math.hypot(pr.vx, pr.vy);
    pr.vx = Math.cos(cur + turn) * spd;
    pr.vy = Math.sin(cur + turn) * spd;
  }
  if (s.bounce && s.bounce > 0) {
    const nx = pr.x + pr.vx * dt;
    const ny = pr.y + pr.vy * dt;
    if (Pathfinding.isSolid(nx, ny)) {
      const hitX = Pathfinding.isSolid(nx, pr.y);
      const hitY = Pathfinding.isSolid(pr.x, ny);
      if (hitX || !hitY) pr.vx = -pr.vx;
      if (hitY || !hitX) pr.vy = -pr.vy;
      s.bounce--;
    }
  }
}
