import { BOSSES, bossForFloor, bossStats } from '../data/bosses.ts';
import { ENEMIES, ENEMY_HP_SCALE, pickEnemy } from '../data/enemies.ts';
import { getPetDef } from '../data/pets.ts';
import type { Drop, EnemyKind, Player, SkillFx } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { createBossBrain } from './BossSystem.ts';
import { rand, randInt } from './constants.ts';
import { state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** プレイヤー・ペット・敵・ドロップ・破片の生成 */
export const EntitySystem = {
  nextEnemyId: 1,

  createPlayer(x: number, y: number): Player {
    return {
      x,
      y,
      r: 10,
      hp: 100,
      maxHp: 100,
      mp: 80,
      maxMp: 80,
      level: 1,
      exp: 0,
      nextExp: 35,
      gold: 30,
      speed: 215,
      autoAtkCd: 0,
      invuln: 0,
      facing: 0,
      speedBuff: 0,
      atkBuff: 0,
      slowTimer: 0,
      stunTimer: 0,
      burnTimer: 0,
      poisonTimer: 0,
      resistTimer: 0,
      statusCd: 0,
      bonusHp: 0,
      bonusMp: 0,
      leechBank: 0,
    };
  },

  spawnEquippedPet() {
    const p = state.player;
    if (!p) return;
    if (!state.equippedPetId) {
      state.pet = null;
      return;
    }
    const def = getPetDef(state.equippedPetId);
    state.pet = {
      id: def.id,
      x: p.x + 22,
      y: p.y + 12,
      r: 8,
      atkCd: 0,
      facing: 0,
      motion: null,
      path: [],
      pathCd: 0,
    };
  },

  spawnEnemy(x: number, y: number, floor: number, forceKind?: EnemyKind) {
    const kind = forceKind && ENEMIES[forceKind] ? forceKind : pickEnemy(Math.max(1, floor));

    const { hp: baseHp, atk, name: _name, desc: _desc, ...base } = ENEMIES[kind];
    const hp = Math.round(baseHp * (1 + (floor - 1) * 0.32) * ENEMY_HP_SCALE);
    state.enemies.push({
      ...base,
      id: this.nextEnemyId++,
      kind,
      isBoss: false,
      isMajor: false,
      bossTitle: '',
      x,
      y,
      hp,
      maxHp: hp,
      atk: Math.round(atk * (1 + (floor - 1) * 0.22)),
      shootCd: rand(0.8, 1.8),
      dashCd: 0,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      burnTimer: 0,
      poisonTimer: 0,
      statusCd: 0,
      vx: 0,
      vy: 0,
      path: [],
      pathCd: 0,
    });
  },

  spawnBoss(x: number, y: number, floor: number, isMajor: boolean) {
    const kind = bossForFloor(floor);
    const def = BOSSES[kind];
    const { hp, atk } = bossStats(kind, floor);
    state.enemies.push({
      id: this.nextEnemyId++,
      kind,
      boss: createBossBrain(kind),
      isBoss: true,
      isMajor,
      bossTitle: def.name,
      x,
      y,
      hp,
      maxHp: hp,
      atk,
      speed: def.speed,
      r: def.r,
      color: def.color,
      exp: isMajor ? 180 : 95,
      gold: isMajor ? 120 : 60,
      shootCd: 1.5,
      dashCd: 3.2,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      burnTimer: 0,
      poisonTimer: 0,
      statusCd: 0,
      vx: 0,
      vy: 0,
      path: [],
      pathCd: 0,
    });
  },

  spawnDrop<K extends Drop['kind']>(x: number, y: number, kind: K, payload: Extract<Drop, { kind: K }>['item']) {
    const ang = rand(0, Math.PI * 2);
    const spd = rand(38, 86);
    state.drops.push({
      kind,
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      z: 10,
      vz: rand(70, 120),
      item: payload,
      bob: rand(0, Math.PI * 2),
    } as Drop);
  },

  spawnDebris(x: number, y: number, count: number, colors: string[], stain = true) {
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(50, 175);
      state.debris.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: randInt(2, 5),
        color: colors[randInt(0, colors.length - 1)],
        life: rand(0.24, 0.55),
        stain,
      });
    }
  },

  addFx(kind: SkillFx['kind'], x: number, y: number, ang: number, color: string, radius: number, life: number, extra: Partial<SkillFx> = {}) {
    state.skillFx.push({ kind, x, y, ang, color, radius, life, maxLife: life, seed: Math.random() * 100, ...extra });
  },

  addText(x: number, y: number, text: string, color = '#ffffff', size = 12) {
    state.texts.push({ x, y, text, color, size, life: 0.72, maxLife: 0.72 });
  },

  grantExp(amount: number) {
    const p = state.player;
    p.exp += amount;
    while (p.exp >= p.nextExp) {
      p.exp -= p.nextExp;
      p.level += 1;
      p.nextExp = Math.round(p.nextExp * 1.38 + 15);
      p.maxHp += 16;
      p.maxMp += 8;
      AudioSystem.play('levelUp');
      this.addText(p.x, p.y - 26, `RANK UP! ${p.level}`, '#a3e635', 15);
      UISystem.toast(`RANK ${p.level} に到達`, 'text-lime-300');
    }
  },
};
