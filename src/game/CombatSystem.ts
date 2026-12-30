import { BONUS_UNIQUE_RATE, DROPS, DROP_RATES } from '../data/drops.ts';
import type { BossKind, Door, Enemy, Item, Projectile, Prop, Trap, Weapon } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { noteEnemy } from './Codex.ts';
import { FLOOR_TEST, ORB_DROP_CRATE, ORB_DROP_ENEMY, TILE, clamp, dist, randInt } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { blocksHit } from './EnemyMoves.ts';
import { EntitySystem } from './EntitySystem.ts';
import { PLANTER_R, activePlanter, hitPlanter, seesPlanter } from './HubSecret.ts';
import { InventoryDnD } from './InventoryDnD.ts';
import { ItemFactory } from './ItemFactory.ts';
import { mitigate, retaliate } from './ModSystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { burstGap, fireSkill } from './SkillSystem.ts';
import { dragState, mouse, state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** 木箱破壊用の接触攻撃・工具スキル・投擲・感電・爆発 */
export const CombatSystem = {
  getPlayerAtkMult() {
    return state.player && state.player.atkBuff > 0 ? 1.35 : 1.0;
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

  /** 視界内で最も近い敵の方向。いなければ今の向き */
  autoAim() {
    const p = state.player;
    let ang = p.facing;
    let best = 420;
    const planter = activePlanter();
    if (planter && dist(p.x, p.y, planter.x, planter.y) < 130 && seesPlanter(p)) {
      best = dist(p.x, p.y, planter.x, planter.y);
      ang = Math.atan2(planter.y - p.y, planter.x - p.x);
    }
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
      if (!isHold) {
        AudioSystem.play('uiError');
        UISystem.toast('工具がセットされていません', 'text-amber-300');
      }
      return;
    }
    if (w.cdLeft > 0) return;
    if (p.mp < w.mpCost) {
      if (!isHold) {
        AudioSystem.play('uiError');
        UISystem.toast('STが足りません', 'text-cyan-300');
      }
      return;
    }

    p.mp -= w.mpCost;
    w.cdLeft = w.cd;
    const ang = aimAng ?? Math.atan2(mouse.worldY - p.y, mouse.worldX - p.x);
    p.facing = ang;
    const aim = aimAng === undefined ? dist(p.x, p.y, mouse.worldX, mouse.worldY) : undefined;
    const shots = w.burst || 1;
    const gap = burstGap(w);
    const swing = { hit: false };
    for (let b = 0; b < shots; b++) {
      state.burstQueue.push({ delay: b * gap, run: () => this.fireWeaponVolley(w, ang, aim, swing) });
    }
  },

  fireWeaponVolley(w: Weapon, baseAng: number, aim?: number, swing?: { hit: boolean }) {
    fireSkill(w, baseAng, aim, false, swing);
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

    AudioSystem.play('throw');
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
    const planter = activePlanter();
    if (planter) {
      const blast = it.category === 'consumable' && ['energy', 'ramen', 'freeze', 'rust'].includes(it.type);
      if (dist(pr.x, pr.y, planter.x, planter.y) <= PLANTER_R + (blast ? 80 : pr.r + 16)) hitPlanter();
    }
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

    AudioSystem.play('clang');
    if (hitEnemy) {
      state.shake = Math.max(state.shake, 6);
      EntitySystem.addText(hitEnemy.x, hitEnemy.y - 26, 'SMASH!', '#f43f5e', 14);
      EntitySystem.spawnDebris(pr.x, pr.y, 10, ['#facc15', '#ffffff', '#f43f5e'], false);
      this.damageEnemy(hitEnemy, pr.atk, Math.atan2(pr.vy, pr.vx), 190);
    }
    EntitySystem.spawnDrop(pr.x, pr.y, 'item', it);
  },

  frostBurst(x: number, y: number, radius: number, dmg: number) {
    AudioSystem.play('freeze');
    state.shockZones.push({ x, y, radius, life: 0.4, maxLife: 0.4 });
    EntitySystem.spawnDebris(x, y, 12, ['#7dd3fc', '#e0f2fe', '#ffffff'], false);
    EntitySystem.addText(x, y - 22, 'FREEZE!', '#7dd3fc', 14);
    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        e.slowTimer = Math.max(e.slowTimer, e.isBoss ? 1.6 : 3.2);
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 40);
      }
    }
  },

  poisonBurst(x: number, y: number, radius: number, dmg: number) {
    AudioSystem.play('gas');
    EntitySystem.spawnDebris(x, y, 12, ['#84cc16', '#365314', '#facc15'], true);
    EntitySystem.addText(x, y - 22, 'RUST GAS!', '#84cc16', 14);
    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        e.poisonTimer = Math.max(e.poisonTimer, 3.6);
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 30);
      }
    }
  },

  shockBurst(x: number, y: number, radius: number, dmg: number) {
    AudioSystem.play('shock');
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

  explode(x: number, y: number, radius: number, dmg: number, fromPlayer = true, src?: Enemy, scale = 1) {
    AudioSystem.play('explode');
    if (scale === 1) state.shake = Math.max(state.shake, 9);
    DecalLayer.stampScorch(x, y, radius * 0.55);
    EntitySystem.spawnDebris(x, y, 16, ['#fb923c', '#facc15', '#ef4444', '#27272a'], true);
    EntitySystem.addFx('flame', x, y, 0, '#fb923c', radius, 0.28);
    EntitySystem.addFx('ring', x, y, 0, '#fde047', radius * 0.7, 0.22);

    for (const e of [...state.enemies]) {
      if (dist(x, y, e.x, e.y) <= radius + e.r) {
        this.damageEnemy(e, dmg, Math.atan2(e.y - y, e.x - x), 160, scale);
      }
    }
    for (const pr of scale === 1 ? [...state.props] : []) {
      if (dist(x, y, pr.x, pr.y) <= radius + 12) {
        this.damageProp(pr, dmg);
      }
    }
    if (!fromPlayer && state.player && dist(x, y, state.player.x, state.player.y) <= radius) {
      this.damagePlayer(Math.round(dmg * 0.55), src);
    }
  },

  /** scale はすべての補正のあとに掛ける（ペットの攻撃など）。dot は継続ダメージ */
  damageEnemy(e: Enemy, dmg: number, knockAng = 0, knockSpd = 90, scale = 1, dot = false) {
    if (e.hp <= 0) return;
    let finalDmg = e.stunTimer > 0 ? Math.round(dmg * 1.3) : dmg;
    if (e.sunderTimer && e.sunder) finalDmg = Math.round(finalDmg * (1 + e.sunder));
    const blocked = blocksHit(e);
    if (blocked) {
      finalDmg = Math.max(1, Math.round(finalDmg * 0.4));
      knockSpd *= 0.3;
      AudioSystem.play('clank');
    }
    if (scale !== 1) {
      // 端数は次の一撃へ持ち越し、多段ヒットでも合計を保つ
      const raw = finalDmg * scale + (e.dmgCarry ?? 0);
      finalDmg = Math.max(1, Math.floor(raw + 1e-9));
      e.dmgCarry = raw - finalDmg;
    }
    e.hp -= finalDmg;
    e.hitFlash = 0.12;
    const kbScale = e.isBoss ? 0 : 1.0;
    e.vx += Math.cos(knockAng) * knockSpd * kbScale;
    e.vy += Math.sin(knockAng) * knockSpd * kbScale;
    if (!blocked) AudioSystem.play('hit', dot ? { vol: 0.35 } : undefined);
    EntitySystem.addText(e.x, e.y - 14, `-${finalDmg}`, blocked ? '#94a3b8' : e.stunTimer > 0 ? '#38bdf8' : '#fef08a', e.isBoss ? 14 : 12);
    EntitySystem.spawnDebris(e.x, e.y, 4, [e.color, '#71717a', '#facc15'], true);

    if (e.hp <= 0) {
      if (e.kind === 'bomber') this.explode(e.x, e.y, 70, e.atk + 10, false);
      else if (!e.isBoss) AudioSystem.play('kill');
      state.kills += 1;
      state.shake = Math.max(state.shake, e.isBoss ? 12 : 4);
      EntitySystem.spawnDebris(e.x, e.y, e.isBoss ? 28 : 14, [e.color, '#991b1b', '#52525b', '#facc15'], true);
      EntitySystem.grantExp(e.exp);

      const mimic = e.kind === 'lockerMimic';
      if (state.floor !== FLOOR_TEST && (mimic || Math.random() < 1 / 3)) {
        const coinCount = e.isBoss ? 10 : mimic ? 6 : randInt(2, 4);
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
          boss: e.kind as BossKind,
          opened: false,
        });
        AudioSystem.play('bossDown');
        UISystem.toast(`🏆 ${e.bossTitle}を撃破。チェストが出現`, 'text-yellow-300 font-bold');
        if (state.floor > 0 && state.floor % 10 === 0 && state.floor > state.clearedBoss) {
          state.clearedBoss = state.floor;
          UISystem.renderInventory();
          UISystem.toast(`拠点のリフトから${state.floor + 1}Fへ行けるようになった`, 'text-cyan-300 font-bold');
        }
      } else if (state.floor !== FLOOR_TEST) {
        const r = Math.random();
        // ミミックは必ずレア以上の工具を落とす
        const weaponDrop = mimic ? 1 : DROP_RATES.enemy.weapon;
        const foodDrop = DROP_RATES.enemy.can;
        if (r < weaponDrop) {
          const w = ItemFactory.createWeapon(Math.max(1, state.floor), null, mimic ? (Math.random() < BONUS_UNIQUE_RATE ? 'unique' : 'rare') : null, DROPS[e.kind]);
          EntitySystem.spawnDrop(e.x, e.y, 'item', w);
          if (w.rarity === 'legend') {
            AudioSystem.play('legendDrop');
            UISystem.toast(`👑 固有ユニーク工具ドロップ: ${w.name}`, 'text-yellow-300 font-bold');
          } else if (w.rarity === 'unique') {
            AudioSystem.play('uniqueDrop');
            UISystem.toast(`★ユニーク工具ドロップ: ${w.name}`, 'text-rose-400 font-bold');
          }
        } else if (r < weaponDrop + foodDrop) {
          EntitySystem.spawnDrop(e.x, e.y, 'item', ItemFactory.createFood(Math.max(1, state.floor)));
        }
      }

      if (mimic || Math.random() < ORB_DROP_ENEMY) {
        this.dropHealOrb(e.x, e.y);
        if (e.isBoss) this.dropHealOrb(e.x + 10, e.y - 8);
      }
      noteEnemy(e.kind);
      const idx = state.enemies.indexOf(e);
      if (idx >= 0) state.enemies.splice(idx, 1);
    }
  },

  damageProp(pr: Prop, dmg: number) {
    if (pr.hp <= 0) return;
    pr.hp -= dmg;
    if (pr.hp > 0) AudioSystem.play('crateHit', pr.type === 'barrel' ? { rate: 0.8 } : undefined);
    EntitySystem.spawnDebris(pr.x, pr.y, 5, pr.type === 'barrel' ? ['#dc2626', '#fbbf24'] : ['#b45309', '#78350f'], true);

    if (pr.hp <= 0) {
      const idx = state.props.indexOf(pr);
      if (idx >= 0) state.props.splice(idx, 1);

      if (state.player) state.player.mp = Math.min(state.player.maxMp, state.player.mp + 5);
      if (pr.type === 'barrel') {
        this.explode(pr.x, pr.y, 74, 34 + state.floor * 10, true);
      } else {
        AudioSystem.play('crateBreak');
        EntitySystem.spawnDebris(pr.x, pr.y, 10, ['#b45309', '#92400e', '#52525b'], true);
        if (state.floor !== FLOOR_TEST && Math.random() < 0.55 / 3) EntitySystem.spawnDrop(pr.x, pr.y, 'coin', { value: randInt(4, 10) });
        if (state.floor !== FLOOR_TEST && Math.random() < DROP_RATES.crate.can) EntitySystem.spawnDrop(pr.x, pr.y, 'item', ItemFactory.createFood(Math.max(1, state.floor)));
        if (state.floor !== FLOOR_TEST && Math.random() < 0.066) {
          EntitySystem.spawnEnemy(pr.x, pr.y, Math.max(1, state.floor));
          UISystem.toast('木箱から何かが出てきた', 'text-amber-300');
        }
      }
      if (pr.type !== 'crate' || Math.random() < ORB_DROP_CRATE) this.dropHealOrb(pr.x, pr.y);
    }
  },

  triggerTrap(tr: Trap) {
    if (!tr.armed || tr.cd > 0) return;
    const p = state.player;
    if (tr.type === 'spike') {
      tr.cd = 1.1;
      AudioSystem.play('trap');
      this.damagePlayer(8 + Math.max(1, state.floor) * 2);
      EntitySystem.addText(tr.x, tr.y - 16, 'トゲ!', '#f43f5e', 12);
    } else if (tr.type === 'oil') {
      tr.cd = 0.4;
      p.slowTimer = Math.max(p.slowTimer, 1.6);
    } else if (tr.type === 'shock') {
      tr.cd = 1.6;
      AudioSystem.play('shock');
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
    AudioSystem.play('door');
    for (const t of dr.tiles) {
      const tx = t.tx * TILE + TILE / 2;
      const ty = t.ty * TILE + TILE / 2;
      EntitySystem.spawnDebris(tx, ty, 10, ['#eab308', '#52525b', '#71717a', '#27272a', '#facc15'], true);
    }
    EntitySystem.addText(dr.x, dr.y - 10, 'CRASH!', '#facc15', 11);
  },

  /** src を渡すと、反射などの反撃がその相手に返る */
  damagePlayer(dmg: number, src?: Enemy, dot = false) {
    const p = state.player;
    if (!p || p.invuln > 0 || state.mode !== 'play') return;
    let taken = dot ? dmg : mitigate(dmg);
    if (taken <= 0) {
      p.invuln = 0.3;
      return;
    }
    if (p.resistTimer > 0) taken = Math.max(1, Math.round(taken * 0.7));
    p.hp = Math.max(0, p.hp - taken);
    p.invuln = 0.55;
    state.hurtFlash = 0.38;
    state.shake = Math.max(state.shake, 7);
    AudioSystem.play('hurt', dot ? { vol: 0.5 } : undefined);
    EntitySystem.addText(p.x, p.y - 18, `-${taken}`, '#f43f5e', 14);
    EntitySystem.spawnDebris(p.x, p.y, 6, ['#f43f5e', '#facc15'], true);
    if (!dot && p.hp > 0) retaliate(taken, src);

    if (p.hp <= 0) {
      InventoryDnD.cancel();
      AudioSystem.playBgm(null);
      AudioSystem.play('gameOver');
      UISystem.gameOver();
    }
  },
};
