import { getPetDef } from '../data/pets.ts';
import type { Enemy } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { FLOOR_TEST, dist, rand } from './constants.ts';
import { EntitySystem } from './EntitySystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';

export function updatePet(dt: number) {
  const p = state.player;
  if (state.pet) {
    const pet = state.pet;
    const def = getPetDef(pet.id);
    const petLv = state.petLevels[pet.id] || 1;
    const power = Math.round((def.atk + p.level * 2) * (1 + (petLv - 1) * 0.25));
    pet.atkCd = Math.max(0, pet.atkCd - dt);
    pet.healCd = Math.max(0, pet.healCd - dt);
    pet.spinFx = Math.max(0, pet.spinFx - dt);

    if (pet.role === 'support') {
      for (const d of state.drops) {
        if ((d.kind === 'coin' || d.kind === 'orb') && dist(pet.x, pet.y, d.x, d.y) < 175) {
          const ang = Math.atan2(p.y - d.y, p.x - d.x);
          d.x += Math.cos(ang) * 260 * dt;
          d.y += Math.sin(ang) * 260 * dt;
        }
      }
      if (p.hp < p.maxHp * 0.85 && pet.healCd <= 0) {
        const heal = 10 + petLv * 4 + p.level * 2;
        p.hp = Math.min(p.maxHp, p.hp + heal);
        pet.healCd = def.cd;
        EntitySystem.addText(p.x, p.y - 18, `+${heal} HP`, '#34d399', 11);
      }
    }

    if (dist(p.x, p.y, pet.x, pet.y) > 420) {
      pet.x = p.x + rand(-18, 18);
      pet.y = p.y + rand(-18, 18);
      pet.path = [];
      EntitySystem.spawnDebris(pet.x, pet.y, 5, ['#38bdf8', '#facc15'], false);
    }

    let nearest: Enemy | null = null;
    let nd = pet.role === 'ranged' ? 240 : 210;
    for (const e of state.enemies) {
      if (!Pathfinding.isTileExplored(e.x, e.y)) continue;
      const d = dist(pet.x, pet.y, e.x, e.y);
      if (d < nd && (pet.role !== 'ranged' || Pathfinding.hasLineOfSight(pet.x, pet.y, e.x, e.y, 3))) {
        nd = d;
        nearest = e;
      }
    }

    if (nearest && dist(p.x, p.y, pet.x, pet.y) < 260) {
      const ang = Math.atan2(nearest.y - pet.y, nearest.x - pet.x);
      if (pet.role === 'ranged') {
        const dp = dist(pet.x, pet.y, p.x, p.y);
        if (dp > 56) {
          const pa = Math.atan2(p.y - pet.y, p.x - pet.x);
          pet.x += Math.cos(pa) * pet.speed * dt;
          pet.y += Math.sin(pa) * pet.speed * dt;
        }
        if (pet.atkCd <= 0) {
          pet.atkCd = def.cd;
          state.projectiles.push({
            from: 'player',
            kind: 'nailgun',
            x: pet.x,
            y: pet.y,
            vx: Math.cos(ang) * 380,
            vy: Math.sin(ang) * 380,
            atk: power,
            color: '#38bdf8',
            r: 5,
            pierce: 0,
            life: 0.75,
            maxLife: 0.75,
            hitIds: new Set(),
            rot: 0,
          });
        }
      } else if (pet.role === 'spin') {
        if (nd > 26) Pathfinding.moveSmart(pet, nearest.x, nearest.y, pet.speed, dt);
        else if (pet.atkCd <= 0) {
          pet.atkCd = def.cd;
          pet.spinFx = 0.25;
          AudioSystem.autoSlash();
          for (const e of [...state.enemies]) {
            if (dist(pet.x, pet.y, e.x, e.y) < 48 + e.r) {
              CombatSystem.damageEnemy(e, power, Math.atan2(e.y - pet.y, e.x - pet.x), 95);
            }
          }
        }
      } else {
        if (nd > 22) Pathfinding.moveSmart(pet, nearest.x, nearest.y, pet.speed, dt);
        else if (pet.atkCd <= 0) {
          pet.atkCd = pet.role === 'support' ? 0.9 : def.cd;
          CombatSystem.damageEnemy(nearest, power, ang, 70);
        }
      }
    } else {
      const dp = dist(pet.x, pet.y, p.x, p.y);
      if (dp > 40) {
        if (pet.role === 'ranged') {
          const ang = Math.atan2(p.y - pet.y, p.x - pet.x);
          pet.x += Math.cos(ang) * pet.speed * dt;
          pet.y += Math.sin(ang) * pet.speed * dt;
        } else {
          Pathfinding.moveSmart(pet, p.x, p.y, pet.speed, dt);
        }
      }
    }
  }
}

function enemyShot(e: Enemy, ang: number, speed: number, color: string, life: number, poison = false) {
  state.projectiles.push({
    from: 'enemy',
    kind: 'enemyShot',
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
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);
    const planted = state.floor === FLOOR_TEST;
    if (planted) {
      e.vx = 0;
      e.vy = 0;
    } else if (Math.hypot(e.vx, e.vy) > 4) Pathfinding.moveWithCollision(e, e.vx * dt, e.vy * dt);

    if (e.statusCd <= 0 && (e.burnTimer > 0 || e.poisonTimer > 0) && e.hp > 0) {
      e.statusCd = 0.5;
      const tick = Math.max(1, Math.round(e.maxHp * (e.poisonTimer > 0 ? 0.035 : 0.028)));
      CombatSystem.damageEnemy(e, tick);
      if (e.hp <= 0) continue;
    }

    if (e.stunTimer > 0) continue;
    if (!Pathfinding.isTileExplored(e.x, e.y)) continue;

    const d = dist(e.x, e.y, p.x, p.y);
    if (e.hidden) {
      if (d < 78) CombatSystem.revealMimic(e);
      continue;
    }

    const slow = e.slowTimer > 0 ? 0.55 : 1;
    const spd = e.speed * slow;
    if (d < (e.isBoss ? 480 : 320)) {
      const ang = Math.atan2(p.y - e.y, p.x - e.x);

      if (e.isBoss) {
        chase(e, p.x, p.y, spd, dt, planted);
        e.shootCd -= dt;
        e.dashCd -= dt;
        if (e.dashCd <= 0) {
          e.dashCd = e.isMajor ? 2.6 : 3.2;
          e.vx += Math.cos(ang) * 340;
          e.vy += Math.sin(ang) * 340;
          AudioSystem.throwWhoosh();
        }
        if (e.shootCd <= 0) {
          e.shootCd = e.isMajor ? 1.5 : 1.9;
          const shots = e.isMajor ? 5 : 3;
          for (let s = 0; s < shots; s++) {
            enemyShot(e, ang + (s - (shots - 1) / 2) * 0.24, 235, e.isMajor ? '#f43f5e' : '#facc15', 1.8);
          }
        }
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

    if (!e.hidden && d < e.r + p.r) CombatSystem.damagePlayer(e.atk);
  }
}
