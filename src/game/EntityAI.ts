import { bossHpScale } from '../data/bosses.ts';
import { ENEMY_HP_SCALE } from '../data/enemies.ts';
import { PET_COOLDOWN, PET_SPEED } from '../data/pets.ts';
import type { Enemy, EnemyKind, EnemyShot, Pet, Weapon } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { bossStunned, updateBoss } from './BossSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { FLOOR_TEST, dist, rand } from './constants.ts';
import { cancelMove, onTouch, updateMove } from './EnemyMoves.ts';
import { EntitySystem } from './EntitySystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { firePetSkill } from './SkillSystem.ts';
import { state } from './state.ts';

/** ペットが相手にする敵の、プレイヤーからの距離 */
const PET_LEASH = 260;

/** プレイヤーの近くで、壁に埋まらない位置 */
function besidePlayer() {
  const p = state.player;
  const x = p.x + rand(-18, 18);
  const y = p.y + rand(-18, 18);
  const free = [[-9, -9], [9, -9], [-9, 9], [9, 9]].every(([dx, dy]) => !Pathfinding.isSolid(x + dx, y + dy));
  return free && Pathfinding.hasLineOfSight(p.x, p.y, x, y, 2) ? { x, y } : { x: p.x, y: p.y };
}

function pickTarget(pet: Pet, w: Weapon) {
  const p = state.player;
  const leash = Math.max(PET_LEASH, Math.min(320, w.range));
  let best: Enemy | null = null;
  let score = Infinity;
  for (const e of state.enemies) {
    if (e.hp <= 0 || !Pathfinding.isTileExplored(e.x, e.y)) continue;
    if (dist(p.x, p.y, e.x, e.y) - e.r > leash) continue;
    const sees = Pathfinding.hasLineOfSight(pet.x, pet.y, e.x, e.y, 3);
    // 壁越しの敵は後回しにする
    const s = dist(pet.x, pet.y, e.x, e.y) - e.r + (sees ? 0 : 200);
    if (s < score) { score = s; best = e; }
  }
  return best;
}

export function updatePet(dt: number) {
  const p = state.player;
  const pet = state.pet;
  if (!pet) return;
  pet.atkCd = Math.max(0, pet.atkCd - dt);
  if (pet.motion) {
    pet.motion.life -= dt;
    if (pet.motion.life <= 0) pet.motion = null;
  }

  if (dist(p.x, p.y, pet.x, pet.y) > 420 || Pathfinding.isSolid(pet.x, pet.y)) {
    Object.assign(pet, besidePlayer(), { path: [], pathCd: 0 });
    EntitySystem.spawnDebris(pet.x, pet.y, 5, ['#38bdf8', '#facc15'], false);
  }

  const ox = pet.x;
  const oy = pet.y;
  const held = state.petSlot[0];
  const w = held?.category === 'weapon' ? held : null;
  const target = w ? pickTarget(pet, w) : null;

  if (w && target) {
    const d = dist(pet.x, pet.y, target.x, target.y);
    const ang = Math.atan2(target.y - pet.y, target.x - pet.x);
    const sees = Pathfinding.hasLineOfSight(pet.x, pet.y, target.x, target.y, 3);
    const far = w.range >= 160;
    // 散弾や扇は近めから撃つ
    const spread = (w.count || 1) > 1 && w.style === 'shot';
    const keep = far ? Math.min(w.range * (spread ? 0.5 : 0.7), 190) + target.r : w.range * 0.55 + target.r * 0.5;
    const reach = w.range * 0.9 + target.r;
    pet.facing = ang;
    if (!sees || d > keep) Pathfinding.moveSmart(pet, target.x, target.y, PET_SPEED * (pet.motion ? 0.5 : 1), dt);

    if (pet.atkCd <= 0 && sees && d <= reach) {
      // 砲台が働いている間は置き直さない
      const busy = w.type === 'turret' && state.fields.some(f => f.kind === 'turret' && f.cast.pet && f.dur - f.t > 0.5 && dist(f.x, f.y, target.x, target.y) < f.r);
      if (!busy) {
        pet.atkCd = PET_COOLDOWN;
        firePetSkill(w, ang, d);
      }
    }
  } else {
    const dp = dist(pet.x, pet.y, p.x, p.y);
    if (dp > 40) {
      Pathfinding.moveSmart(pet, p.x, p.y, PET_SPEED * (dp > 120 ? 1.4 : 1), dt);
      if (Math.hypot(pet.x - ox, pet.y - oy) > 0.1) pet.facing = Math.atan2(pet.y - oy, pet.x - ox);
    }
  }
  pet.moving = Math.hypot(pet.x - ox, pet.y - oy) > 0.1;
}

