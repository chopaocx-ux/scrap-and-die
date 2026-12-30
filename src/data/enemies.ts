import { BOSSES } from './bosses.ts';
import { floorBandIndex } from './floors.ts';
import type { BossKind, EnemyFamily, EnemyKind } from '../types/index.ts';

export const FAMILY_NAMES: Record<EnemyFamily, string> = { human: '作業員型', machine: '機械型', armor: '重装型' };

/** 並びは図鑑の順。出現し始める階は UNLOCKS で決める */
export const ENEMIES: Record<EnemyKind, { name: string; desc: string; hp: number; atk: number; speed: number; r: number; exp: number; gold: number; color: string }> = {
  // 廃駅
  scrapper: { name: 'スクラッパー', desc: '廃材を振り回して寄ってくる解体作業員', hp: 34, atk: 9, speed: 96, r: 10, exp: 12, gold: 8, color: '#ef4444' },
  welder: { name: 'ウェルダー', desc: '距離を取りながら溶接スパークを撃つ', hp: 26, atk: 11, speed: 78, r: 10, exp: 15, gold: 10, color: '#f97316' },
  heavy: { name: 'ヘビーフレーム', desc: '動きは遅いが打たれ強い重装甲', hp: 62, atk: 15, speed: 66, r: 13, exp: 24, gold: 16, color: '#a855f7' },
  rat: { name: 'ラットボット', desc: '線路下に棲むネズミ型の小型機。小刻みに跳ねながら迫る', hp: 18, atk: 7, speed: 110, r: 8, exp: 10, gold: 7, color: '#a8a29e' },
  trolley: { name: '暴走トロッコ', desc: '狙いを定めて一直線に突進する。壁にぶつかると止まる', hp: 50, atk: 14, speed: 62, r: 13, exp: 22, gold: 15, color: '#b45309' },
  drone: { name: 'カッタードローン', desc: '素早く回り込み、隙を見て突進する小型機', hp: 22, atk: 8, speed: 128, r: 8, exp: 14, gold: 9, color: '#22d3ee' },
  conductor: { name: '亡霊車掌', desc: '切符を扇状に投げ、近づかれると姿を消して離れる', hp: 30, atk: 10, speed: 70, r: 10, exp: 18, gold: 12, color: '#5eead4' },
  shield: { name: '盾持ち警備員', desc: '正面からの攻撃を盾で防ぐ。回り込むか、怯ませて崩す', hp: 52, atk: 13, speed: 70, r: 12, exp: 24, gold: 16, color: '#3b82f6' },
  spitter: { name: 'オイルスピッター', desc: '距離を取り、毒の廃油を吐きかける', hp: 28, atk: 10, speed: 74, r: 10, exp: 16, gold: 11, color: '#84cc16' },
  // 廃ゲームセンター（内部の名前は古い図鑑の記録を引き継ぐ）
  crawler: { name: '暴走ラジコン', desc: '誰も操縦していないラジコン。ジグザグに走り回って迫る', hp: 36, atk: 11, speed: 112, r: 10, exp: 20, gold: 13, color: '#22d3ee' },
  bomber: { name: 'ドットボム', desc: '画面から抜け出した爆弾。近づくと自爆し、倒しても爆発する', hp: 30, atk: 18, speed: 90, r: 11, exp: 18, gold: 12, color: '#f97316' },
  plumber: { name: 'ホッケー番', desc: '跳ね返ってくるパックを打つ店員。帰り道にも注意', hp: 38, atk: 12, speed: 76, r: 11, exp: 22, gold: 14, color: '#3b82f6' },
  steamer: { name: '暴走両替機', desc: 'ため込んだメダルを前方へ一気に撃ち出す', hp: 48, atk: 13, speed: 74, r: 12, exp: 24, gold: 16, color: '#eab308' },
  sniper: { name: 'ガンシューター', desc: '遠くから光線銃で狙い撃ち、近づかれると下がる', hp: 24, atk: 13, speed: 70, r: 9, exp: 17, gold: 12, color: '#fb7185' },
  leech: { name: 'パンチングマシン', desc: '踏み込んで殴りつけ、奪ったSTで自分の傷を直す', hp: 34, atk: 10, speed: 108, r: 9, exp: 22, gold: 14, color: '#ef4444' },
  // 廃水族館
  golem: { name: 'メカハリセンボン', desc: '重装甲の機械魚。近づくとトゲを八方に撃ち出す', hp: 78, atk: 16, speed: 58, r: 15, exp: 32, gold: 22, color: '#d9a441' },
  smith: { name: '飼育員', desc: '錨を振りかぶり、足元を叩き潰す。振ったあとは隙だらけ', hp: 58, atk: 18, speed: 78, r: 12, exp: 30, gold: 20, color: '#0e7490' },
  shark: { name: 'サメ型ロボ', desc: '狙いを定めて一直線に突進する。壁にぶつかると止まる', hp: 56, atk: 16, speed: 80, r: 13, exp: 28, gold: 19, color: '#64748b' },
  wisp: { name: 'ヒートエイ', desc: '周りを泳ぎ回り、火傷する熱の粒を撒く', hp: 30, atk: 9, speed: 118, r: 9, exp: 24, gold: 16, color: '#fb7185' },
  freezer: { name: 'スミフキイカ', desc: '冷たい墨を三方向に吐き、当たった相手を鈍らせる', hp: 40, atk: 11, speed: 72, r: 11, exp: 26, gold: 17, color: '#f0abfc' },
  spark: { name: 'クラゲ機', desc: '一直線に電流を流す。当たると一瞬動けなくなる', hp: 44, atk: 13, speed: 66, r: 11, exp: 28, gold: 19, color: '#67e8f9' },
  // 廃遊園地
  walker: { name: '着ぐるみロボ', desc: '中身は機械のマスコット。連射しながら間合いを詰める', hp: 66, atk: 13, speed: 80, r: 14, exp: 34, gold: 24, color: '#c2855a' },
  medic: { name: '整備ドローン', desc: '園内の整備係。傷ついた仲間を直すので先に落とすのが得策', hp: 34, atk: 9, speed: 96, r: 10, exp: 28, gold: 20, color: '#4ade80' },
  kart: { name: '暴走ゴーカート', desc: '誰も乗せずに突進してくる。壁にぶつかると止まる', hp: 60, atk: 16, speed: 84, r: 13, exp: 34, gold: 24, color: '#ef4444' },
  pod: { name: '風船ピエロ人形', desc: '追いかけてくる風船を2つずつ放つ', hp: 56, atk: 13, speed: 60, r: 13, exp: 34, gold: 24, color: '#f59e0b' },
  stalker: { name: 'からくりオバケ', desc: 'お化け屋敷の仕掛け。姿を消して背後に回り込み、斬りつける', hp: 46, atk: 16, speed: 104, r: 11, exp: 34, gold: 24, color: '#c4b5fd' },
  // 特殊
  lockerMimic: { name: '廃ロッカーミミック', desc: '廃ロッカーに化けている。開けると中身を吐き出して襲ってくる', hp: 90, atk: 15, speed: 96, r: 13, exp: 50, gold: 40, color: '#a3e635' },
};

