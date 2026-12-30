import { PET_DAMAGE } from '../data/pets.ts';
import type { Enemy, Point, Projectile, ShotFx, SkillCast, SkillField, Weapon, WeaponType } from '../types/index.ts';
import { SKILL_SE } from '../data/se.ts';
import { AudioSystem } from './AudioSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { FLOOR_TEST, TILE, clamp, dist, rand } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EntitySystem } from './EntitySystem.ts';
import { PLANTER_R, activePlanter, hitPlanter, seesPlanter } from './HubSecret.ts';
import { addDot, addField, casterOf, endCast, lingerOf, mod, nearestEnemies, newCast, petMult, sizeOf, skillHit } from './ModSystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';

/** 1回の発動で使う値 */
interface Ctx {
  w: Weapon;
  cast: SkillCast;
  ang: number;
  dmg: number;
  /** 射程 */
  R: number;
  /** 範囲の倍率 */
  S: number;
  /** 何本目か */
  i: number;
  n: number;
  /** 狙った距離。タッチ操作では未指定 */
  aim?: number;
}

/** いま処理している技がペットのものなら、その最終ダメージ倍率 */
let byPet: number | undefined;
const caster = () => casterOf(byPet);
const props = () => (byPet ? [] : [...state.props]);

/** ペットの技は画面を揺らさず、音も控えめにする */
function as<T>(pet: number | undefined, run: () => T): T {
  const prev = byPet;
  byPet = pet;
  AudioSystem.gain = pet ? 0.4 : 1;
  try {
    return run();
  } finally {
    byPet = prev;
    AudioSystem.gain = prev ? 0.4 : 1;
  }
}

const later = (delay: number, run: () => void, pet = byPet) => {
  if (delay <= 0) as(pet, run);
  else state.burstQueue.push({ delay, run: pet ? () => as(pet, run) : run });
};
const shake = (v: number) => { if (!byPet) state.shake = Math.max(state.shake, v); };
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const at = (o: Point, ang: number, d: number): Point => ({ x: o.x + Math.cos(ang) * d, y: o.y + Math.sin(ang) * d });

function lunge(c: Ctx, d: number) {
  if (c.i > 0) return;
  // 踏み込みで鉄扉を壊さない
  Pathfinding.moveWithCollision(caster(), Math.cos(c.ang) * d, Math.sin(c.ang) * d, false);
}

/** 壁の手前で止まる距離 */
export function rayLength(o: Point, ang: number, len: number) {
  for (let d = 8; d < len; d += 8) {
    if (Pathfinding.isSolid(o.x + Math.cos(ang) * d, o.y + Math.sin(ang) * d)) return d - 4;
  }
  return len;
}

function fx(c: Ctx, life: number, o: { at?: Point; R?: number; ang?: number; step?: number; follow?: boolean; pts?: Point[] } = {}) {
  const pos = o.at ?? caster();
  EntitySystem.addFx('tool', pos.x, pos.y, o.ang ?? c.ang, c.w.color, o.R ?? c.R, life, {
    tool: c.w.type, follow: o.follow ?? !o.at, byPet: !!c.cast.pet, size: c.S, seed: Math.random() * 1000, step: o.step ?? 0, pts: o.pts,
  });
}

function inArc(o: Point, ang: number, reach: number, half: number, t: Point, tr: number) {
  const d = dist(o.x, o.y, t.x, t.y);
  if (d > reach + tr) return false;
  if (d < 8 || half >= Math.PI) return true;
  return Math.abs(angDiff(Math.atan2(t.y - o.y, t.x - o.x), ang)) <= half + Math.atan2(tr, d);
}

function inLine(o: Point, ang: number, len: number, halfW: number, t: Point, tr: number) {
  const dx = t.x - o.x;
  const dy = t.y - o.y;
  const along = dx * Math.cos(ang) + dy * Math.sin(ang);
  const side = -dx * Math.sin(ang) + dy * Math.cos(ang);
  return along >= -tr && along <= len + tr && Math.abs(side) <= halfW + tr;
}

type Shape = (t: Point, tr: number) => boolean;
const arc = (o: Point, ang: number, reach: number, half: number): Shape => (t, tr) => inArc(o, ang, reach, half, t, tr);
const circle = (o: Point, r: number): Shape => (t, tr) => dist(o.x, o.y, t.x, t.y) <= r + tr;
const line = (o: Point, ang: number, len: number, halfW: number): Shape => (t, tr) => inLine(o, ang, len, halfW, t, tr);

/** 地下街の植木。プレイヤーの攻撃だけが当たる */
function strikePlanter(cast: SkillCast, o: Point, shape: Shape, walls = false) {
  const t = byPet ? null : activePlanter();
  if (t && shape(t, PLANTER_R) && (walls || seesPlanter(o))) hitPlanter(cast.swing);
}

