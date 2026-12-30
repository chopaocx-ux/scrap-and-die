import type { BossKind, BossLook, BossTier } from '../types/index.ts';

/** ボスの攻撃力に掛ける倍率 */
export const BOSS_ATK_SCALE = 1.3;

/** 段階ごとの威力。その階で想定するプレイヤーHPに対する割合 */
export const BOSS_TIER_POWER: Record<BossTier, number> = { light: 0.05, mid: 0.14, heavy: 0.4 };

/** 大技でアリーナを区切る本数。床の模様もこれに合わせる */
export const GATE_LANES = 8;
export const TRAIN_LANES = 5;
/** 大技でアリーナを区切るマス数 [横, 縦] */
export const PRIZE_GRID = [4, 3] as const;
export const PIXEL_GRID = [10, 8] as const;
export const WASH_STRIPS = 4;

/** ボスの行動部品。処理は game/BossSystem.ts */
export type BossAction =
  /** 弾。count 発を spread の扇に並べ、waves 回繰り返す */
  | {
    do: 'shoot'; count: number; spread: number; speed: number; r: number; life?: number;
    waves?: number; gap?: number; reaim?: boolean; spin?: number; lead?: number;
    homing?: number; bounce?: number;
  }
  /** 自分を中心にした円 */
  | { do: 'burst'; r: number; inner?: number; delay?: number; hold?: number }
  /** 前方の扇 */
  | { do: 'cone'; r: number; half: number }
  /** 自分から伸びる直線。count 本を step 間隔で並べる */
  | { do: 'beam'; len: number; w: number; count?: number; step?: number; lead?: number }
  /** 相手の足元への着弾。chain は自分から相手へ向かって連なる */
  | { do: 'strike'; r: number; count: number; layout: 'chain' | 'chase'; gap: number; spread?: number; hold?: number; lob?: boolean }
  /** 直線突進 */
  | { do: 'charge'; len: number; speed: number }
  /** 相手の位置へ跳びかかる */
  | { do: 'leap'; r: number }
  /** アリーナ全体を使う大技 */
  | { do: 'arena'; pattern: 'cross' | 'lanes' | 'pockets' | 'flood' | 'checker' | 'grid' | 'quake' | 'trains' | 'prizes' | 'pixels' | 'wash' | 'clones'; gap?: number };

export interface BossMove {
  name: string;
  /** 予兆の長さ（秒） */
  windup: number;
  /** 出し切るまでの長さ */
  active: number;
  /** 出し終えたあとの隙 */
  recover: number;
  actions: BossAction[];
}

export interface BossDef {
  name: string;
  desc: string;
  major: boolean;
  /** 基準値に掛ける倍率 */
  hp: number;
  atk: number;
  speed: number;
  r: number;
  color: string;
  accent: string;
  look: BossLook;
  /** 保ちたい間合い */
  keep: number;
  /** 行動の間隔 */
  rest: number;
  /** 行動の順番 */
  order: BossTier[];
  moves: Record<BossTier, BossMove>;
}

const ORDER: BossTier[] = ['light', 'mid', 'light', 'mid', 'heavy'];
const ORDER_MAJOR: BossTier[] = ['light', 'mid', 'light', 'light', 'mid', 'heavy'];