export const FAMILIES: Record<EnemyKind | BossKind, EnemyFamily> = {
  scrapper: 'human', welder: 'human', spitter: 'human', sniper: 'human',
  conductor: 'human', plumber: 'human', smith: 'human',
  drone: 'machine', bomber: 'machine', lockerMimic: 'machine', crawler: 'machine', freezer: 'machine',
  rat: 'machine', steamer: 'machine', leech: 'machine', wisp: 'machine', spark: 'machine', medic: 'machine', stalker: 'machine',
  heavy: 'armor', golem: 'armor', walker: 'armor',
  trolley: 'armor', shield: 'armor', pod: 'armor', shark: 'armor', kart: 'armor',
  midBoss: 'machine', valve: 'machine', stoker: 'machine', arm: 'machine', core: 'machine',
  majorBoss: 'armor', pump: 'armor', colossus: 'armor',
};

/** 通常の敵のHPに掛ける倍率 */
export const ENEMY_HP_SCALE = 1.4;

/** [出現し始める階, 敵]。階の順に並べる */
const UNLOCKS: [number, EnemyKind][] = [
  [1, 'scrapper'], [1, 'welder'], [1, 'heavy'],
  [2, 'rat'], [3, 'trolley'], [4, 'drone'], [6, 'conductor'], [7, 'shield'], [8, 'spitter'],
  [11, 'crawler'], [11, 'plumber'], [11, 'steamer'], [12, 'bomber'], [14, 'sniper'], [16, 'leech'],
  [21, 'golem'], [21, 'shark'], [21, 'spark'], [22, 'smith'], [23, 'wisp'], [24, 'freezer'],
  [31, 'walker'], [31, 'kart'], [31, 'pod'], [32, 'medic'], [34, 'stalker'],
];

