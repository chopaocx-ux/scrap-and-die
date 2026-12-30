import { AFFIXES } from '../data/affixes.ts';
import { FAMILIES } from '../data/enemies.ts';
import type { AffixId, Body, Enemy, ModStacks, Point, SkillCast, SkillField, Weapon } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { dist } from './constants.ts';
import { EntitySystem } from './EntitySystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';

export const mod = (w: Weapon, id: AffixId) => w.mods?.[id] ?? 0;
/** 拡大による範囲の倍率 */
export const sizeOf = (w: Weapon) => 1 + mod(w, 'size') * 0.18;
/** 持続による長さの倍率 */
export const lingerOf = (w: Weapon) => 1 + mod(w, 'linger') * 0.35;

export const newCast = (w: Weapon, dmg: number, pet?: number): SkillCast => ({ w, dmg, procced: new Set(), ended: false, drained: 0, pet });
/** 技を放った者の位置 */
export const casterOf = (pet?: unknown): Body => pet && state.pet ? state.pet : state.player;
const hurt = (cast: SkillCast, e: Enemy, dmg: number, ang: number, knock: number) => CombatSystem.damageEnemy(e, dmg, ang, knock, cast.pet ?? 1);

export function addField(kind: SkillField['kind'], cast: SkillCast, x: number, y: number, o: Partial<SkillField>) {
  const f: SkillField = { kind, cast, x, y, t: 0, dur: 1, r: 40, ang: 0, tick: 0, dmg: cast.dmg, hit: new Set(), ...o };
  state.fields.push(f);
  return f;
}

export function addZap(pts: Point[], color: string, width = 3, life = 0.22) {
  EntitySystem.addFx('zap', 0, 0, 0, color, width, life, { pts, seed: Math.random() * 100 });
}

/** 近くの敵を近い順に */
export function nearestEnemies(x: number, y: number, reach: number, skip: Set<number> = new Set()) {
  return state.enemies
    .filter(e => e.hp > 0 && !skip.has(e.id) && dist(x, y, e.x, e.y) <= reach + e.r && Pathfinding.hasLineOfSight(x, y, e.x, e.y, 3))
    .sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y));
}

/** 技の一撃。モディファイアを乗せて当てる */
export function skillHit(cast: SkillCast, e: Enemy, dmg: number, ang: number, knock: number) {
  if (e.hp <= 0) return;
  const w = cast.w;
  const first = !cast.procced.has(e.id);
  cast.procced.add(e.id);

  let mult = 1;
  const fam = FAMILIES[e.kind];
  mult += 0.4 * mod(w, fam === 'human' ? 'slayHuman' : fam === 'machine' ? 'slayMachine' : 'slayArmor');
  if (e.isBoss) mult += 0.3 * mod(w, 'slayBoss');
  let final = mult === 1 ? dmg : Math.round(dmg * mult);

  const crit = w.crit + (cast.crit ?? 0);
  if (crit > 0 && Math.random() < crit) {
    final = Math.round(final * 1.8);
    EntitySystem.addText(e.x, e.y - 28, '会心', '#fde047', 11);
    AudioSystem.play('crit');
  }
  const exec = mod(w, 'execute');
  let killed = false;
  if (first && exec > 0 && !e.isBoss && Math.random() < 0.03 * exec) {
    killed = true;
    final = Math.max(final, e.hp);
    EntitySystem.addText(e.x, e.y - 30, '即死', '#f43f5e', 14);
    AudioSystem.play('crit');
    EntitySystem.addFx('ring', e.x, e.y, 0, '#f43f5e', 22, 0.3);
  }

  const before = e.hp;
  if (killed) CombatSystem.damageEnemy(e, final, ang, knock * w.knock);
  else hurt(cast, e, final, ang, knock * w.knock);
  const dealt = Math.min(before, before - e.hp);
  const p = state.player;

  if (w.leech > 0 && p.hp > 0 && p.hp < p.maxHp) {
    p.leechBank += dealt * w.leech;
    if (p.leechBank >= 1) {
      const heal = Math.floor(p.leechBank);
      p.leechBank -= heal;
      p.hp = Math.min(p.maxHp, p.hp + heal);
    }
  }

  if (e.hp > 0) applyStatus(cast, e, first);
  if (!first) return;

  // ペットはSTを使わないので、吸収では回復しない
  const drain = cast.pet ? 0 : mod(w, 'drain');
  if (drain > 0) {
    // 1回の発動で戻るのは消費の6割まで
    const cap = w.mpCost * Math.min(0.6, 0.3 + drain * 0.1);
    const gain = Math.min(cap - cast.drained, w.mpCost * (0.12 + drain * 0.08));
    if (gain > 0) {
      cast.drained += gain;
      p.mp = Math.min(p.maxMp, p.mp + gain);
    }
  }
  if (w.blast > 0) {
    CombatSystem.explode(e.x, e.y, 42 + (w.blast - 1) * 8, Math.round(cast.dmg * (0.35 + (w.blast - 1) * 0.15)), true, undefined, cast.pet ?? 1);
  }
  const chain = mod(w, 'chain');
  if (chain > 0) AudioSystem.play('zap', { vol: 0.6 });
  if (chain > 0) {
    for (const o of nearestEnemies(e.x, e.y, 120 + chain * 15, new Set([e.id])).slice(0, chain)) {
      addZap([{ x: e.x, y: e.y }, { x: o.x, y: o.y }], '#7dd3fc', 2.5);
      hurt(cast, o, Math.max(1, Math.round(cast.dmg * 0.4)), 0, 0);
    }
  }
}

