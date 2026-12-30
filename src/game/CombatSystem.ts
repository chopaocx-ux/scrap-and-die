import type { Door, Enemy, Item, Projectile, Prop, Trap, Weapon } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { noteEnemy } from './Codex.ts';
import { FLOOR_TEST, TILE, clamp, dist, randInt } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EntitySystem } from './EntitySystem.ts';
import { InventoryDnD } from './InventoryDnD.ts';
import { ItemFactory } from './ItemFactory.ts';
import { Pathfinding } from './Pathfinding.ts';
import { dragState, mouse, state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** 木箱破壊用の接触攻撃・工具スキル・投擲・感電・爆発 */
export const CombatSystem = {
  hitWeapon: null as Weapon | null,
  aoeLock: false,

  getPlayerAtkMult() {
    return state.player && state.player.atkBuff > 0 ? 1.35 : 1.0;
  },

  revealMimic(e: Enemy) {
    if (!e.hidden) return;
    e.hidden = false;
    EntitySystem.addText(e.x, e.y - 18, 'ミミック!', '#f59e0b', 12);
  },

  tryAutoAttack() {
    const p = state.player;
    if (!p || p.autoAtkCd > 0) return;
    if (p.stunTimer > 0) return;

    const activeW = state.hotbar[state.activeSlot];
    const baseAtk = activeW && activeW.category === 'weapon' ? Math.round(activeW.atk * 0.72) : 10;
    const reach = 46;
    let prop: Prop | null = null;
    let bestDist = reach;
    for (const pr of state.props) {
      const d = dist(p.x, p.y, pr.x, pr.y) - 12;
      if (d < bestDist) {
        bestDist = d;
        prop = pr;
      }
    }
    if (!prop) return;

    p.autoAtkCd = 0.26;
    const ang = Math.atan2(prop.y - p.y, prop.x - p.x);
    p.facing = ang;
    AudioSystem.autoSlash();
    state.slashes.push({
      x: p.x + Math.cos(ang) * 16,
      y: p.y + Math.sin(ang) * 16,
      ang,
      color: activeW && activeW.category === 'weapon' ? activeW.color : '#a8a29e',
      life: 0.12,
      maxLife: 0.12,
    });
    this.damageProp(prop, Math.round((baseAtk + p.level * 2) * this.getPlayerAtkMult()) + 6);
    p.mp = Math.min(p.maxMp, p.mp + 3);
  },

  poseSkill(w: Weapon, ang: number, life: number) {
    state.skillMotion = { tool: w.type, style: w.style, ang, life, maxLife: life };
  },

  lunge(ang: number, distPx: number) {
    const p = state.player;
    Pathfinding.moveWithCollision(p, Math.cos(ang) * distPx, Math.sin(ang) * distPx, true);
  },

  /** 視界内で最も近い敵の方向。いなければ今の向き */
  autoAim() {
    const p = state.player;
    let ang = p.facing;
    let best = 420;
    for (const e of state.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < best && Pathfinding.isTileExplored(e.x, e.y) && Pathfinding.hasLineOfSight(p.x, p.y, e.x, e.y, 4)) {
        best = d;
        ang = Math.atan2(e.y - p.y, e.x - p.x);
      }
    }
    return ang;
  },

  /** aimAng を省くとマウスの方向へ撃つ */
  castWeaponSkill(isHold = false, aimAng?: number) {
    if (state.mode !== 'play' || state.paused || state.modalOpen || dragState.active) return;
    const p = state.player;
    if (p.stunTimer > 0) return;
    const w = state.hotbar[state.activeSlot];
    if (!w || w.category !== 'weapon') {
      if (!isHold) UISystem.toast('工具がセットされていません', 'text-amber-300');
      return;
    }
    if (w.cdLeft > 0) return;
    if (p.mp < w.mpCost) {
      if (!isHold) UISystem.toast('STが足りません', 'text-cyan-300');
      return;
    }

    p.mp -= w.mpCost;
    w.cdLeft = w.cd;
    const ang = aimAng ?? Math.atan2(mouse.worldY - p.y, mouse.worldX - p.x);
    p.facing = ang;
    this.poseSkill(w, ang, w.style === 'shot' ? 0.12 : 0.24);

    const shots = w.burst || 1;
    for (let b = 0; b < shots; b++) {
      state.burstQueue.push({ delay: b * 0.085, weapon: w, ang });
    }
  },

  fireWeaponVolley(w: Weapon, baseAng: number) {
    const p = state.player;
    this.hitWeapon = w;
    AudioSystem.skillCast();
    EntitySystem.addFx('flash', p.x + Math.cos(baseAng) * 18, p.y + Math.sin(baseAng) * 18, baseAng, w.color, w.type === 'burner' ? 16 : 12, 0.12);
    const count = w.count || 1;
    const spread = count > 1 ? 0.16 : 0;
    const dmg = Math.round((w.atk + p.level * 2) * this.getPlayerAtkMult());

    if (w.style !== 'shot') {
      for (let i = 0; i < count; i++) {
        const ang = baseAng + (i - (count - 1) / 2) * spread;
        if (w.style === 'sweep') this.resolveSweep(w, ang, dmg);
        else if (w.style === 'smash') this.beginSmash(w, ang, dmg);
        else if (w.style === 'thrust') this.beginTicks(w, ang, dmg, 'drill', 4, 0.055);
        else if (w.style === 'grind') this.beginTicks(w, ang, dmg, 'chainsaw', 5, 0.07);
        else if (w.style === 'spin') this.beginTicks(w, ang, dmg, 'grinder', 4, 0.08);
        else if (w.style === 'cone') this.resolveCone(w, ang, dmg);
        else this.beginSlashFlurry(w, ang, dmg);
      }
      this.hitWeapon = null;
      return;
    }

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spread;
      const ang = baseAng + offset;
      const life = w.range / w.speed;
      state.projectiles.push({
        from: 'player',
        kind: w.type,
        x: p.x + Math.cos(ang) * 14,
        y: p.y + Math.sin(ang) * 14,
        vx: Math.cos(ang) * w.speed,
        vy: Math.sin(ang) * w.speed,
        atk: dmg,
        color: w.color,
        r: w.type === 'burner' ? 8 : w.type === 'saw' ? 9 : 6,
        pierce: w.pierce || 0,
        explosive: !!w.explosive,
        boomerang: !!w.boomerang,
        weapon: w,
        life,
        maxLife: life,
        hitIds: new Set(),
        rot: 0,
      });
    }
    this.hitWeapon = null;
  },

  beginSlashFlurry(w: Weapon, ang: number, dmg: number) {
    const total = w.type === 'cutter' ? 2 : 3;
    this.resolveSlash(w, ang, 0, total, dmg);
    for (let i = 1; i < total; i++) {
      state.burstQueue.push({ delay: i * (w.type === 'cutter' ? 0.1 : 0.07), weapon: w, ang, slash: { index: i, total, dmg } });
    }
  },

  resolveSweep(w: Weapon, ang: number, dmg: number) {
    const p = state.player;
    this.lunge(ang, 12);
    this.poseSkill(w, ang, 0.28);
    state.shake = Math.max(state.shake, 6);
    EntitySystem.addFx('sweep', p.x, p.y, ang, w.color, w.range, 0.28, w.type);
    EntitySystem.addFx('sweep', p.x, p.y, ang - 0.35, w.color, w.range * 0.82, 0.18, w.type);
    this.hitMeleeArc(ang, w.range, 1.25, dmg, 160);
    this.clangMeleeDoor(ang, w.range);
  },

  resolveSlash(w: Weapon, ang: number, index: number, total: number, dmg: number) {
    const p = state.player;
    const swing = w.type === 'cutter' ? 0.42 : 0.34;
    const slashAng = ang + (index % 2 === 0 ? -1 : 1) * swing * (index === total - 1 ? 0.35 : 1);
    const hit = this.splitDamage(dmg, index, total);
    if (index === 0) this.lunge(ang, 10);
    this.poseSkill(w, slashAng, 0.16);
    EntitySystem.addFx('cleave', p.x, p.y, slashAng, w.color, w.range, 0.16, w.type);
    this.hitMeleeArc(slashAng, w.range, w.type === 'cutter' ? 0.7 : 0.82, hit, w.type === 'cutter' ? 90 : 70);
    if (index === 0) this.clangMeleeDoor(ang, w.range);
  },

  hitMeleeArc(ang: number, reach: number, halfArc: number, dmg: number, knock: number) {
    const p = state.player;
    for (const e of [...state.enemies]) {
      if (!this.inMeleeArc(p.x, p.y, ang, reach, halfArc, e.x, e.y, e.r)) continue;
      if (!Pathfinding.hasLineOfSight(p.x, p.y, e.x, e.y, 4)) continue;
      this.revealMimic(e);
      this.damageEnemy(e, dmg, Math.atan2(e.y - p.y, e.x - p.x), knock);
    }
    for (const prop of [...state.props]) {
      if (!this.inMeleeArc(p.x, p.y, ang, reach, halfArc, prop.x, prop.y, 12)) continue;
      if (!Pathfinding.hasLineOfSight(p.x, p.y, prop.x, prop.y, 4)) continue;
      this.damageProp(prop, dmg);
    }
  },

  inMeleeArc(px: number, py: number, ang: number, reach: number, halfArc: number, tx: number, ty: number, tr: number) {
    const d = dist(px, py, tx, ty);
    if (d > reach + tr) return false;
    if (d < 8) return true;
    let diff = Math.atan2(ty - py, tx - px) - ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= halfArc + Math.atan2(tr, d);
  },

  splitDamage(dmg: number, index: number, total: number) {
    const base = Math.floor(dmg / total);
    return index === total - 1 ? dmg - base * (total - 1) : base;
  },

  beginSmash(w: Weapon, ang: number, dmg: number) {
    const p = state.player;
    this.poseSkill(w, ang, 0.28);
    EntitySystem.addFx('sweep', p.x, p.y, ang - 1.1, w.color, w.range * 0.7, 0.12, w.type);
    state.burstQueue.push({ delay: 0.1, weapon: w, ang, smash: { dmg } });
  },

  resolveSmash(w: Weapon, ang: number, dmg: number) {
    const p = state.player;
    this.hitWeapon = w;
    this.lunge(ang, w.type === 'jack' ? 8 : 14);
    this.poseSkill(w, ang, 0.22);
    state.shake = Math.max(state.shake, w.type === 'jack' ? 10 : 8);
    const ix = p.x + Math.cos(ang) * w.range * 0.55;
    const iy = p.y + Math.sin(ang) * w.range * 0.55;
    EntitySystem.addFx('sweep', p.x, p.y, ang, w.color, w.range, 0.26, w.type);
    EntitySystem.addFx('ring', ix, iy, ang, w.color, w.type === 'jack' ? 30 : 22, 0.22);
    EntitySystem.addFx('ring', ix, iy, ang, '#fafafa', w.type === 'jack' ? 18 : 12, 0.14);
    this.hitMeleeArc(ang, w.range, w.type === 'jack' ? 1.2 : 1.45, dmg, w.type === 'jack' ? 300 : 260);
    if (w.type === 'jack') {
      for (const e of state.enemies) {
        if (dist(ix, iy, e.x, e.y) <= 34 + e.r) e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.2 : 0.4);
      }
    }
    this.clangMeleeDoor(ang, w.range);
    this.hitWeapon = null;
  },

  beginTicks(w: Weapon, ang: number, dmg: number, kind: 'drill' | 'chainsaw' | 'grinder', total: number, interval: number) {
    this.resolveTick(w, ang, kind, 0, total, dmg);
    for (let i = 1; i < total; i++) {
      state.burstQueue.push({ delay: i * interval, weapon: w, ang, tick: { kind, index: i, total, dmg } });
    }
  },

  resolveTick(w: Weapon, ang: number, kind: 'drill' | 'chainsaw' | 'grinder', index: number, total: number, dmg: number) {
    const p = state.player;
    const hit = this.splitDamage(dmg, index, total);
    if (kind === 'drill') {
      this.lunge(ang, 7);
      this.poseSkill(w, ang, 0.1);
      EntitySystem.addFx('thrust', p.x, p.y, ang, w.color, w.range, 0.12, w.type);
      this.hitMeleeArc(ang, w.range, 0.34, hit, 40);
    } else if (kind === 'chainsaw') {
      this.poseSkill(w, ang, 0.12);
      EntitySystem.addFx('grind', p.x, p.y, ang, w.color, w.range, 0.14, w.type);
      EntitySystem.spawnDebris(p.x + Math.cos(ang) * w.range * 0.6, p.y + Math.sin(ang) * w.range * 0.6, 3, [w.color, '#fafafa'], false);
      this.hitMeleeArc(ang, w.range, w.type === 'sander' ? 0.78 : 0.62, hit, 35);
    } else {
      this.poseSkill(w, ang + index * 0.8, 0.14);
      EntitySystem.addFx('spin', p.x, p.y, ang, w.color, w.range, 0.14, w.type);
      if (w.type === 'magnet' && index === 0) this.pullEnemies(w.range + 36, 180);
      if (w.type === 'magnet') EntitySystem.addFx('ring', p.x, p.y, ang, '#c7d2fe', w.range * 0.7, 0.12);
      this.hitMeleeCircle(w.range, hit, 50);
    }
    if (index === 0) this.clangMeleeDoor(ang, w.range);
  },

  resolveCone(w: Weapon, ang: number, dmg: number) {
    const p = state.player;
    this.poseSkill(w, ang, 0.22);
    EntitySystem.addFx('cone', p.x, p.y, ang, w.color, w.range, 0.24, w.type);
    EntitySystem.addFx('flash', p.x + Math.cos(ang) * 16, p.y + Math.sin(ang) * 16, ang, w.color, 10, 0.1);
    for (const e of [...state.enemies]) {
      if (!this.inMeleeArc(p.x, p.y, ang, w.range, 0.72, e.x, e.y, e.r)) continue;
      if (!Pathfinding.hasLineOfSight(p.x, p.y, e.x, e.y, 4)) continue;
      this.revealMimic(e);
      this.damageEnemy(e, dmg, Math.atan2(e.y - p.y, e.x - p.x), 40);
      if (e.hp > 0) {
        if (w.element === 'ice' || w.chill > 0) e.slowTimer = Math.max(e.slowTimer, e.isBoss ? 1.2 : 2.4);
        else e.stunTimer = Math.max(e.stunTimer || 0, e.isBoss ? 0.28 : 0.5);
      }
    }
    for (const prop of [...state.props]) {
      if (!this.inMeleeArc(p.x, p.y, ang, w.range, 0.72, prop.x, prop.y, 12)) continue;
      this.damageProp(prop, dmg);
    }
    this.clangMeleeDoor(ang, w.range);
  },

  hitMeleeCircle(reach: number, dmg: number, knock: number) {
    const p = state.player;
    for (const e of [...state.enemies]) {
      if (dist(p.x, p.y, e.x, e.y) > reach + e.r) continue;
      this.revealMimic(e);
      this.damageEnemy(e, dmg, Math.atan2(e.y - p.y, e.x - p.x), knock);
    }
    for (const prop of [...state.props]) {
      if (dist(p.x, p.y, prop.x, prop.y) > reach + 12) continue;
      this.damageProp(prop, dmg);
    }
  },

  clangMeleeDoor(ang: number, reach: number) {
    const p = state.player;
    const x = p.x + Math.cos(ang) * reach * 0.7;
    const y = p.y + Math.sin(ang) * reach * 0.7;
    if (!Pathfinding.getClosedDoorAtTile(Math.floor(x / TILE), Math.floor(y / TILE))) return;
    AudioSystem.doorClank();
    EntitySystem.spawnDebris(x, y, 4, ['#facc15', '#ffffff'], false);
  },

  throwItem(item: Item, targetX: number, targetY: number) {
    const p = state.player;
    const ang = Math.atan2(targetY - p.y, targetX - p.x);
    const d = clamp(dist(p.x, p.y, targetX, targetY), 55, 290);
    const speed = 460;
    const life = d / speed;
    const dmg = item.category === 'weapon'
      ? Math.round((item.atk * 0.55 + p.level) * this.getPlayerAtkMult())
      : 24 + state.floor * 5;

    AudioSystem.throwWhoosh();
    state.projectiles.push({
      from: 'player',
      kind: 'thrown',
      item,
      x: p.x + Math.cos(ang) * 14,
      y: p.y + Math.sin(ang) * 14,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      atk: dmg,
      color: '#facc15',
      r: 11,
      pierce: 0,
      life,
      maxLife: life,
      hitIds: new Set(),
      rot: 0,
    });
  },

  resolveThrownImpact(pr: Projectile, hitEnemy: Enemy | null = null) {
    const it = pr.item!;
    if (it.category === 'consumable' && it.type === 'energy') {
      this.shockBurst(pr.x, pr.y, 84, Math.round(pr.atk * 0.8));
      return;
    }
    if (it.category === 'consumable' && it.type === 'ramen') {
      this.explode(pr.x, pr.y, 92, pr.atk * 2 + 25, true);
      EntitySystem.addText(pr.x, pr.y - 24, 'HOT BOOM!!', '#fb923c', 15);
      return;
    }
    if (it.category === 'consumable' && it.type === 'freeze') {
      this.frostBurst(pr.x, pr.y, 80, Math.round(pr.atk * 0.7));
      return;
    }
    if (it.category === 'consumable' && it.type === 'rust') {
      this.poisonBurst(pr.x, pr.y, 78, Math.round(pr.atk * 0.65));
      return;
    }

    AudioSystem.throwClang();
    if (hitEnemy) {
      state.shake = Math.max(state.shake, 6);
      EntitySystem.addText(hitEnemy.x, hitEnemy.y - 26, 'SMASH!', '#f43f5e', 14);
      EntitySystem.spawnDebris(pr.x, pr.y, 10, ['#facc15', '#ffffff', '#f43f5e'], false);
      this.revealMimic(hitEnemy);
      this.damageEnemy(hitEnemy, pr.atk, Math.atan2(pr.vy, pr.vx), 190);
    }
    EntitySystem.spawnDrop(pr.x, pr.y, 'item', it);
  },

  pullEnemies(reach: number, force: number) {
    const p = state.player;
    for (const e of state.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > reach + e.r || d < 8) continue;
      const ang = Math.atan2(p.y - e.y, p.x - e.x);
      e.vx += Math.cos(ang) * force * (e.isBoss ? 0.25 : 1);
      e.vy += Math.sin(ang) * force * (e.isBoss ? 0.25 : 1);
    }
  },

  frostBurst(x: number, y: number, radius: number, dmg: number) {
    AudioSystem.shock();
    state.shockZones.push({ x, y, radius, life: 0.4, maxLife: 0.4 });
    EntitySystem.spawnDebris(x, y, 12, ['#7dd3fc', '#e0f2fe', '#ffffff'], false);
    EntitySystem.addText(x, y - 22, 'FREEZE!', '#7dd3fc', 14);
    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        e.slowTimer = Math.max(e.slowTimer, e.isBoss ? 1.6 : 3.2);
        this.revealMimic(e);
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 40);
      }
    }
  },

  poisonBurst(x: number, y: number, radius: number, dmg: number) {
    AudioSystem.explode();
    EntitySystem.spawnDebris(x, y, 12, ['#84cc16', '#365314', '#facc15'], true);
    EntitySystem.addText(x, y - 22, 'RUST GAS!', '#84cc16', 14);
    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        e.poisonTimer = Math.max(e.poisonTimer, 3.6);
        this.revealMimic(e);
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 30);
      }
    }
  },

  shockBurst(x: number, y: number, radius: number, dmg: number) {
    AudioSystem.shock();
    state.shake = Math.max(state.shake, 6);
    state.shockZones.push({ x, y, radius, life: 0.45, maxLife: 0.45 });
    EntitySystem.spawnDebris(x, y, 14, ['#38bdf8', '#fde047', '#ffffff'], false);
    EntitySystem.addText(x, y - 22, 'SHOCK STUN!', '#38bdf8', 14);

    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        e.stunTimer = Math.max(e.stunTimer || 0, e.isBoss ? 1.8 : 3.5);
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 60);
      }
    }
  },

  explode(x: number, y: number, radius: number, dmg: number, fromPlayer = true) {
    const prev = this.hitWeapon;
    this.hitWeapon = null;
    AudioSystem.explode();
    state.shake = Math.max(state.shake, 9);
    DecalLayer.stampScorch(x, y, radius * 0.55);
    EntitySystem.spawnDebris(x, y, 16, ['#fb923c', '#facc15', '#ef4444', '#27272a'], true);
    EntitySystem.addFx('flame', x, y, 0, '#fb923c', radius, 0.28);
    EntitySystem.addFx('ring', x, y, 0, '#fde047', radius * 0.7, 0.22);

    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 160);
      }
    }
    for (const pr of [...state.props]) {
      if (dist(x, y, pr.x, pr.y) <= radius + 12) {
        this.damageProp(pr, dmg);
      }
    }
    if (!fromPlayer && state.player && dist(x, y, state.player.x, state.player.y) <= radius) {
      this.damagePlayer(Math.round(dmg * 0.55));
    }
    this.hitWeapon = prev;
  },

  damageEnemy(e: Enemy, dmg: number, knockAng = 0, knockSpd = 90) {
    if (e.hp <= 0) return;
    this.revealMimic(e);
    const w = this.hitWeapon;
    let finalDmg = e.stunTimer > 0 ? Math.round(dmg * 1.3) : dmg;
    if (w && w.crit > 0 && Math.random() < w.crit) {
      finalDmg = Math.round(finalDmg * 1.8);
      EntitySystem.addText(e.x, e.y - 28, '会心', '#fde047', 11);
    }
    e.hp -= finalDmg;
    e.hitFlash = 0.12;
    const kbScale = (e.isBoss ? 0.25 : 1.0) * (w ? w.knock : 1);
    e.vx += Math.cos(knockAng) * knockSpd * kbScale;
    e.vy += Math.sin(knockAng) * knockSpd * kbScale;
    if (w) {
      if (w.stun > 0) e.stunTimer = Math.max(e.stunTimer, e.isBoss ? w.stun * 0.45 : w.stun);
      if (w.shock > 0 || w.element === 'shock') e.stunTimer = Math.max(e.stunTimer, e.isBoss ? 0.28 : 0.55 + w.shock);
      if (w.burn > 0 || w.element === 'fire') e.burnTimer = Math.max(e.burnTimer, w.burn || 2.2);
      if (w.chill > 0 || w.element === 'ice') e.slowTimer = Math.max(e.slowTimer, w.chill || 2.2);
      if (w.poison > 0 || w.element === 'poison') e.poisonTimer = Math.max(e.poisonTimer, w.poison || 3);
      if (w.leech > 0 && state.player) {
        const heal = Math.max(1, Math.round(finalDmg * w.leech));
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + heal);
      }
      if (w.blast > 0 && !this.aoeLock) {
        this.aoeLock = true;
        this.explode(e.x, e.y, 42, Math.round(finalDmg * 0.35), true);
        this.aoeLock = false;
      }
    }
    AudioSystem.hit();
    EntitySystem.addText(e.x, e.y - 14, `-${finalDmg}`, e.stunTimer > 0 ? '#38bdf8' : '#fef08a', e.isBoss ? 14 : 12);
    EntitySystem.spawnDebris(e.x, e.y, 4, [e.color, '#71717a', '#facc15'], true);

    if (e.hp <= 0) {
      if (e.kind === 'bomber') this.explode(e.x, e.y, 70, e.atk + 10, false);
      state.kills += 1;
      state.shake = Math.max(state.shake, e.isBoss ? 12 : 4);
      EntitySystem.spawnDebris(e.x, e.y, e.isBoss ? 28 : 14, [e.color, '#991b1b', '#52525b', '#facc15'], true);
      EntitySystem.grantExp(e.exp);

      if (state.floor !== FLOOR_TEST && Math.random() < 1 / 3) {
        const coinCount = e.isBoss ? 10 : randInt(2, 4);
        for (let i = 0; i < coinCount; i++) {
          EntitySystem.spawnDrop(e.x, e.y, 'coin', { value: Math.max(2, Math.round(e.gold / coinCount)) });
        }
      }

      if (e.isBoss) {
        state.chests.push({
          x: e.x,
          y: e.y,
          floor: state.floor,
          isMajor: e.isMajor,
          opened: false,
        });
        AudioSystem.uniqueDrop();
        UISystem.toast(`🏆 ${e.bossTitle}を撃破。チェストが出現`, 'text-yellow-300 font-bold');
      } else if (state.floor !== FLOOR_TEST) {
        const r = Math.random();
        const weaponDrop = 0.34 / 3;
        const foodDrop = 0.2 / 3;
        if (r < weaponDrop) {
          const w = ItemFactory.createWeapon(Math.max(1, state.floor));
          EntitySystem.spawnDrop(e.x, e.y, 'item', w);
          if (w.rarity === 'legend') {
            AudioSystem.legendDrop();
            UISystem.toast(`👑 固有ユニーク工具ドロップ: ${w.name}`, 'text-yellow-300 font-bold');
          } else if (w.rarity === 'unique') {
            AudioSystem.uniqueDrop();
            UISystem.toast(`★ユニーク工具ドロップ: ${w.name}`, 'text-rose-400 font-bold');
          }
        } else if (r < weaponDrop + foodDrop) {
          EntitySystem.spawnDrop(e.x, e.y, 'item', ItemFactory.createFood(Math.max(1, state.floor)));
        }
      }

      this.dropHealOrb(e.x, e.y);
      if (e.isBoss) this.dropHealOrb(e.x + 10, e.y - 8);
      noteEnemy(e.kind);
      const idx = state.enemies.indexOf(e);
      if (idx >= 0) state.enemies.splice(idx, 1);
    }
  },

  damageProp(pr: Prop, dmg: number) {
    if (pr.hp <= 0) return;
    pr.hp -= dmg;
    AudioSystem.potBreak();
    EntitySystem.spawnDebris(pr.x, pr.y, 5, pr.type === 'barrel' ? ['#dc2626', '#fbbf24'] : ['#b45309', '#78350f'], true);

    if (pr.hp <= 0) {
      const idx = state.props.indexOf(pr);
      if (idx >= 0) state.props.splice(idx, 1);

      if (state.player) state.player.mp = Math.min(state.player.maxMp, state.player.mp + 5);
      if (pr.type === 'barrel') {
        this.explode(pr.x, pr.y, 74, 34 + state.floor * 10, true);
      } else {
        EntitySystem.spawnDebris(pr.x, pr.y, 10, ['#b45309', '#92400e', '#52525b'], true);
        if (state.floor !== FLOOR_TEST && Math.random() < 0.55 / 3) EntitySystem.spawnDrop(pr.x, pr.y, 'coin', { value: randInt(4, 10) });
        if (state.floor !== FLOOR_TEST && Math.random() < 0.28 / 3) EntitySystem.spawnDrop(pr.x, pr.y, 'item', ItemFactory.createFood(Math.max(1, state.floor)));
        if (state.floor !== FLOOR_TEST && Math.random() < 0.12) {
          EntitySystem.spawnEnemy(pr.x, pr.y, Math.max(1, state.floor), Math.random() < 0.45 ? 'mimic' : undefined);
          UISystem.toast('木箱から何かが出てきた', 'text-amber-300');
        }
      }
      this.dropHealOrb(pr.x, pr.y);
    }
  },

  triggerTrap(tr: Trap) {
    if (!tr.armed || tr.cd > 0) return;
    const p = state.player;
    if (tr.type === 'spike') {
      tr.cd = 1.1;
      this.damagePlayer(8 + Math.max(1, state.floor) * 2);
      EntitySystem.addText(tr.x, tr.y - 16, 'トゲ!', '#f43f5e', 12);
    } else if (tr.type === 'oil') {
      tr.cd = 0.4;
      p.slowTimer = Math.max(p.slowTimer, 1.6);
    } else if (tr.type === 'shock') {
      tr.cd = 1.6;
      p.stunTimer = Math.max(p.stunTimer, 0.55);
      this.damagePlayer(6 + Math.max(1, state.floor));
      EntitySystem.addText(tr.x, tr.y - 16, '漏電!', '#fde047', 12);
    }
  },

  dropHealOrb(x: number, y: number) {
    if (state.floor === FLOOR_TEST) return;
    const heal = 5 + Math.floor(Math.max(1, state.floor) / 5);
    EntitySystem.spawnDrop(x, y, 'orb', { heal });
  },

  smashDoor(dr: Door) {
    if (dr.open) return;
    dr.open = true;
    state.exploredZones.add(dr.zoneA);
    state.exploredZones.add(dr.zoneB);
    state.shake = Math.max(state.shake, 5);
    AudioSystem.doorOpen();
    for (const t of dr.tiles) {
      const tx = t.tx * TILE + TILE / 2;
      const ty = t.ty * TILE + TILE / 2;
      EntitySystem.spawnDebris(tx, ty, 10, ['#eab308', '#52525b', '#71717a', '#27272a', '#facc15'], true);
    }
    EntitySystem.addText(dr.x, dr.y - 10, 'CRASH!', '#facc15', 11);
  },

  damagePlayer(dmg: number) {
    const p = state.player;
    if (!p || p.invuln > 0 || state.mode !== 'play') return;
    let taken = dmg;
    if (p.resistTimer > 0) taken = Math.max(1, Math.round(taken * 0.7));
    p.hp = Math.max(0, p.hp - taken);
    p.invuln = 0.55;
    state.hurtFlash = 0.38;
    state.shake = Math.max(state.shake, 7);
    AudioSystem.hurt();
    EntitySystem.addText(p.x, p.y - 18, `-${taken}`, '#f43f5e', 14);
    EntitySystem.spawnDebris(p.x, p.y, 6, ['#f43f5e', '#facc15'], true);

    if (p.hp <= 0) {
      InventoryDnD.cancel();
      UISystem.gameOver();
    }
  },
};