/** 廃ロッカーがミミックにすり替わる階と確率 */
export const MIMIC_FLOOR = 6;
export const MIMIC_RATE = 0.15;

/** 階層が深いほど新しい敵が混ざる。ミミックは通常の出現には入らない */
export function enemyPool(floor: number): EnemyKind[] {
  return UNLOCKS.filter(([f]) => floor >= f).map(([, k]) => k);
}

/** 廃ゲームセンターの顔ぶれ */
export const ARCADE_ENEMIES: EnemyKind[] = ['crawler', 'bomber', 'plumber', 'steamer', 'sniper', 'leech'];
export const AQUARIUM_ENEMIES: EnemyKind[] = ['golem', 'smith', 'shark', 'wisp', 'freezer', 'spark'];
export const PARK_ENEMIES: EnemyKind[] = ['walker', 'medic', 'kart', 'pod', 'stalker'];
const STAGE_ENEMIES: (EnemyKind[] | null)[] = [null, ARCADE_ENEMIES, AQUARIUM_ENEMIES, PARK_ENEMIES];

/** 1〜9Fの出やすさ。[1〜4F, 6〜9F]。近接の雑魚を中心にして、遠距離の敵は控えめにする */
const EARLY_WEIGHTS: Partial<Record<EnemyKind, [number, number]>> = {
  scrapper: [6, 4], rat: [4, 3], heavy: [2, 2.5], welder: [1.5, 2],
  trolley: [2, 2.5], drone: [3, 3], conductor: [2, 2], shield: [2.5, 2.5], spitter: [2, 2],
};

/** その階での敵ごとの出やすさ。並びは enemyPool と同じ */
export function enemyWeights(floor: number): number[] {
  const pool = enemyPool(floor);
  const own = STAGE_ENEMIES[floorBandIndex(floor)];
  let weights: number[];
  if (own) {
    // そのステージの敵が大半を占める。前のステージの敵が増えても割合を保つ
    const mine = pool.filter(k => own.includes(k)).length;
    const w = Math.max(8, ((pool.length - mine) * 3) / Math.max(1, mine));
    // 自爆する敵と修理する敵は増えすぎないようにする
    weights = pool.map(k => (!own.includes(k) ? 1 : k === 'bomber' ? 3 : k === 'medic' ? w * 0.5 : w));
  } else if (floor < 10) {
    weights = pool.map(k => EARLY_WEIGHTS[k]?.[floor < 5 ? 0 : 1] ?? 2);
  } else {
    weights = pool.map((_, i) => (pool.length - 1 - i < 8 ? 3 : 1));
  }
  return weights;
}

/** その階に出す敵を1体選ぶ。顔ぶれが増えたら、新しい敵ほど出やすくする */
export function pickEnemy(floor: number): EnemyKind {
  const pool = enemyPool(floor);
  const weights = enemyWeights(floor);
  let r = Math.random() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export function enemyLabel(kind: EnemyKind | BossKind) {
  return kind in BOSSES ? BOSSES[kind as BossKind].name : ENEMIES[kind as EnemyKind].name;
}
