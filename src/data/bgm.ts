import type { BossKind } from '../types/index.ts';
import { bossForFloor } from './bosses.ts';
import { floorBandIndex } from './floors.ts';

interface BgmDef {
  /** public/ からの相対パス */
  src: string;
  /** 曲ごとの音量差をそろえる倍率 */
  gain: number;
  /** 流し始めるときのフェード秒数 */
  fadeIn: number;
  /** 毎回曲の頭から流すか。false なら続きから流す */
  restart: boolean;
}

export const BGM = {
  /** 仮の曲: The Softest Descent */
  town: { src: 'audio/town.m4a', gain: 0.5, fadeIn: 0.8, restart: false },
  /** Platform Four Unattended */
  station: { src: 'audio/station.m4a', gain: 0.5, fadeIn: 0.8, restart: false },
  /** Last Credit Held */
  arcade: { src: 'audio/arcade.m4a', gain: 0.68, fadeIn: 0.8, restart: false },
  /** Salted Glass */
  aquarium: { src: 'audio/aquarium.m4a', gain: 0.55, fadeIn: 0.8, restart: false },
  /** The Unattended Ride */
  park: { src: 'audio/park.m4a', gain: 0.52, fadeIn: 0.8, restart: false },
  /** Light Beneath the Earth */
  fallback: { src: 'audio/stage-fallback.m4a', gain: 0.5, fadeIn: 0.8, restart: false },
  /** Paper Jam Panic */
  ticketGate: { src: 'audio/ticket-gate.m4a', gain: 0.45, fadeIn: 0.15, restart: true },
  /** Phantom Locomotive */
  ghostTrain: { src: 'audio/ghost-train.m4a', gain: 0.5, fadeIn: 0.15, restart: true },
  /** Insert Coin For Glory */
  crane: { src: 'audio/crane.m4a', gain: 0.47, fadeIn: 0.15, restart: true },
  /** One Last Life */
  cabinet: { src: 'audio/cabinet.m4a', gain: 0.53, fadeIn: 0.15, restart: true },
  /** Sweeping The Drowned Halls */
  cleaner: { src: 'audio/cleaner.m4a', gain: 0.57, fadeIn: 0.15, restart: true },
  /** Eight Arms Against the Glass */
  octopus: { src: 'audio/octopus.m4a', gain: 0.5, fadeIn: 0.15, restart: true },
  /** Pierrot's Final Bow */
  clown: { src: 'audio/clown.m4a', gain: 0.48, fadeIn: 0.15, restart: true },
  /** Painted Ponies Unbound */
  carousel: { src: 'audio/carousel.m4a', gain: 0.52, fadeIn: 0.15, restart: true },
  /** 仮の曲: Final Pattern Unlocked */
  majorBoss: { src: 'audio/major-boss.m4a', gain: 0.5, fadeIn: 0.15, restart: true },
  /** 仮の曲: Three Minutes to Defeat */
  midBoss: { src: 'audio/mid-boss.m4a', gain: 0.5, fadeIn: 0.15, restart: true },
} satisfies Record<string, BgmDef>;

export type BgmId = keyof typeof BGM;

/** 階層帯ごとの曲。並びは FLOOR_BANDS と同じ。null の帯は仮の曲を流す */
const BAND_BGM: (BgmId | null)[] = ['station', 'arcade', 'aquarium', 'park'];
const FALLBACK_BGM: BgmId = 'fallback';

/** ボスごとの専用曲 */
const BOSS_BGM: Partial<Record<BossKind, BgmId>> = {
  midBoss: 'ticketGate', // 暴走改札機（5F）
  majorBoss: 'ghostTrain', // 幽霊列車（10F）
  valve: 'crane', // 暴走クレーン機（15F）
  pump: 'cabinet', // キング筐体（20F）
  stoker: 'cleaner', // 巨大清掃ロボ（25F）
  colossus: 'octopus', // 機械仕掛けの大ダコ（30F）
  arm: 'clown', // からくりピエロ（35F）
  core: 'carousel', // 暴走メリーゴーランド（40F）
};

/** 専用曲のないボスで流す曲 */
const MAJOR_BOSS_BGM: BgmId = 'majorBoss';
const MID_BOSS_BGM: BgmId = 'midBoss';

/** その階のボス戦で流す曲 */
export function bossBgm(floor: number): BgmId | null {
  if (floor <= 0 || floor % 5 !== 0) return null;
  return BOSS_BGM[bossForFloor(floor)] ?? (floor % 10 === 0 ? MAJOR_BOSS_BGM : MID_BOSS_BGM);
}

/** その階で流す曲。null なら無音 */
export function bgmForFloor(floor: number, fightingBoss = false): BgmId | null {
  if (floor === 0) return 'town';
  if (floor < 0) return null;
  return (fightingBoss && bossBgm(floor)) || BAND_BGM[floorBandIndex(floor)] || FALLBACK_BGM;
}

/** 音量の初期値（0〜100） */
export const DEFAULT_VOLUME = { bgm: 60, se: 80 };
/** 効果音スライダーを最大にしたときの倍率 */
export const SE_MAX_GAIN = 1.5;