/** 形の中の敵と木箱に当てる。当たった敵を返す */
function strike(cast: SkillCast, o: Point, shape: Shape, dmg: number, knock: number, opts: { ang?: number; walls?: boolean } = {}) {
  const hit: Enemy[] = [];
  const sees = (t: Point) => opts.walls || Pathfinding.hasLineOfSight(o.x, o.y, t.x, t.y, 3);
  for (const e of [...state.enemies]) {
    if (!shape(e, e.r) || !sees(e)) continue;
    hit.push(e);
    skillHit(cast, e, dmg, opts.ang ?? Math.atan2(e.y - o.y, e.x - o.x), knock);
  }
  for (const pr of props()) {
    if (shape(pr, 12) && sees(pr)) CombatSystem.damageProp(pr, dmg);
  }
  strikePlanter(cast, o, shape, opts.walls);
  return hit;
}

const split = (dmg: number, i: number, n: number) => {
  const base = Math.floor(dmg / n);
  return i === n - 1 ? dmg - base * (n - 1) : base;
};

/** 多段ヒット。持続が付くと、そのぶん追加で当たる */
function ticks(c: Ctx, n: number, gap: number, run: (dmg: number, i: number, total: number) => void) {
  const extra = Math.round(n * (lingerOf(c.w) - 1));
  const total = n + extra;
  for (let i = 0; i < total; i++) {
    const d = i < n ? split(c.dmg, i, n) : Math.max(1, Math.round(c.dmg / n));
    later(i * gap, () => run(d, i, total));
  }
  return total * gap;
}

const stun = (e: Enemy, t: number) => { if (e.hp > 0) e.stunTimer = Math.max(e.stunTimer, e.isBoss ? t * 0.5 : t); };

function clang(c: Ctx) {
  if (c.i > 0 || byPet) return;
  const q = at(caster(), c.ang, c.R * 0.7);
  if (!Pathfinding.getClosedDoorAtTile(Math.floor(q.x / TILE), Math.floor(q.y / TILE))) return;
  AudioSystem.play('clank');
  EntitySystem.spawnDebris(q.x, q.y, 4, ['#facc15', '#ffffff'], false);
}

/** 近接技の終わり */
function finish(c: Ctx, delay: number, d = c.R * 0.6) {
  if (c.i > 0) return;
  later(delay, () => {
    const q = at(caster(), c.ang, rayLength(caster(), c.ang, d));
    endCast(c.cast, q.x, q.y);
  });
}

type ShotOpts = Partial<ShotFx> & { r?: number; speed?: number; range?: number; from?: Point; drag?: number; life?: number; pierce?: number; dmg?: number };

function shoot(c: Ctx, o: ShotOpts = {}) {
  const { r = 6, speed = c.w.speed, range = c.R, from, drag, life = range / speed, pierce = c.w.pierce, dmg = c.dmg, ...extra } = o;
  const pos = from ?? at(caster(), c.ang, 14);
  const pr: Projectile = {
    from: 'player', kind: c.w.type, x: pos.x, y: pos.y,
    vx: Math.cos(c.ang) * speed, vy: Math.sin(c.ang) * speed,
    atk: dmg, color: c.w.color, r: r * c.S, pierce, weapon: c.w, drag,
    life, maxLife: life, hitIds: new Set(), rot: 0,
    shot: { cast: c.cast, knock: 80, size: c.S, bounce: mod(c.w, 'bounce'), homing: mod(c.w, 'homing'), ...extra },
  };
  state.projectiles.push(pr);
  return pr;
}

/** 狙った先の地点。敵がいればそこへ寄せる */
function targetPoint(c: Ctx): Point {
  const p = caster();
  let d = c.aim !== undefined ? clamp(c.aim, 50, c.R) : c.R * 0.7;
  if (c.aim === undefined) {
    const e = state.enemies
      .filter(o => inArc(p, c.ang, c.R, 0.3, o, o.r))
      .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
    if (e) d = dist(p.x, p.y, e.x, e.y);
    const t = !e && !byPet ? activePlanter() : null;
    if (t && inArc(p, c.ang, c.R, 0.3, t, PLANTER_R)) d = dist(p.x, p.y, t.x, t.y);
  }
  return at(p, c.ang, rayLength(p, c.ang, d));
}

interface Skill {
  /** 手に持った工具の動きの長さ */
  motion: number;
  /** かずで増えたときの角度の間隔 */
  spread?: number;
  /** 狙いの予測線。0=直線、3.2以上=円、それ以外は扇の半角 */
  aim: number;
  run: (c: Ctx) => void;
}