export const BOSSES: Record<BossKind, BossDef> = {
  midBoss: {
    name: '暴走改札機', desc: '廃駅の中ボス。切符を撃ち出し、通路を一斉に閉ざす',
    major: false, hp: 1, atk: 1, speed: 105, r: 20, color: '#9aa5a8', accent: '#7dd3fc', look: 'ticket', keep: 90, rest: 0.9,
    order: ORDER,
    moves: {
      light: { name: '切符連射', windup: 0.18, active: 0.2, recover: 0.35, actions: [{ do: 'shoot', count: 5, spread: 0.7, speed: 520, r: 5, life: 0.8, lead: 0.6 }] },
      mid: { name: '改札突破', windup: 0.7, active: 0.6, recover: 0.8, actions: [{ do: 'charge', len: 300, speed: 560 }] },
      heavy: { name: '一斉閉鎖', windup: 1.6, active: 1.3, recover: 1.3, actions: [{ do: 'arena', pattern: 'lanes', gap: 1.1 }] },
    },
  },
  majorBoss: {
    name: '幽霊列車', desc: '廃駅の大ボス。誰も乗せずに走り続け、番線ごと薙ぎ払う',
    major: true, hp: 1, atk: 1, speed: 100, r: 24, color: '#3f6f6a', accent: '#a5f3fc', look: 'ghost', keep: 120, rest: 0.75,
    order: ORDER_MAJOR,
    moves: {
      light: { name: '架線スパーク', windup: 0.16, active: 0.5, recover: 0.3, actions: [{ do: 'shoot', count: 3, spread: 0.36, speed: 560, r: 5, life: 1, waves: 2, gap: 0.3, reaim: true, lead: 0.7 }] },
      mid: { name: '暴走突進', windup: 0.7, active: 0.7, recover: 0.7, actions: [{ do: 'charge', len: 340, speed: 600 }, { do: 'shoot', count: 8, spread: Math.PI * 2, speed: 170, r: 9, life: 2.2 }] },
      heavy: { name: '終電通過', windup: 1.7, active: 1.4, recover: 1.3, actions: [{ do: 'arena', pattern: 'trains', gap: 1.2 }] },
    },
  },
  valve: {
    name: '暴走クレーン機', desc: '廃ゲームセンターの中ボス。アームでつかみにきて、景品を降らせる',
    major: false, hp: 0.95, atk: 1, speed: 95, r: 20, color: '#db2777', accent: '#f9a8d4', look: 'prize', keep: 140, rest: 0.9,
    order: ORDER,
    moves: {
      light: { name: 'カプセル連射', windup: 0.18, active: 0.2, recover: 0.35, actions: [{ do: 'shoot', count: 5, spread: 0.8, speed: 500, r: 6, life: 0.85, lead: 0.6 }] },
      mid: { name: 'アームキャッチ', windup: 0.7, active: 0.9, recover: 0.7, actions: [{ do: 'strike', r: 54, count: 3, layout: 'chase', gap: 0.4 }] },
      heavy: { name: '景品の雨', windup: 1.6, active: 1.3, recover: 1.2, actions: [{ do: 'arena', pattern: 'prizes', gap: 1.1 }] },
    },
  },
  pump: {
    name: 'キング筐体', desc: '廃ゲームセンターの大ボス。弾幕を張り、床のマスを順に爆破する',
    major: true, hp: 1.05, atk: 1, speed: 80, r: 26, color: '#7c3aed', accent: '#d8b4fe', look: 'pixel', keep: 150, rest: 0.8,
    order: ORDER_MAJOR,
    moves: {
      light: { name: 'ドット連射', windup: 0.16, active: 0.6, recover: 0.3, actions: [{ do: 'shoot', count: 3, spread: 0.4, speed: 560, r: 5, life: 1, waves: 3, gap: 0.22, reaim: true, lead: 0.7 }] },
      mid: { name: '渦巻き弾幕', windup: 0.65, active: 1.3, recover: 0.6, actions: [
        { do: 'shoot', count: 6, spread: Math.PI * 2, speed: 140, r: 8, life: 3.2, waves: 4, gap: 0.35, spin: 0.3 },
        { do: 'shoot', count: 3, spread: 1.2, speed: 130, r: 10, life: 3.4, homing: 1.2 },
      ] },
      heavy: { name: 'ピクセルボム', windup: 1.7, active: 2.1, recover: 1.4, actions: [{ do: 'arena', pattern: 'pixels', gap: 1.1 }] },
    },
  },
  stoker: {
    name: '巨大清掃ロボ', desc: '廃水族館の中ボス。ブラシを回して突進し、床を端から洗い流す',
    major: false, hp: 1, atk: 1.05, speed: 110, r: 20, color: '#0d9488', accent: '#99f6e4', look: 'bubble', keep: 110, rest: 0.85,
    order: ORDER,
    moves: {
      light: { name: '泡スプレー', windup: 0.18, active: 0.2, recover: 0.35, actions: [{ do: 'shoot', count: 7, spread: 1.1, speed: 500, r: 6, life: 0.75, lead: 0.6 }] },
      mid: { name: 'ブラシ突進', windup: 0.7, active: 0.65, recover: 0.75, actions: [{ do: 'charge', len: 320, speed: 560 }, { do: 'shoot', count: 6, spread: Math.PI * 2, speed: 150, r: 8, life: 2 }] },
      heavy: { name: '一斉洗浄', windup: 1.6, active: 2.4, recover: 1.2, actions: [{ do: 'arena', pattern: 'wash', gap: 0.75 }] },
    },
  },
  colossus: {
    name: '機械仕掛けの大ダコ', desc: '廃水族館の大ボス。渦を放ち、部屋を水で満たす',
    major: true, hp: 1.15, atk: 1.05, speed: 85, r: 28, color: '#be185d', accent: '#7dd3fc', look: 'tide', keep: 120, rest: 0.85,
    order: ORDER_MAJOR,
    moves: {
      light: { name: 'スミ連射', windup: 0.18, active: 0.45, recover: 0.3, actions: [{ do: 'shoot', count: 5, spread: 0.7, speed: 540, r: 6, life: 1, waves: 2, gap: 0.28, reaim: true, lead: 0.7 }] },
      mid: { name: '大渦潮', windup: 0.7, active: 0.7, recover: 0.7, actions: [{ do: 'shoot', count: 5, spread: 2.6, speed: 130, r: 12, life: 3.6, homing: 1.3 }, { do: 'burst', r: 120 }] },
      heavy: { name: '大水槽決壊', windup: 2.1, active: 0.5, recover: 1.4, actions: [{ do: 'arena', pattern: 'pockets' }] },
    },
  },
  arm: {
    name: 'からくりピエロ', desc: '廃遊園地の中ボス。ジャグリングと分身で惑わせる',
    major: false, hp: 1, atk: 1, speed: 120, r: 20, color: '#dc2626', accent: '#fde68a', look: 'juggle', keep: 140, rest: 0.8,
    order: ORDER,
    moves: {
      light: { name: 'ナイフ投げ', windup: 0.15, active: 0.4, recover: 0.3, actions: [{ do: 'shoot', count: 3, spread: 0.3, speed: 620, r: 5, life: 0.9, waves: 2, gap: 0.25, reaim: true, lead: 0.8 }] },
      mid: { name: 'ジャグリング', windup: 0.7, active: 1.0, recover: 0.6, actions: [{ do: 'strike', r: 44, count: 5, layout: 'chase', gap: 0.22, lob: true }] },
      heavy: { name: '分身アタック', windup: 1.6, active: 1.5, recover: 1.2, actions: [{ do: 'arena', pattern: 'clones', gap: 1.2 }] },
    },
  },
  core: {
    name: '暴走メリーゴーランド', desc: '廃遊園地の大ボス。回りながら弾を撒き、木馬を駆け抜けさせる',
    major: true, hp: 1.1, atk: 1.05, speed: 90, r: 26, color: '#b91c1c', accent: '#fcd34d', look: 'carousel', keep: 160, rest: 0.75,
    order: ORDER_MAJOR,
    moves: {
      light: { name: 'きらめき弾', windup: 0.18, active: 0.5, recover: 0.3, actions: [{ do: 'shoot', count: 5, spread: 0.6, speed: 560, r: 5, life: 1, waves: 2, gap: 0.28, reaim: true, lead: 0.7 }] },
      mid: { name: '回転弾幕', windup: 0.6, active: 1.6, recover: 0.6, actions: [{ do: 'shoot', count: 6, spread: Math.PI * 2, speed: 150, r: 8, life: 3.2, waves: 7, gap: 0.22, spin: 0.2 }] },
      heavy: { name: '木馬の行進', windup: 1.7, active: 1.4, recover: 1.4, actions: [{ do: 'arena', pattern: 'trains', gap: 1.2 }] },
    },
  },
};