const SHOT_LOOK: Partial<Record<EnemyKind, EnemyShot['look']>> = { sniper: 'ray', golem: 'spine', freezer: 'ink', walker: 'confetti' };

function enemyShot(e: Enemy, ang: number, speed: number, color: string, life: number, poison = false) {
  if (dist(e.x, e.y, state.player.x, state.player.y) < 420) AudioSystem.play('enemyShot');
  state.projectiles.push({
    from: 'enemy',
    owner: e,
    chill: e.kind === 'freezer',
    kind: 'enemyShot',
    foe: SHOT_LOOK[e.kind as EnemyKind] ? { look: SHOT_LOOK[e.kind as EnemyKind]! } : undefined,
    x: e.x,
    y: e.y,
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    atk: e.atk,
    color,
    r: poison ? 6 : 5,
    pierce: 0,
    poison,
    life,
    maxLife: life,
    hitIds: new Set(),
    rot: 0,
  });
}

/** 混乱中は近くの仲間を襲う。いなければうろつく */
function updateConfused(e: Enemy, spd: number, dt: number, planted: boolean) {
  e.dashCd -= dt;
  let target: Enemy | null = null;
  let best = 220;
  for (const o of state.enemies) {
    if (o === e || o.hp <= 0) continue;
    const d = dist(o.x, o.y, e.x, e.y);
    if (d < best) { best = d; target = o; }
  }
  if (!target) {
    const a = state.time * 1.5 + e.id;
    chase(e, e.x + Math.cos(a) * 40, e.y + Math.sin(a) * 40, spd * 0.6, dt, planted);
    return;
  }
  if (best > e.r + target.r + 6) chase(e, target.x, target.y, spd * 1.2, dt, planted);
  else if (e.dashCd <= 0) {
    e.dashCd = 0.7;
    CombatSystem.damageEnemy(target, Math.round(e.atk * 1.5), Math.atan2(target.y - e.y, target.x - e.x), 100);
  }
}

function chase(e: Enemy, tx: number, ty: number, speed: number, dt: number, planted: boolean) {
  if (planted) return;
  Pathfinding.moveSmart(e, tx, ty, speed, dt);
}