export const CRANE_FALL = 0.45;
export const LASER_SWEEP = 0.55;

export const SKILLS: Record<WeaponType, Skill> = {
  // 振り抜いて白い衝撃波を飛ばす。基本は1体にしか当たらない
  pipe: {
    motion: 0.2, spread: 0.3, aim: 0,
    run(c) {
      const drag = 0.85;
      if (c.i === 0) fx(c, 0.14, { R: 30 });
      // 減速ぶんを見込んで、ちょうど range まで届く寿命にする
      shoot(c, { r: 13, drag, life: c.R / (c.w.speed * (1 - drag / 3)), from: at(caster(), c.ang, 10), knock: 120, stopOnProp: true });
    },
  },
  wrench: {
    motion: 0.28, aim: 1.25,
    run(c) {
      lunge(c, 12);
      shake(5);
      fx(c, 0.28);
      strike(c.cast, caster(), arc(caster(), c.ang, c.R, 1.25 * c.S), c.dmg, 160);
      clang(c);
      finish(c, 0.08);
    },
  },
  crowbar: {
    motion: 0.3, aim: 0.9,
    run(c) {
      lunge(c, 8);
      fx(c, 0.32);
      ticks(c, 2, 0.13, (d, i) => {
        if (i === 1) { lunge(c, 8); shake(4); }
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.9 * c.S), d, i === 0 ? 30 : 240);
      });
      clang(c);
      finish(c, 0.15);
    },
  },
  driver: {
    motion: 0.24, aim: 0, spread: 0.2,
    run(c) {
      c.cast.crit = 0.2;
      lunge(c, 10);
      fx(c, 0.26);
      ticks(c, 3, 0.07, d => strike(c.cast, caster(), line(caster(), c.ang, c.R, 12 * c.S), d, 25, { ang: c.ang }));
      clang(c);
      finish(c, 0.16, c.R * 0.8);
    },
  },
  shovel: {
    motion: 0.28, aim: 0.3, spread: 0.24,
    run(c) {
      if (c.i === 0) fx(c, 0.28, { R: 46 });
      c.cast.dmg = c.dmg * 2;
      shoot(c, { r: 8, speed: c.w.speed * rand(0.9, 1.1), knock: 110, stopOnProp: true });
    },
  },
  cutter: {
    motion: 0.3, aim: 0.7,
    run(c) {
      lunge(c, 10);
      fx(c, 0.3);
      ticks(c, 2, 0.1, (d, i) => {
        if (i === 1) shake(4);
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.7 * c.S), d, i === 0 ? 20 : 90);
      });
      clang(c);
      finish(c, 0.12);
    },
  },
  hammer: {
    motion: 0.36, aim: 1.45,
    run(c) {
      fx(c, 0.5);
      later(0.12, () => {
        lunge(c, 14);
        shake(9);
        if (c.i === 0) AudioSystem.play('smash');
        const q = at(caster(), c.ang, c.R * 0.6);
        EntitySystem.spawnDebris(q.x, q.y, 8, ['#a8a29e', '#78716c', c.w.color], false);
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 1.45 * c.S), c.dmg, 260);
        clang(c);
      });
      finish(c, 0.14);
    },
  },
  axe: {
    motion: 0.22, aim: 0, spread: 0.35,
    run(c) {
      if (c.i === 0) fx(c, 0.18, { R: 34 });
      c.cast.dmg = c.dmg * 2;
      shoot(c, { r: 15, pierce: 999, back: true, knock: 30 });
    },
  },
  drill: {
    motion: 0.26, aim: 0,
    run(c) {
      const dur = ticks(c, 4, 0.055, d => {
        lunge(c, 7);
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.34 * c.S), d, 40);
      });
      fx(c, dur + 0.06);
      clang(c);
      finish(c, dur, c.R * 0.8);
    },
  },
  saw: {
    motion: 0.26, aim: 0.85,
    run(c) {
      lunge(c, 10);
      fx(c, 0.28);
      ticks(c, 3, 0.07, (d, i) => {
        const q = at(caster(), c.ang + (i - 1) * 0.5, c.R * 0.7);
        EntitySystem.spawnDebris(q.x, q.y, 3, ['#fde047', '#ffffff'], false);
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.85 * c.S), d, 70);
      });
      clang(c);
      finish(c, 0.16);
    },
  },
  nailgun: {
    motion: 0.14, aim: 0, spread: 0.16,
    run(c) {
      if (c.i === 0) fx(c, 0.1, { R: 22 });
      shoot(c, { r: 6 });
    },
  },
  grinder: {
    motion: 0.34, aim: 4, spread: Math.PI,
    run(c) {
      const r = c.R * (1 + (c.S - 1) * 0.6);
      const dur = ticks(c, 4, 0.08, d => strike(c.cast, caster(), circle(caster(), r), d, 50, { walls: true }));
      fx(c, dur + 0.04, { R: r, step: c.i });
      clang(c);
      finish(c, dur, 0);
    },
  },
  sander: {
    motion: 0.36, aim: 0.78,
    run(c) {
      const dur = ticks(c, 5, 0.07, d => {
        const q = at(caster(), c.ang + rand(-0.5, 0.5), c.R * 0.7);
        EntitySystem.spawnDebris(q.x, q.y, 2, ['#d6d3d1', c.w.color], false);
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.78 * c.S), d, 30);
      });
      fx(c, dur + 0.04);
      clang(c);
      finish(c, dur);
    },
  },
  chainsaw: {
    motion: 0.36, aim: 0.62,
    run(c) {
      const dur = ticks(c, 5, 0.07, d => {
        const q = at(caster(), c.ang, c.R * 0.75);
        EntitySystem.spawnDebris(q.x, q.y, 3, [c.w.color, '#fef08a'], false);
        shake(2);
        strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.62 * c.S), d, 35);
      });
      fx(c, dur + 0.04);
      clang(c);
      finish(c, dur);
    },
  },
  riveter: {
    motion: 0.24, aim: 0,
    run(c) {
      if (c.i === 0) { fx(c, 0.24, { R: 60 }); shake(4); }
      shoot(c, { r: 7, knock: 130 });
    },
  },
  welder: {
    motion: 0.24, aim: 0.72,
    run(c) {
      fx(c, 0.3);
      for (const e of strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.72 * c.S), c.dmg, 40)) stun(e, 0.5);
      clang(c);
      finish(c, 0.1);
    },
  },
  sprayer: {
    motion: 0.34, aim: 0.72,
    run(c) {
      const dur = ticks(c, 3, 0.1, d => {
        for (const e of strike(c.cast, caster(), arc(caster(), c.ang, c.R, 0.72 * c.S), d, 15)) {
          if (e.hp > 0) e.slowTimer = Math.max(e.slowTimer, e.isBoss ? 1.2 : 2.4);
        }
      });
      fx(c, dur + 0.2);
      if (c.i === 0) {
        const q = at(caster(), c.ang, rayLength(caster(), c.ang, c.R * 0.6));
        addField('frost', c.cast, q.x, q.y, { r: 46 * c.S, dur: 1.6 * lingerOf(c.w), dmg: 0 });
      }
      clang(c);
      finish(c, dur);
    },
  },
  washer: {
    motion: 0.4, aim: 0, spread: 0.22,
    run(c) {
      const dur = ticks(c, 5, 0.07, d => {
        const len = rayLength(caster(), c.ang, c.R);
        strike(c.cast, caster(), line(caster(), c.ang, len, 18 * c.S), d, 110, { ang: c.ang, walls: true });
      });
      fx(c, dur + 0.06, { R: rayLength(caster(), c.ang, c.R) });
      clang(c);
      finish(c, dur, c.R * 0.8);
    },
  },
  winch: {
    motion: 0.5, aim: 0, spread: 0.25,
    run(c) {
      if (c.i === 0) fx(c, 0.3, { R: 20 });
      shoot(c, { r: 10, hook: true, knock: 0, stopOnProp: true, pierce: 0 });
    },
  },
  burner: {
    motion: 0.26, aim: 0, spread: 0.2,
    run(c) {
      if (c.i === 0) fx(c, 0.26, { R: 50 });
      shoot(c, { r: 8, blastR: 64 * c.S, knock: 160 });
    },
  },
  jack: {
    motion: 0.34, aim: 1.2,
    run(c) {
      lunge(c, 8);
      const q = at(caster(), c.ang, c.R * 0.55);
      const o = { x: caster().x, y: caster().y };
      fx(c, 0.55, { at: o });
      later(0.1, () => {
        shake(10);
        if (c.i === 0) AudioSystem.play('piston');
        for (const e of strike(c.cast, o, arc(o, c.ang, c.R, 1.2 * c.S), c.dmg, 300)) {
          if (dist(q.x, q.y, e.x, e.y) <= 34 * c.S + e.r) stun(e, 0.4);
        }
        clang(c);
      });
      finish(c, 0.12, c.R * 0.55);
    },
  },
  stunner: {
    motion: 0.18, aim: 0,
    run(c) {
      if (c.i === 0) fx(c, 0.16, { R: 30 });
      shoot(c, { r: 7 });
    },
  },
  magnet: {
    motion: 0.4, aim: 4, spread: Math.PI,
    run(c) {
      const r = c.R * (1 + (c.S - 1) * 0.6);
      fx(c, 0.45, { R: r, step: c.i });
      const p = caster();
      if (c.i === 0) {
        for (const e of state.enemies) {
          const d = dist(p.x, p.y, e.x, e.y);
          if (e.isBoss || d > r + 50 + e.r || d < 30) continue;
          const a = Math.atan2(p.y - e.y, p.x - e.x);
          const pull = Math.min(420, (d - 26) * 3.2);
          e.vx = Math.cos(a) * pull;
          e.vy = Math.sin(a) * pull;
        }
      }
      later(0.18, () => ticks(c, 3, 0.07, (d, i) => {
        if (i === 0) shake(5);
        strike(c.cast, p, circle(p, r), d, 20, { walls: true });
      }));
      clang(c);
      finish(c, 0.36, 0);
    },
  },
  coil: {
    motion: 0.3, aim: 0.5, spread: 0.4,
    run(c) {
      const p = caster();
      const pts: Point[] = [at(p, c.ang, 16)];
      const seen = new Set<number>();
      const cands = state.enemies.filter(e => inArc(p, c.ang, c.R, 0.5 * c.S, e, e.r) && Pathfinding.hasLineOfSight(p.x, p.y, e.x, e.y, 3))
        .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y));
      let cur: Enemy | undefined = cands[c.i % Math.max(1, cands.length)];
      const jumps = 4 + mod(c.w, 'size');
      for (let j = 0; cur && j < jumps; j++) {
        seen.add(cur.id);
        pts.push({ x: cur.x, y: cur.y });
        const next: Enemy | undefined = nearestEnemies(cur.x, cur.y, 130 * c.S, seen)[0];
        skillHit(c.cast, cur, Math.max(1, Math.round(c.dmg * Math.max(0.6, 1 - j * 0.12))), c.ang, 20);
        cur = next;
      }
      const planter = pts.length === 1 && !byPet ? activePlanter() : null;
      if (planter && inArc(p, c.ang, c.R, 0.3 * c.S, planter, PLANTER_R) && seesPlanter(p)) {
        pts.push({ ...planter });
        hitPlanter(c.cast.swing);
      }
      if (pts.length === 1) pts.push(at(p, c.ang, rayLength(p, c.ang, c.R * 0.7)));
      const end = pts[pts.length - 1];
      for (const pr of props()) if (inLine(p, c.ang, dist(p.x, p.y, pts[1].x, pts[1].y), 14, pr, 12)) CombatSystem.damageProp(pr, c.dmg);
      fx(c, 0.32, { at: { x: 0, y: 0 }, ang: 0, pts });
      clang(c);
      if (c.i === 0) later(0.1, () => endCast(c.cast, end.x, end.y));
    },
  },
  turret: {
    motion: 0.3, aim: 0, spread: 1.3,
    run(c) {
      const p = caster();
      const q = at(p, c.ang, rayLength(p, c.ang, 34));
      const mine = state.fields.filter(f => f.kind === 'turret' && !!f.cast.pet === !!c.cast.pet);
      if (mine.length >= 1 + c.n) mine[0].t = mine[0].dur;
      const shot = Math.max(1, Math.round(c.dmg * 0.5));
      const f = addField('turret', newCast(c.w, shot, c.cast.pet), q.x, q.y, { r: c.R * c.S, dur: 5 * lingerOf(c.w), ang: c.ang, dmg: shot, tick: 0.3 });
      // 植木へ向けて置いたときは、1発だけ撃つ
      const planter = c.i === 0 && !byPet ? activePlanter() : null;
      if (planter && inArc(p, c.ang, f.r, 0.5, planter, PLANTER_R) && seesPlanter(q)) {
        later(0.3, () => {
          f.k = 0.1;
          f.ang = Math.atan2(planter.y - q.y, planter.x - q.x);
          AudioSystem.play('nailgun', { vol: 0.5, rate: 1.15 });
          shoot({ ...c, ang: f.ang }, { r: 5, from: at(q, f.ang, 4), range: f.r + 40 });
        });
      }
      fx(c, 0.35, { at: q, R: 26 });
    },
  },
  laser: {
    motion: 0.6, aim: LASER_SWEEP, spread: 0.5,
    run(c) {
      const p = caster();
      if (c.i === 0) fx(c, 0.2, { R: 24 });
      addField('laser', c.cast, p.x, p.y, { r: c.R, dur: 0.55 * lingerOf(c.w), ang: c.ang, k: c.i % 2 === 0 ? 1 : -1, dmg: Math.round(c.dmg * lingerOf(c.w)) });
      clang(c);
    },
  },
  crane: {
    motion: 0.4, aim: 0, spread: 0.45,
    run(c) {
      const q = targetPoint(c);
      if (c.i === 0) fx(c, 0.35, { R: 40 });
      addField('crane', c.cast, q.x, q.y, { r: 72 * c.S, dur: CRANE_FALL + 0.5, ang: c.ang, t: -c.i * 0.08, k: c.i });
    },
  },
};