/** 継続ダメージの倍率。すでに掛かっていれば強いほうを残す */
export function addDot(e: Enemy, cast: SkillCast, power: number, had: boolean) {
  const v = power * (cast.pet ?? 1);
  e.dotPower = had ? Math.max(e.dotPower ?? 1, v) : v;
}

function applyStatus(cast: SkillCast, e: Enemy, first: boolean) {
  const w = cast.w;
  const boss = e.isBoss;
  if (w.stun > 0) e.stunTimer = Math.max(e.stunTimer, boss ? w.stun * 0.45 : w.stun);
  if (w.shock > 0 || w.element === 'shock') e.stunTimer = Math.max(e.stunTimer, boss ? 0.28 + w.shock * 0.1 : 0.55 + w.shock);
  const hadDot = e.burnTimer > 0 || e.poisonTimer > 0;
  if (w.burn > 0 || w.element === 'fire') e.burnTimer = Math.max(e.burnTimer, w.burn || 2.2);
  if (w.chill > 0 || w.element === 'ice') e.slowTimer = Math.max(e.slowTimer, w.chill || 2.2);
  if (w.poison > 0 || w.element === 'poison') e.poisonTimer = Math.max(e.poisonTimer, w.poison || 3);
  // 炎上や毒が重なるほど、継続ダメージも強くなる
  const dot = Math.max(mod(w, 'burn'), mod(w, 'poison'));
  if (w.burn > 0 || w.poison > 0 || w.element === 'fire' || w.element === 'poison') addDot(e, cast, (1 + Math.max(0, dot - 1) * 0.5), hadDot);

  const sunder = mod(w, 'sunder');
  if (sunder > 0) {
    e.sunder = Math.max(e.sunderTimer ? e.sunder ?? 0 : 0, 0.1 + sunder * 0.1);
    e.sunderTimer = 4;
  }
  const confuse = mod(w, 'confuse');
  if (first && confuse > 0 && !boss && Math.random() < 0.15 + confuse * 0.1) {
    e.confuseTimer = 2 + confuse * 0.6;
    e.dashCd = 0.3;
    e.path = [];
    EntitySystem.addText(e.x, e.y - 28, '混乱', '#e879f9', 11);
  }
}

/** 技の終わりに出る追加攻撃。1回の発動につき1度だけ */
export function endCast(cast: SkillCast, x: number, y: number) {
  if (cast.ended) return;
  cast.ended = true;
  const w = cast.w;
  const pillar = mod(w, 'pillar');
  if (pillar > 0) AudioSystem.play('flame', { vol: 0.6 });
  for (let i = 0; i < pillar; i++) {
    const a = (i / pillar) * Math.PI * 2 + Math.random();
    const off = i === 0 ? 0 : 46;
    let px = x + Math.cos(a) * off;
    let py = y + Math.sin(a) * off;
    if (Pathfinding.isSolid(px, py)) { px = x; py = y; }
    addField('pillar', cast, px, py, { dur: 1.6, r: 34, dmg: Math.max(1, Math.round(cast.dmg * 0.18)) });
  }
  const wave = mod(w, 'wave');
  if (wave > 0) {
    const r = 70 + wave * 14;
    EntitySystem.addFx('quake', x, y, 0, '#e0f2fe', r, 0.35);
    AudioSystem.play('bossImpact', { vol: 0.7 });
    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= r + e.r) hurt(cast, e, Math.max(1, Math.round(cast.dmg * (0.25 + wave * 0.15))), Math.atan2(e.y - y, e.x - x), 140);
    }
  }
}

