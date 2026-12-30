import type { BossShape, BossZone, Enemy, EnemyAct, EnemyKind, EnemyShot, Point, Projectile } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { clamp, dist, rand } from './constants.ts';
import { EntitySystem } from './EntitySystem.ts';
import { addZap } from './ModSystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';

const TAU = Math.PI * 2;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const angTo = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const sees = (e: Enemy) => Pathfinding.hasLineOfSight(e.x, e.y, state.player.x, state.player.y, 4);

interface Ctx { e: Enemy; a: EnemyAct; d: number; ang: number; spd: number; dt: number; planted: boolean }

function move(c: Ctx, x: number, y: number, k = 1) {
  if (!c.planted) Pathfinding.moveSmart(c.e, x, y, c.spd * k, c.dt);
}
const chase = (c: Ctx, k = 1) => move(c, state.player.x, state.player.y, k);
/** near〜far の間合いを保つ */
function keep(c: Ctx, near: number, far: number) {
  if (c.d > far) chase(c);
  else if (c.d < near) move(c, c.e.x - Math.cos(c.ang) * 50, c.e.y - Math.sin(c.ang) * 50);
}
/** 相手の周りを回る */
function orbit(c: Ctx, r: number) {
  const p = state.player;
  const dir = c.e.id % 2 ? 1 : -1;
  const t = c.ang + Math.PI + dir * 0.5;
  const x = p.x + Math.cos(t) * r;
  const y = p.y + Math.sin(t) * r;
  if (Pathfinding.isSolid(x, y)) keep(c, r * 0.6, r * 1.2);
  else move(c, x, y);
}

function phase(c: Ctx, ph: EnemyAct['phase'], dur = 0) {
  c.a.phase = ph;
  c.a.t = 0;
  c.a.dur = dur;
}
/** 待ち時間が明けていて、間合いに入っていれば構えに入る */
function tryStart(c: Ctx, reach: number, windup: number) {
  c.e.shootCd -= c.dt;
  if (c.e.shootCd > 0 || c.d > reach || !sees(c.e)) return false;
  c.a.ang = c.ang;
  c.a.tx = state.player.x;
  c.a.ty = state.player.y;
  phase(c, 'windup', windup);
  return true;
}
const done = (c: Ctx) => c.a.t >= c.a.dur;
function rest(c: Ctx, lo: number, hi: number) {
  phase(c, 'idle');
  c.e.shootCd = rand(lo, hi);
}

function rayLen(o: Point, ang: number, len: number) {
  for (let d = 8; d < len; d += 8) {
    if (Pathfinding.isSolid(o.x + Math.cos(ang) * d, o.y + Math.sin(ang) * d)) return d - 4;
  }
  return len;
}

function zone(e: Enemy, x: number, y: number, shape: BossShape, warn: number, color: string, o: Partial<Pick<BossZone, 'ghost' | 'hold' | 'stun' | 'lob' | 'dmg' | 'look'>> = {}) {
  state.bossZones.push({
    ...shape, x, y, tier: 'mid', look: 'scrap', color, dmg: e.atk, t: 0, warn, hold: 0, fired: false, wave: { hit: false }, owner: e, ...o,
  });
}

function shoot(e: Enemy, ang: number, speed: number, color: string, life: number, foe: EnemyShot, r = 5) {
  if (foe.look !== 'puck' && foe.look !== 'scrap') AudioSystem.play('enemyShot');
  state.projectiles.push({
    from: 'enemy', owner: e, kind: 'enemyShot', foe,
    x: e.x, y: e.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
    atk: e.atk, color, r, pierce: 0, life, maxLife: life, hitIds: new Set(), rot: 0,
  });
}

/** 近くの立てる場所へ移る */
function warp(c: Ctx, cx: number, cy: number, r: number, base: number) {
  if (c.planted) return false;
  const { e } = c;
  const p = state.player;
  for (let i = 0; i < 12; i++) {
    const t = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5;
    const x = cx + Math.cos(t) * r;
    const y = cy + Math.sin(t) * r;
    const k = e.r + 2;
    if ([[k, k], [-k, k], [k, -k], [-k, -k]].some(([ox, oy]) => Pathfinding.isSolid(x + ox, y + oy))) continue;
    if (!Pathfinding.isTileExplored(x, y) || !Pathfinding.hasLineOfSight(p.x, p.y, x, y, 6)) continue;
    EntitySystem.spawnDebris(e.x, e.y, 10, [e.color, '#ffffff'], false);
    EntitySystem.addFx('ring', e.x, e.y, 0, e.color, 18, 0.3);
    Object.assign(e, { x, y, vx: 0, vy: 0, path: [] });
    AudioSystem.play('throw', { vol: 0.7, rate: 1.3 });
    EntitySystem.addFx('ring', x, y, 0, e.color, 18, 0.3);
    c.ang = angTo(e, p);
    c.d = dist(e.x, e.y, p.x, p.y);
    return true;
  }
  return false;
}