export const burstGap = (w: Weapon) => Math.max(0.085, Math.min(0.3, SKILLS[w.type].motion * 0.6));

/** fromPet なら、ペットの位置から同じ技を放つ */
export function fireSkill(w: Weapon, ang: number, aim?: number, fromPet = false, swing = { hit: false }) {
  const p = state.player;
  const pet = fromPet ? state.pet : null;
  if (fromPet && !pet) return;
  const sk = SKILLS[w.type] ?? SKILLS.wrench;
  const dmg = Math.round((w.atk + p.level * 2) * CombatSystem.getPlayerAtkMult() * (pet ? petMult(w) : 1));
  const cast = newCast(w, dmg, pet ? PET_DAMAGE : undefined);
  cast.swing = swing;
  const n = w.count || 1;
  const motion = sk.motion * (w.type === 'turret' ? 1 : lingerOf(w));
  const m = { tool: w.type, color: w.color, ang, life: motion, maxLife: motion };
  if (pet) pet.motion = m;
  else state.skillMotion = m;
  as(cast.pet, () => {
    for (const [id, o] of SKILL_SE[w.type] ?? SKILL_SE.wrench) AudioSystem.play(id, o);
    const spread = sk.spread ?? 0.16;
    for (let i = 0; i < n; i++) {
      // 円形の技は向きを均等に散らす
      const off = spread >= Math.PI ? (i / n) * Math.PI * 2 : (i - (n - 1) / 2) * spread;
      sk.run({ w, cast, ang: ang + off, dmg, R: w.range, S: sizeOf(w), i, n, aim });
    }
  });
}

