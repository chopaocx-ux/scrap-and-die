import type { BossKind, EnemyKind, WeaponType } from '../types/index.ts';
import { bossForFloor } from './bosses.ts';
import { ENEMIES, enemyPool } from './enemies.ts';

/** [工具, 出やすさ] */
export type DropTable = [WeaponType, number][];

/** 敵ごとに落とす工具。強い工具は深い階に出る敵が持つ */
export const DROPS: Record<EnemyKind | BossKind, DropTable> = {
  // 1F〜
  scrapper: [['pipe', 3], ['wrench', 4], ['crowbar', 4], ['driver', 3], ['shovel', 3]],
  welder: [['welder', 5], ['driver', 3], ['drill', 3], ['nailgun', 3]],
  heavy: [['hammer', 5], ['cutter', 4], ['shovel', 3], ['crowbar', 2]],
  rat: [['driver', 4], ['cutter', 3], ['pipe', 2], ['drill', 2]],
  trolley: [['hammer', 4], ['crowbar', 3], ['shovel', 3], ['wrench', 2]],
  drone: [['saw', 4], ['grinder', 4], ['drill', 2], ['nailgun', 2]],
  conductor: [['axe', 4], ['winch', 3], ['stunner', 2], ['nailgun', 2]],
  shield: [['sander', 4], ['cutter', 3], ['hammer', 3], ['axe', 2]],
  spitter: [['sprayer', 5], ['sander', 3], ['stunner', 2], ['grinder', 2]],
  // 11F〜
  crawler: [['washer', 4], ['winch', 3], ['riveter', 3], ['chainsaw', 3]],
  bomber: [['burner', 5], ['jack', 3], ['chainsaw', 3], ['axe', 2]],
  plumber: [['wrench', 3], ['axe', 4], ['washer', 4], ['winch', 2]],
  steamer: [['washer', 4], ['sprayer', 4], ['burner', 3], ['jack', 2]],
  sniper: [['stunner', 4], ['riveter', 4], ['coil', 2], ['nailgun', 2]],
  leech: [['stunner', 4], ['chainsaw', 3], ['winch', 3], ['sander', 2]],
  // 21F〜
  golem: [['jack', 4], ['burner', 3], ['magnet', 3], ['crane', 2]],
  smith: [['hammer', 3], ['jack', 4], ['crane', 3], ['riveter', 3]],
  shark: [['saw', 3], ['magnet', 3], ['jack', 3], ['riveter', 2]],
  wisp: [['burner', 5], ['welder', 2], ['magnet', 3], ['coil', 2]],
  freezer: [['coil', 4], ['magnet', 4], ['sprayer', 3], ['turret', 2]],
  spark: [['coil', 5], ['stunner', 3], ['magnet', 3], ['turret', 2]],
  // 31F〜
  walker: [['laser', 4], ['turret', 4], ['crane', 3], ['coil', 2]],
  medic: [['turret', 4], ['magnet', 3], ['coil', 3], ['sprayer', 2]],
  kart: [['crane', 3], ['laser', 3], ['coil', 3], ['chainsaw', 2]],
  pod: [['turret', 4], ['crane', 4], ['burner', 3], ['laser', 2]],
  stalker: [['laser', 5], ['saw', 3], ['chainsaw', 3], ['coil', 2]],
  // 廃ロッカーから出る
  lockerMimic: [['axe', 4], ['winch', 3], ['sander', 3], ['cutter', 2]],

  // ボス報酬
  midBoss: [['saw', 3], ['grinder', 3], ['hammer', 2], ['cutter', 2], ['nailgun', 2]],
  majorBoss: [['axe', 3], ['winch', 3], ['sander', 3], ['stunner', 3], ['sprayer', 2]],
  valve: [['washer', 4], ['riveter', 3], ['chainsaw', 3], ['burner', 2]],
  pump: [['washer', 3], ['jack', 3], ['burner', 3], ['coil', 3]],
  stoker: [['burner', 4], ['jack', 3], ['magnet', 3], ['crane', 2]],
  colossus: [['crane', 4], ['coil', 3], ['magnet', 3], ['turret', 2]],
  arm: [['turret', 4], ['laser', 3], ['crane', 3], ['riveter', 2]],
  core: [['laser', 5], ['turret', 3], ['coil', 3], ['crane', 3]],
};

/** 工具と缶詰が落ちる確率。敵と廃ロッカーは1回の抽選でどちらか一方だけ落とす */
export const DROP_RATES = {
  enemy: { weapon: 0.16, can: 0.05 },
  crate: { can: 0.065 },
  locker: { weapon: 0.3, can: 0.2 },
};

/** 通常のドロップが固有ユニークになる確率。深い階でも上限で止める */
export const legendRate = (floor: number) => Math.min(0.02, 0.002 + floor * 0.0004);
/** ミミックのドロップと工具店の品がユニークになる確率 */
export const BONUS_UNIQUE_RATE = 0.2;
/** ボスのチェストの中身。残りはレアの工具と、1割の缶詰 */
export const CHEST_RATES = {
  mid: { legend: 0.03, unique: 0.25 },
  major: { legend: 0.06, unique: 0.4 },
};

/** 廃ロッカーや自販機は、その階に出る敵のドロップから選ぶ。新顔の敵ほど出やすい */
export function floorDrops(floor: number): DropTable {
  const f = Math.max(1, floor);
  if (f % 5 === 0) return DROPS[bossForFloor(f)];
  const pool = enemyPool(f);
  const sum = new Map<WeaponType, number>();
  pool.forEach((k, i) => {
    const age = pool.length - 1 - i;
    const bias = age < 6 ? 1 : 0.4;
    for (const [t, w] of DROPS[k]) sum.set(t, (sum.get(t) ?? 0) + w * bias);
  });
  return [...sum];
}

/** その工具を落とす通常の敵 */
export function dropSources(type: WeaponType): EnemyKind[] {
  return (Object.keys(ENEMIES) as EnemyKind[]).filter(k => DROPS[k].some(([t]) => t === type));
}