const MOVES: Partial<Record<EnemyKind, (c: Ctx) => void>> = {
  rat(c) {
    // 止まっては跳ねる
    const hop = (state.time * 2.2 + c.e.id * 0.37) % 1;
    const side = Math.sin(Math.floor(state.time * 2.2 + c.e.id * 0.37) * 2.4) * (c.d > 50 ? 30 : 0);
    const p = state.player;
    move(c, p.x - Math.sin(c.ang) * side, p.y + Math.cos(c.ang) * side, hop < 0.55 ? 1.7 : 0.15);
  },

  trolley(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      chase(c);
      if (c.d > 40 && tryStart(c, 230, 0.75)) zone(e, e.x, e.y, { shape: 'line', ang: a.ang, len: rayLen(e, a.ang, 280), w: 28 }, 0.75, '#f59e0b', { ghost: true });
    } else if (a.phase === 'windup') {
      if (done(c)) {
        phase(c, c.planted ? 'recover' : 'active', 0.7);
        AudioSystem.play('dash');
      }
    } else if (a.phase === 'active') {
      const step = 400 * c.dt;
      const nx = e.x + Math.cos(a.ang) * step;
      const ny = e.y + Math.sin(a.ang) * step;
      Pathfinding.moveWithCollision(e, nx - e.x, ny - e.y);
      if (Math.random() < 0.5) EntitySystem.spawnDebris(e.x, e.y + 8, 1, ['#fbbf24', '#78716c'], false);
      if (dist(e.x, e.y, nx, ny) > step * 0.5) {
        state.shake = Math.max(state.shake, 4);
        EntitySystem.spawnDebris(e.x, e.y, 8, ['#fbbf24', '#78716c'], false);
        AudioSystem.play('clang');
        phase(c, 'recover', 1.1);
      } else if (done(c)) phase(c, 'recover', 0.6);
    } else if (done(c)) rest(c, 1.4, 2.4);
  },

  conductor(c) {
    const { e, a } = c;
    e.dashCd -= c.dt;
    if (a.phase === 'idle') {
      if (c.d < 80 && e.dashCd <= 0) {
        e.dashCd = 4;
        if (warp(c, state.player.x, state.player.y, 160, c.ang + Math.PI + rand(-1.2, 1.2))) {
          e.shootCd = Math.min(e.shootCd, 0.4);
          return;
        }
      }
      keep(c, 110, 190);
      tryStart(c, 260, 0.45);
    } else if (done(c)) {
      for (const o of [-0.32, 0, 0.32]) shoot(e, c.ang + o, 200, '#fde7c7', 1.7, { look: 'ticket' }, 5);
      rest(c, 1.8, 2.6);
    }
  },

  shield(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      // 振り向くのはゆっくり
      a.ang += clamp(angDiff(c.ang, a.ang), -2.2 * c.dt, 2.2 * c.dt);
      chase(c);
      if (Math.abs(angDiff(c.ang, a.ang)) < 0.5 && tryStart(c, 62, 0.6)) zone(e, e.x, e.y, { shape: 'cone', ang: a.ang, r: 78, half: 0.7 }, 0.6, '#93c5fd');
    } else if (a.phase === 'windup') {
      if (done(c)) phase(c, 'recover', 0.9);
    } else if (done(c)) rest(c, 1.2, 2);
  },

  plumber(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      keep(c, 100, 170);
      tryStart(c, 210, 0.4);
    } else if (done(c)) {
      shoot(e, c.ang, 270, '#67e8f9', 2.4, { look: 'puck', back: 0.75 }, 8);
      AudioSystem.play('throw');
      rest(c, 2.4, 3.2);
    }
  },

  steamer(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      chase(c);
      if (tryStart(c, 100, 0.7)) zone(e, e.x, e.y, { shape: 'cone', ang: a.ang, r: 125, half: 0.5 }, 0.7, '#facc15', { hold: 0.6, look: 'medal' });
    } else if (a.phase === 'windup') {
      if (done(c)) phase(c, 'recover', 1.2);
    } else if (done(c)) rest(c, 1.4, 2.2);
  },

  leech(c) {
    const { e } = c;
    chase(c, 0.75 + Math.sin(state.time * 6 + e.id) * 0.45);
    e.dashCd -= c.dt;
    if (!c.planted && e.dashCd <= 0 && c.d < 110) {
      e.dashCd = 2.6;
      e.vx += Math.cos(c.ang) * 300;
      e.vy += Math.sin(c.ang) * 300;
    }
  },

  smith(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      chase(c);
      if (tryStart(c, 70, 0.8)) zone(e, e.x + Math.cos(a.ang) * 40, e.y + Math.sin(a.ang) * 40, { shape: 'circle', r: 58 }, 0.8, '#67e8f9', { dmg: Math.round(e.atk * 1.3) });
    } else if (a.phase === 'windup') {
      if (done(c)) {
        state.shake = Math.max(state.shake, 5);
        phase(c, 'recover', 1.2);
      }
    } else if (done(c)) rest(c, 0.8, 1.5);
  },

  wisp(c) {
    const { e, a } = c;
    orbit(c, 120);
    if (a.phase === 'idle') tryStart(c, 240, 0.5);
    else if (done(c)) {
      for (let i = 0; i < 6; i++) shoot(e, c.ang + (i * TAU) / 6, 150, '#fb7185', 1.8, { look: 'ember', burn: true }, 5);
      rest(c, 2.2, 3);
    }
  },

  spark(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      keep(c, 90, 180);
      if (tryStart(c, 250, 0.8)) {
        a.tx = rayLen(e, a.ang, 320);
        zone(e, e.x, e.y, { shape: 'line', ang: a.ang, len: a.tx, w: 22 }, 0.8, '#67e8f9', { stun: 0.4 });
      }
    } else if (a.phase === 'windup') {
      if (done(c)) {
        addZap([{ x: e.x, y: e.y }, { x: e.x + Math.cos(a.ang) * a.tx, y: e.y + Math.sin(a.ang) * a.tx }], '#67e8f9', 4, 0.3);
        AudioSystem.play('shock');
        phase(c, 'recover', 0.6);
      }
    } else if (done(c)) rest(c, 1.8, 2.6);
  },

  medic(c) {
    const { e, a } = c;
    e.dashCd -= c.dt;
    let ally: Enemy | null = null;
    let worst = 1;
    for (const o of state.enemies) {
      if (o === e || o.hp <= 0 || o.isBoss || o.kind === 'medic' || dist(o.x, o.y, e.x, e.y) > 220) continue;
      if (o.hp / o.maxHp < worst) { worst = o.hp / o.maxHp; ally = o; }
    }
    if (ally && e.dashCd <= 0) {
      e.dashCd = 1.6;
      const heal = Math.max(1, Math.round(ally.maxHp * 0.12));
      ally.hp = Math.min(ally.maxHp, ally.hp + heal);
      addZap([{ x: e.x, y: e.y }, { x: ally.x, y: ally.y }], '#4ade80', 2.5, 0.35);
      EntitySystem.addText(ally.x, ally.y - 16, `+${heal}`, '#4ade80', 11);
    }
    if (a.phase === 'idle') {
      keep(c, 120, 200);
      tryStart(c, 250, 0.4);
    } else if (done(c)) {
      shoot(e, c.ang, 200, '#4ade80', 1.6, { look: 'orb' });
      rest(c, 2.4, 3.2);
    }
  },

  pod(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      keep(c, 120, 220);
      tryStart(c, 300, 0.6);
    } else if (done(c)) {
      for (const o of [-0.7, 0.7]) shoot(e, c.ang + o, 165, o < 0 ? '#ef4444' : '#facc15', 2.8, { look: 'balloon', homing: 1.5 }, 6);
      rest(c, 2.8, 3.6);
    }
  },

  stalker(c) {
    const { e, a } = c;
    const p = state.player;
    if (a.phase === 'idle') {
      chase(c);
      if (tryStart(c, 260, 0.65)) {
        warp(c, p.x, p.y, 48, p.facing + Math.PI);
        a.ang = c.ang;
        zone(e, e.x, e.y, { shape: 'cone', ang: a.ang, r: 80, half: 0.8 }, 0.65, '#c4b5fd');
      }
    } else if (a.phase === 'windup') {
      if (done(c)) {
        state.slashes.push({ x: e.x + Math.cos(a.ang) * 30, y: e.y + Math.sin(a.ang) * 30, ang: a.ang, color: '#c4b5fd', life: 0.18, maxLife: 0.18 });
        AudioSystem.play('swing');
        phase(c, 'recover', 0.8);
      }
    } else if (done(c)) rest(c, 2, 3);
  },

  lockerMimic(c) {
    const { e, a } = c;
    if (a.phase === 'idle') {
      chase(c, 0.8 + Math.abs(Math.sin(state.time * 7)) * 0.5);
      tryStart(c, 240, 0.55);
    } else if (done(c)) {
      for (const o of [-0.4, -0.2, 0, 0.2, 0.4]) shoot(e, c.ang + o, 210, '#facc15', 1.5, { look: 'scrap' }, 6);
      AudioSystem.play('clang');
      rest(c, 2.2, 3);
    }
  },
};