/** ペットが連射ぶんも含めて撃つ */
export function firePetSkill(w: Weapon, ang: number, aim: number) {
  const shots = w.burst || 1;
  for (let b = 0; b < shots; b++) later(b * burstGap(w), () => fireSkill(w, ang, aim, true), PET_DAMAGE);
}

// ── 弾 ──

function hitFx(pr: Projectile, x: number, y: number) {
  const ang = Math.atan2(pr.vy, pr.vx);
  if (pr.kind === 'pipe') EntitySystem.addFx('impact', x, y, 0, '#fef9c3', 16, 0.24);
  else EntitySystem.addFx('hit', x, y, ang, pr.color, 14 * pr.shot!.size, 0.24, { tool: pr.kind as WeaponType, seed: Math.random() * 100 });
}

function blast(pr: Projectile, r: number) {
  const s = pr.shot!;
  AudioSystem.play('explode');
  shake(9);
  DecalLayer.stampScorch(pr.x, pr.y, r * 0.55);
  EntitySystem.spawnDebris(pr.x, pr.y, 16, ['#fb923c', '#facc15', '#ef4444', '#27272a'], true);
  EntitySystem.addFx('hit', pr.x, pr.y, 0, pr.color, r, 0.45, { tool: 'burner', seed: Math.random() * 100 });
  strike(s.cast, pr, circle(pr, r), pr.atk, s.knock, { walls: true });
}

