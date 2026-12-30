import type { Door, Enemy, Item, Projectile, Prop, Weapon } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { TILE, clamp, dist, randInt } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EntitySystem } from './EntitySystem.ts';
import { InventoryDnD } from './InventoryDnD.ts';
import { ItemFactory } from './ItemFactory.ts';
import { Pathfinding } from './Pathfinding.ts';
import { dragState, mouse, state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** 接触オート殴打・工具スキル・投擲・感電・爆発 */
export const CombatSystem = {
  getPlayerAtkMult() {
    return state.player && state.player.atkBuff > 0 ? 1.35 : 1.0;
  },

  tryAutoAttack() {
    const p = state.player;
    if (!p || p.autoAtkCd > 0) return;

    const activeW = state.hotbar[state.activeSlot];
    const baseAtk = activeW && activeW.category === 'weapon' ? Math.round(activeW.atk * 0.72) : 10;
    const reach = 46;

    let enemy: Enemy | null = null;
    let prop: Prop | null = null;
    let bestDist = reach;

    for (const e of state.enemies) {
      const d = dist(p.x, p.y, e.x, e.y) - e.r;
      if (d < bestDist) {
        bestDist = d;
        enemy = e;
      }
    }
    if (!enemy) {
      for (const pr of state.props) {
        const d = dist(p.x, p.y, pr.x, pr.y) - 12;
        if (d < bestDist) {
          bestDist = d;
          prop = pr;
        }
      }
    }
    const target = enemy ?? prop;
    if (!target) return;

    p.autoAtkCd = 0.26;
    const ang = Math.atan2(target.y - p.y, target.x - p.x);
    p.facing = ang;
    AudioSystem.autoSlash();

    state.slashes.push({
      x: p.x + Math.cos(ang) * 16,
      y: p.y + Math.sin(ang) * 16,
      ang,
      color: activeW && activeW.category === 'weapon' ? activeW.color : '#facc15',
      life: 0.14,
      maxLife: 0.14,
    });

    const finalDmg = Math.round((baseAtk + p.level * 2) * this.getPlayerAtkMult());
    if (enemy) {
      this.damageEnemy(enemy, finalDmg, ang, 110);
    } else if (prop) {
      this.damageProp(prop, finalDmg + 6);
    }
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

    const shots = w.burst || 1;
    for (let b = 0; b < shots; b++) {
      state.burstQueue.push({ delay: b * 0.085, weapon: w, ang });
    }
  },

  fireWeaponVolley(w: Weapon, baseAng: number) {
    const p = state.player;
    AudioSystem.skillCast();
    const count = w.count || 1;
    const spread = count > 1 ? 0.16 : 0;
    const dmg = Math.round((w.atk + p.level * 2) * this.getPlayerAtkMult());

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
        life,
        maxLife: life,
        hitIds: new Set(),
        rot: 0,
      });
    }
  },

  throwItem(item: Item, targetX: number, targetY: number) {
    const p = state.player;
    const ang = Math.atan2(targetY - p.y, targetX - p.x);
    const d = clamp(dist(p.x, p.y, targetX, targetY), 55, 290);
    const speed = 460;
    const life = d / speed;
    const dmg = item.category === 'weapon'
      ? Math.round((item.atk * 2.1 + p.level * 3) * this.getPlayerAtkMult())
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

    AudioSystem.throwClang();
    if (hitEnemy) {
      state.shake = Math.max(state.shake, 6);
      EntitySystem.addText(hitEnemy.x, hitEnemy.y - 26, 'SMASH!', '#f43f5e', 14);
      EntitySystem.spawnDebris(pr.x, pr.y, 10, ['#facc15', '#ffffff', '#f43f5e'], false);
      this.damageEnemy(hitEnemy, pr.atk, Math.atan2(pr.vy, pr.vx), 190);
    }
    EntitySystem.spawnDrop(pr.x, pr.y, 'item', it);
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
    AudioSystem.explode();
    state.shake = Math.max(state.shake, 9);
    DecalLayer.stampScorch(x, y, radius * 0.55);
    EntitySystem.spawnDebris(x, y, 16, ['#fb923c', '#facc15', '#ef4444', '#27272a'], true);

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
  },

  damageEnemy(e: Enemy, dmg: number, knockAng = 0, knockSpd = 90) {
    if (e.hp <= 0) return;
    const finalDmg = e.stunTimer > 0 ? Math.round(dmg * 1.3) : dmg;
    e.hp -= finalDmg;
    e.hitFlash = 0.12;
    const kbScale = e.isBoss ? 0.25 : 1.0;
    e.vx += Math.cos(knockAng) * knockSpd * kbScale;
    e.vy += Math.sin(knockAng) * knockSpd * kbScale;
    AudioSystem.hit();
    EntitySystem.addText(e.x, e.y - 14, `-${finalDmg}`, e.stunTimer > 0 ? '#38bdf8' : '#fef08a', e.isBoss ? 14 : 12);
    EntitySystem.spawnDebris(e.x, e.y, 4, [e.color, '#71717a', '#facc15'], true);

    if (e.hp <= 0) {
      state.kills += 1;
      state.shake = Math.max(state.shake, e.isBoss ? 12 : 4);
      EntitySystem.spawnDebris(e.x, e.y, e.isBoss ? 28 : 14, [e.color, '#991b1b', '#52525b', '#facc15'], true);
      EntitySystem.grantExp(e.exp);

      const coinCount = e.isBoss ? 10 : randInt(2, 4);
      for (let i = 0; i < coinCount; i++) {
        EntitySystem.spawnDrop(e.x, e.y, 'coin', { value: Math.max(2, Math.round(e.gold / coinCount)) });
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
      } else {
        const r = Math.random();
        if (r < 0.34) {
          const w = ItemFactory.createWeapon(Math.max(1, state.floor));
          EntitySystem.spawnDrop(e.x, e.y, 'item', w);
          if (w.rarity === 'legend') {
            AudioSystem.legendDrop();
            UISystem.toast(`👑 固有ユニーク工具ドロップ: ${w.name}`, 'text-yellow-300 font-bold');
          } else if (w.rarity === 'unique') {
            AudioSystem.uniqueDrop();
            UISystem.toast(`★ユニーク工具ドロップ: ${w.name}`, 'text-rose-400 font-bold');
          }
        } else if (r < 0.54) {
          EntitySystem.spawnDrop(e.x, e.y, 'item', ItemFactory.createFood(Math.max(1, state.floor)));
        }
      }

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

      if (pr.type === 'barrel') {
        this.explode(pr.x, pr.y, 74, 34 + state.floor * 10, true);
      } else {
        EntitySystem.spawnDebris(pr.x, pr.y, 10, ['#b45309', '#92400e', '#52525b'], true);
        if (Math.random() < 0.55) EntitySystem.spawnDrop(pr.x, pr.y, 'coin', { value: randInt(4, 10) });
        if (Math.random() < 0.28) EntitySystem.spawnDrop(pr.x, pr.y, 'item', ItemFactory.createFood(Math.max(1, state.floor)));
      }
    }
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
    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = 0.55;
    state.shake = Math.max(state.shake, 7);
    AudioSystem.hurt();
    EntitySystem.addText(p.x, p.y - 18, `-${dmg}`, '#f43f5e', 14);
    EntitySystem.spawnDebris(p.x, p.y, 6, ['#f43f5e', '#facc15'], true);

    if (p.hp <= 0) {
      InventoryDnD.cancel();
      UISystem.gameOver();
    }
  },
};