MOVES.shark = MOVES.trolley;
MOVES.kart = MOVES.trolley;

/** 構えや突進を取り消す */
export function cancelMove(e: Enemy) {
  if (!e.act || e.act.phase === 'idle') return;
  e.act.phase = 'idle';
  e.act.t = 0;
  e.shootCd = Math.max(e.shootCd, 0.8);
}

/** 固有の動きを持つ敵なら動かして true を返す */
export function updateMove(e: Enemy, d: number, ang: number, spd: number, dt: number, planted: boolean) {
  const run = MOVES[e.kind as EnemyKind];
  if (!run) return false;
  e.act ??= { phase: 'idle', t: 0, dur: 0, ang, tx: 0, ty: 0 };
  e.act.t += dt;
  run({ e, a: e.act, d, ang, spd, dt, planted });
  return true;
}

/** 盾で正面を防いでいれば true */
export function blocksHit(e: Enemy) {
  if (e.kind !== 'shield' || !e.act || e.stunTimer > 0 || e.confuseTimer || e.act.phase === 'recover') return false;
  return Math.abs(angDiff(angTo(e, state.player), e.act.ang)) < 1.1;
}

/** 体当たりが通ったときの追加効果 */
export function onTouch(e: Enemy) {
  if (e.kind !== 'leech') return;
  const p = state.player;
  p.mp = Math.max(0, p.mp - p.maxMp * 0.2);
  const heal = Math.round(e.maxHp * 0.15);
  e.hp = Math.min(e.maxHp, e.hp + heal);
  EntitySystem.addText(p.x, p.y - 32, 'ST吸収', '#e879f9', 11);
}