function turnBack(pr: Projectile) {
  const s = pr.shot!;
  if (s.returning) return;
  s.returning = true;
  pr.hitIds.clear();
  pr.life = 1.5;
  endCast(s.cast, pr.x, pr.y);
}

function endShot(pr: Projectile) {
  const s = pr.shot!;
  if (s.blastR) blast(pr, s.blastR);
  endCast(s.cast, pr.x, pr.y);
  return true;
}

/** 工具の弾を1フレーム進める。消えるなら true */
export function updateShot(pr: Projectile, dt: number): boolean {
  return as(pr.shot!.cast.pet, () => stepShot(pr, dt));
}

function stepShot(pr: Projectile, dt: number): boolean {
  const s = pr.shot!;
  const p = caster();
  pr.life -= dt;
  pr.rot += dt * 18;

  if (s.returning) {
    const a = Math.atan2(p.y - pr.y, p.x - pr.x);
    const sp = s.hook ? 720 : 480;
    const d = dist(pr.x, pr.y, p.x, p.y);
    if (d < 26 || pr.life <= 0) {
      if (s.held && s.held.hp > 0) { stun(s.held, 0.5); hitFx(pr, s.held.x, s.held.y); }
      return true;
    }
    const stepLen = Math.min(d, sp * dt);
    pr.vx = Math.cos(a) * sp;
    pr.vy = Math.sin(a) * sp;
    pr.x += Math.cos(a) * stepLen;
    pr.y += Math.sin(a) * stepLen;
    if (s.hook) {
      const e = s.held;
      if (e && e.hp > 0 && !e.isBoss && state.floor !== FLOOR_TEST && d > 34) {
        Pathfinding.moveWithCollision(e, pr.x - e.x, pr.y - e.y);
        e.vx = e.vy = 0;
      }
      return false;
    }
  } else {
    if (s.homing > 0) {
      const cur = Math.atan2(pr.vy, pr.vx);
      const t = nearestEnemies(pr.x, pr.y, 160 + s.homing * 40, pr.hitIds).find(e => Math.abs(angDiff(Math.atan2(e.y - pr.y, e.x - pr.x), cur)) < 1.3);
      if (t) {
        const turn = (3 + s.homing * 2.5) * dt;
        const na = cur + clamp(angDiff(Math.atan2(t.y - pr.y, t.x - pr.x), cur), -turn, turn);
        const sp = Math.hypot(pr.vx, pr.vy);
        pr.vx = Math.cos(na) * sp;
        pr.vy = Math.sin(na) * sp;
      }
    }
    const age = 1 - Math.max(0, pr.life) / pr.maxLife;
    // 衝撃波と斧は射程の終わり際に失速する
    const pace = pr.drag ? 1 - pr.drag * age * age : s.back ? 1.3 - age * 0.9 : 1;
    const ox = pr.x;
    const oy = pr.y;
    pr.x += pr.vx * dt * pace;
    pr.y += pr.vy * dt * pace;
    const planter = byPet ? null : activePlanter();
    if (planter && dist(pr.x, pr.y, planter.x, planter.y) < pr.r + PLANTER_R) {
      hitPlanter(s.cast.swing);
      if (s.blastR) return endShot(pr);
      if (s.stopOnProp && !s.hook) { hitFx(pr, pr.x, pr.y); return endShot(pr); }
    }

    if (Pathfinding.isSolid(pr.x, pr.y)) {
      if (Pathfinding.getClosedDoorAtTile(Math.floor(pr.x / TILE), Math.floor(pr.y / TILE))) {
        AudioSystem.play('clank');
        EntitySystem.spawnDebris(pr.x, pr.y, 4, ['#facc15', '#ffffff'], false);
      }
      const hitX = Pathfinding.isSolid(pr.x, oy);
      const hitY = Pathfinding.isSolid(ox, pr.y);
      pr.x = ox;
      pr.y = oy;
      if (s.back || s.hook) {
        hitFx(pr, pr.x, pr.y);
        turnBack(pr);
        return false;
      }
      if (s.bounce > 0) {
        s.bounce--;
        if (hitX || !hitY) pr.vx = -pr.vx;
        if (hitY || !hitX) pr.vy = -pr.vy;
        pr.hitIds.clear();
        pr.life = Math.max(pr.life, pr.maxLife * 0.5);
        EntitySystem.addFx('spark', pr.x, pr.y, 0, pr.color, 10, 0.15);
        return false;
      }
      if (s.blastR) { blast(pr, s.blastR * 0.9); endCast(s.cast, pr.x, pr.y); return true; }
      hitFx(pr, pr.x, pr.y);
      return endShot(pr);
    }
    if (pr.life <= 0) {
      if (s.back || s.hook) { turnBack(pr); return false; }
      if (pr.kind !== 'pipe' && !s.blastR) EntitySystem.addFx('spark', pr.x, pr.y, Math.atan2(pr.vy, pr.vx), pr.color, 9, 0.14);
      return endShot(pr);
    }
  }

  for (const e of [...state.enemies]) {
    if (pr.hitIds.has(e.id) || dist(pr.x, pr.y, e.x, e.y) >= pr.r + e.r) continue;
    pr.hitIds.add(e.id);
    if (s.blastR) {
      if (pr.pierce > 0) { pr.pierce--; blast(pr, s.blastR); continue; }
      return endShot(pr);
    }
    skillHit(s.cast, e, pr.atk, Math.atan2(pr.vy, pr.vx), s.knock);
    hitFx(pr, e.x, e.y);
    if (s.hook) {
      s.held = e;
      stun(e, 0.5);
      shake(4);
      turnBack(pr);
      return false;
    }
    if (pr.pierce > 0) pr.pierce--;
    else return endShot(pr);
  }
  for (const prop of props()) {
    if (dist(pr.x, pr.y, prop.x, prop.y) >= pr.r + 12) continue;
    if (s.blastR) return endShot(pr);
    CombatSystem.damageProp(prop, pr.atk);
    if (s.hook) { hitFx(pr, prop.x, prop.y); turnBack(pr); return false; }
    if (s.stopOnProp) { hitFx(pr, prop.x, prop.y); return endShot(pr); }
    break;
  }
  return false;
}