/** 階層帯（10階ごと）に中ボスと大ボスが1体ずつ */
const ROSTER: [BossKind, BossKind][] = [['midBoss', 'majorBoss'], ['valve', 'pump'], ['stoker', 'colossus'], ['arm', 'core']];

export function bossForFloor(floor: number): BossKind {
  const band = Math.floor((Math.max(1, floor) - 1) / 10) % ROSTER.length;
  return ROSTER[band][floor % 10 === 0 ? 1 : 0];
}

/** ボスのHPに掛ける倍率 */
export const bossHpScale = (major: boolean) => (major ? 2.5 : 2);

/** その階に着くころのプレイヤーを基準に決める。atk は中ダメージ1発分 */
export function bossStats(kind: BossKind, floor: number) {
  const def = BOSSES[kind];
  const playerHit = 26 * (1 + Math.max(0, floor - 1) * 0.22) + 16;
  const playerHp = 130 + 32 * Math.sqrt(Math.max(1, floor));
  return {
    hp: Math.ceil(Math.round(playerHit * (def.major ? 48 : 28) * def.hp) * bossHpScale(def.major)),
    atk: Math.round(playerHp * BOSS_TIER_POWER.mid * def.atk * BOSS_ATK_SCALE),
  };
}

export function bossDamage(atk: number, tier: BossTier) {
  return Math.max(1, Math.round((atk * BOSS_TIER_POWER[tier]) / BOSS_TIER_POWER.mid));
}