// ── 装備中に効くもの ──

let passives: ModStacks = {};
export const passive = (id: AffixId) => passives[id] ?? 0;

/** ホットバーの工具から合計を取り直す */
export function refreshPassives() {
  const p = state.player;
  passives = {};
  for (const it of state.hotbar) {
    if (it?.category !== 'weapon' || !it.mods) continue;
    for (const id of Object.keys(it.mods) as AffixId[]) {
      if (AFFIXES[id]?.passive) passives[id] = (passives[id] ?? 0) + it.mods[id]!;
    }
  }
  if (!p) return;
  const hp = Math.round((p.maxHp - p.bonusHp) * 0.12 * passive('vitality'));
  const mp = Math.round((p.maxMp - p.bonusMp) * 0.15 * passive('stamina'));
  if (hp !== p.bonusHp) {
    p.maxHp += hp - p.bonusHp;
    p.bonusHp = hp;
    p.hp = Math.min(p.hp, p.maxHp);
  }
  if (mp !== p.bonusMp) {
    p.maxMp += mp - p.bonusMp;
    p.bonusMp = mp;
    p.mp = Math.min(p.mp, p.maxMp);
  }
}

export function updatePassives(dt: number) {
  refreshPassives();
  const p = state.player;
  const regen = passive('regen');
  if (regen > 0 && p.hp > 0 && p.hp < p.maxHp) {
    p.leechBank += p.maxHp * 0.006 * regen * dt;
    if (p.leechBank >= 1) {
      const heal = Math.floor(p.leechBank);
      p.leechBank -= heal;
      p.hp = Math.min(p.maxHp, p.hp + heal);
    }
  }
}

export const mpRegenMult = () => 1 + passive('recharge') * 0.2;
export const speedMult = () => 1 + Math.min(0.4, passive('swift') * 0.07);
export const statusMult = () => 1 + passive('ward') * 0.6;
/** 相棒強化は、ペット自身が持つ工具のぶんも効く */
export const petMult = (w: Weapon) => 1 + (passive('buddy') + mod(w, 'buddy')) * 0.35;

/** 被弾時の軽減と回避。0 なら回避した */
export function mitigate(dmg: number) {
  const p = state.player;
  const evade = passive('evade');
  if (evade > 0 && Math.random() < Math.min(0.4, evade * 0.08)) {
    EntitySystem.addText(p.x, p.y - 18, '回避', '#a5f3fc', 12);
    AudioSystem.play('throw', { rate: 1.3 });
    return 0;
  }
  const guard = passive('guard');
  return guard > 0 ? Math.max(1, Math.round(dmg * Math.max(0.55, 1 - guard * 0.08))) : dmg;
}

/** 被弾したときの反撃 */
export function retaliate(taken: number, src?: Enemy) {
  const p = state.player;
  const power = 12 + Math.max(1, state.floor) * 4 + p.level * 2;
  const thorns = passive('thorns');
  if (thorns > 0 && src && src.hp > 0) {
    addZap([{ x: p.x, y: p.y }, { x: src.x, y: src.y }], '#fda4af', 2, 0.15);
    CombatSystem.damageEnemy(src, Math.round(taken * (1 + thorns) + power * 0.3 * thorns), Math.atan2(src.y - p.y, src.x - p.x), 120);
  }
  const retort = passive('retort');
  if (retort > 0 && Math.random() < 0.2 + retort * 0.15) {
    EntitySystem.addFx('quake', p.x, p.y, 0, '#fde047', 110, 0.3);
    AudioSystem.play('shock');
    for (const e of [...state.enemies]) {
      if (dist(p.x, p.y, e.x, e.y) > 110 + e.r) continue;
      addZap([{ x: p.x, y: p.y }, { x: e.x, y: e.y }], '#fde047', 2.5);
      e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.2 : 0.5);
      CombatSystem.damageEnemy(e, Math.round(power * (0.6 + retort * 0.4)), 0, 0);
    }
  }
}