// ── その場に残る技 ──

export function laserAngle(f: SkillField) {
  const k = clamp(f.t / f.dur, 0, 1);
  return f.ang + (k * 2 - 1) * LASER_SWEEP * (f.k ?? 1);
}

/** 火柱やレーザーの炎上。ペットのぶんは弱める */
function ignite(e: Enemy, cast: SkillCast, t: number) {
  const had = e.burnTimer > 0 || e.poisonTimer > 0;
  if (cast.pet) addDot(e, cast, 1, had);
  else if ((e.dotPower ?? 1) < 1) e.dotPower = 1;
  e.burnTimer = Math.max(e.burnTimer, t);
}

function updateField(f: SkillField, dt: number) {
  f.t += dt;
  f.tick -= dt;
  const w = f.cast.w;
  switch (f.kind) {
    case 'pillar':
      if (f.tick > 0) return;
      f.tick = 0.4;
      for (const e of [...state.enemies]) {
        if (dist(f.x, f.y, e.x, e.y) > f.r + e.r) continue;
        ignite(e, f.cast, 1.5);
        CombatSystem.damageEnemy(e, f.dmg, 0, 0, f.cast.pet ?? 1);
      }
      return;
    case 'frost':
      for (const e of state.enemies) {
        if (dist(f.x, f.y, e.x, e.y) <= f.r + e.r) e.slowTimer = Math.max(e.slowTimer, 0.6);
      }
      return;
    case 'turret': {
      if (f.tick > 0) return;
      const t = nearestEnemies(f.x, f.y, f.r).find(e => Pathfinding.isTileExplored(e.x, e.y));
      if (!t) { f.tick = 0.1; return; }
      f.tick = 0.45;
      f.k = 0.1;
      f.ang = Math.atan2(t.y - f.y, t.x - f.x);
      AudioSystem.play('nailgun', { vol: 0.5, rate: 1.15 });
      // 追加効果は2発に1回まで
      f.n = (f.n ?? 0) + 1;
      if (f.n % 2 === 1) f.cast = newCast(w, f.dmg * 2, f.cast.pet);
      shoot({ w, cast: f.cast, ang: f.ang, dmg: f.dmg, R: f.r + 40, S: 1, i: 0, n: 1 }, { r: 5, from: at(f, f.ang, 12), knock: 30 });
      return;
    }
    case 'laser': {
      const p = caster();
      f.x = p.x;
      f.y = p.y;
      const a = laserAngle(f);
      const len = rayLength(p, a, f.r);
      const shape = line(p, a, len, 10 * sizeOf(w));
      for (const e of [...state.enemies]) {
        if (f.hit.has(e.id) || !shape(e, e.r)) continue;
        f.hit.add(e.id);
        skillHit(f.cast, e, f.dmg, a, 30);
        if (e.hp > 0) ignite(e, f.cast, 2);
        EntitySystem.addFx('hit', e.x, e.y, a, w.color, 16, 0.25, { tool: 'laser', seed: Math.random() * 100 });
      }
      for (const pr of props()) {
        const id = -1 - Math.round(pr.x * 4096 + pr.y);
        if (f.hit.has(id) || !shape(pr, 12)) continue;
        f.hit.add(id);
        CombatSystem.damageProp(pr, f.dmg);
      }
      strikePlanter(f.cast, p, shape);
      if (f.t >= f.dur) {
        const q = at(p, f.ang, rayLength(p, f.ang, f.r * 0.6));
        endCast(f.cast, q.x, q.y);
      }
      return;
    }
    case 'crane':
      if (f.t < CRANE_FALL || f.hit.size) return;
      f.hit.add(-1);
      shake(12);
      AudioSystem.play('smash', { rate: 0.85 });
      AudioSystem.play('bossImpact', { vol: 0.7 });
      DecalLayer.stampScorch(f.x, f.y, f.r * 0.5);
      EntitySystem.spawnDebris(f.x, f.y, 18, ['#a1a1aa', '#52525b', '#78716c', w.color], true);
      EntitySystem.addFx('hit', f.x, f.y, 0, w.color, f.r, 0.5, { tool: 'crane', seed: Math.random() * 100 });
      for (const e of strike(f.cast, f, circle(f, f.r), f.dmg, 220, { walls: true })) stun(e, 0.5);
      endCast(f.cast, f.x, f.y);
      return;
  }
}

export function updateFields(dt: number) {
  for (const f of [...state.fields]) {
    if (f.kind === 'turret' && f.k) f.k = Math.max(0, f.k - dt);
    as(f.cast.pet, () => updateField(f, dt));
  }
  state.fields = state.fields.filter(f => f.t < f.dur);
}