/** 追尾とブーメラン。移動の前に呼ぶ。持ち主に戻ったら true */
export function steerEnemyShot(pr: Projectile, dt: number) {
  const s = pr.foe!;
  const p = state.player;
  const spd = Math.hypot(pr.vx, pr.vy);
  const age = pr.maxLife - pr.life;
  if (s.homing && age < 1.8) {
    const cur = Math.atan2(pr.vy, pr.vx);
    const next = cur + clamp(angDiff(angTo(pr, p), cur), -s.homing * dt, s.homing * dt);
    pr.vx = Math.cos(next) * spd;
    pr.vy = Math.sin(next) * spd;
  }
  if (s.back) {
    const o = pr.owner;
    if (!s.returning && (age > s.back || Pathfinding.isSolid(pr.x + pr.vx * dt, pr.y + pr.vy * dt))) s.returning = true;
    if (s.returning) {
      if (!o || o.hp <= 0 || dist(pr.x, pr.y, o.x, o.y) < 14) return true;
      const t = angTo(pr, o);
      pr.vx = Math.cos(t) * spd;
      pr.vy = Math.sin(t) * spd;
    }
  }
  return false;
}

export function hitEnemyShot(pr: Projectile) {
  const p = state.player;
  const open = p.invuln <= 0;
  CombatSystem.damagePlayer(pr.atk, pr.owner);
  if (open && pr.foe?.burn && p.resistTimer <= 0) p.burnTimer = Math.max(p.burnTimer, 2);
}