export function updateEnemies(dt: number) {
  const p = state.player;
  for (const e of state.enemies) {
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.stunTimer = Math.max(0, e.stunTimer - dt);
    e.slowTimer = Math.max(0, e.slowTimer - dt);
    e.burnTimer = Math.max(0, e.burnTimer - dt);
    e.poisonTimer = Math.max(0, e.poisonTimer - dt);
    e.statusCd = Math.max(0, e.statusCd - dt);
    if (e.confuseTimer) e.confuseTimer = Math.max(0, e.confuseTimer - dt);
    if (e.sunderTimer) e.sunderTimer = Math.max(0, e.sunderTimer - dt);
    if (e.dotPower && e.burnTimer <= 0 && e.poisonTimer <= 0) e.dotPower = 1;
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);
    const planted = state.floor === FLOOR_TEST;
    if (planted) {
      e.vx = 0;
      e.vy = 0;
    } else if (Math.hypot(e.vx, e.vy) > 4) Pathfinding.moveWithCollision(e, e.vx * dt, e.vy * dt);

    if (e.statusCd <= 0 && (e.burnTimer > 0 || e.poisonTimer > 0) && e.hp > 0) {
      e.statusCd = 0.5;
      // ボスはHPが多いので割合を抑える。HPの倍率を上げたぶんは差し引く
      const rate = (e.poisonTimer > 0 ? 0.035 : 0.028) * (e.isBoss ? 0.1 / bossHpScale(e.isMajor) : 1 / ENEMY_HP_SCALE);
      const tick = Math.max(1, Math.round(e.maxHp * rate * (e.dotPower ?? 1)));
      CombatSystem.damageEnemy(e, tick, 0, 90, 1, true);
      if (e.hp <= 0) continue;
    }

    if (e.boss) {
      if (Pathfinding.isTileExplored(e.x, e.y) && !bossStunned(e, dt)) updateBoss(e, dt);
      continue;
    }
    if (e.stunTimer > 0 || e.confuseTimer) cancelMove(e);
    if (e.stunTimer > 0) continue;
    if (!Pathfinding.isTileExplored(e.x, e.y)) continue;

    const d = dist(e.x, e.y, p.x, p.y);

    const slow = e.slowTimer > 0 ? 0.55 : 1;
    const spd = e.speed * slow;
    if (e.confuseTimer) {
      updateConfused(e, spd, dt, planted);
      continue;
    }
    if (d < 320 || (e.act && e.act.phase !== 'idle')) {
      const ang = Math.atan2(p.y - e.y, p.x - e.x);

      if (updateMove(e, d, ang, spd, dt, planted)) {
        // 固有の動きは EnemyMoves が受け持つ
      } else if (e.kind === 'welder' || e.kind === 'spitter') {
        if (d > 150) chase(e, p.x, p.y, spd, dt, planted);
        else if (d < 100) chase(e, e.x - Math.cos(ang) * 40, e.y - Math.sin(ang) * 40, spd, dt, planted);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && Pathfinding.hasLineOfSight(e.x, e.y, p.x, p.y, 4)) {
          e.shootCd = e.kind === 'spitter' ? rand(1.6, 2.4) : rand(1.4, 2.2);
          enemyShot(e, ang, e.kind === 'spitter' ? 190 : 210, e.kind === 'spitter' ? '#84cc16' : '#fb923c', 1.5, e.kind === 'spitter');
        }
      } else if (e.kind === 'sniper') {
        if (d < 180) chase(e, e.x - Math.cos(ang) * 50, e.y - Math.sin(ang) * 50, spd, dt, planted);
        else if (d > 260) chase(e, p.x, p.y, spd, dt, planted);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && Pathfinding.hasLineOfSight(e.x, e.y, p.x, p.y, 5)) {
          e.shootCd = rand(1.8, 2.6);
          enemyShot(e, ang, 340, '#fb7185', 1.7);
        }
      } else if (e.kind === 'drone') {
        const side = Math.sin(state.time * 3 + e.id) * 0.7;
        chase(e, p.x + Math.cos(ang + Math.PI / 2) * 36 * side, p.y + Math.sin(ang + Math.PI / 2) * 36 * side, spd, dt, planted);
        e.dashCd -= dt;
        if (!planted && e.dashCd <= 0 && d < 160) {
          e.dashCd = 2.4;
          e.vx += Math.cos(ang) * 280;
          e.vy += Math.sin(ang) * 280;
        }
      } else if (e.kind === 'heavy') {
        chase(e, p.x, p.y, spd, dt, planted);
        e.dashCd -= dt;
        if (!planted && e.dashCd <= 0 && d < 110) {
          e.dashCd = 3.4;
          e.vx += Math.cos(ang) * 220;
          e.vy += Math.sin(ang) * 220;
        }
      } else if (e.kind === 'crawler') {
        const side = Math.sin(state.time * 7 + e.id) * (d > 60 ? 50 : 0);
        chase(e, p.x + Math.cos(ang + Math.PI / 2) * side, p.y + Math.sin(ang + Math.PI / 2) * side, spd, dt, planted);
      } else if (e.kind === 'golem') {
        chase(e, p.x, p.y, spd, dt, planted);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && d < 170) {
          e.shootCd = rand(2.6, 3.4);
          for (let i = 0; i < 8; i++) enemyShot(e, ang + (i * Math.PI) / 4, 150, '#fde68a', 1.2);
          EntitySystem.addFx('ring', e.x, e.y, 0, '#fde68a', 30, 0.3);
        }
      } else if (e.kind === 'freezer') {
        if (d > 170) chase(e, p.x, p.y, spd, dt, planted);
        else if (d < 110) chase(e, e.x - Math.cos(ang) * 40, e.y - Math.sin(ang) * 40, spd, dt, planted);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && Pathfinding.hasLineOfSight(e.x, e.y, p.x, p.y, 4)) {
          e.shootCd = rand(2, 2.8);
          for (const o of [-0.28, 0, 0.28]) enemyShot(e, ang + o, 190, '#a5b4fc', 1.6);
        }
      } else if (e.kind === 'walker') {
        if (d > 90) chase(e, p.x, p.y, spd, dt, planted);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && d < 260 && Pathfinding.hasLineOfSight(e.x, e.y, p.x, p.y, 4)) {
          e.shootCd = rand(2.2, 3);
          for (let i = 0; i < 3; i++) {
            state.burstQueue.push({
              delay: i * 0.14,
              run: () => {
                if (e.hp > 0 && e.stunTimer <= 0 && !e.confuseTimer) enemyShot(e, Math.atan2(p.y - e.y, p.x - e.x), 280, '#f87171', 1.3);
              },
            });
          }
        }
      } else if (e.kind === 'bomber') {
        chase(e, p.x, p.y, spd, dt, planted);
        if (d < 26) {
          CombatSystem.explode(e.x, e.y, 70, e.atk + 10, false);
          CombatSystem.damageEnemy(e, 1e6);
          continue;
        }
      } else {
        chase(e, p.x, p.y, spd * (e.hp < e.maxHp * 0.28 ? 1.18 : 1), dt, planted);
      }
    }

    if (d < e.r + p.r && !(e.kind === 'lockerMimic' && e.act?.phase === 'recover')) {
      const before = p.hp;
      CombatSystem.damagePlayer(e.atk, e);
      if (p.hp < before && p.hp > 0) onTouch(e);
    }
  }
}
