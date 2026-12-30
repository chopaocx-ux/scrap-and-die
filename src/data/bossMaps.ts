import type { BossMap } from '../types/index.ts';

/** 中心X。鉄扉と通路は M-1 と M の2マス幅 */
export const BOSS_MID_X = 24;
const M = BOSS_MID_X;

/** 5Fごと：中ボス専用「重機解体アリーナ」 */
export const MID_BOSS_MAP: BossMap = {
  rects: [
    [M - 4, 24, 8, 5, 0, 0], // 準備室
    [M - 1, 20, 2, 4, 1, 1], // 通路
    [M - 8, 8, 16, 12, 2, 1], // アリーナ
  ],
  styles: [],
  voids: [],
  pillars: [[M - 5, 11], [M + 4, 11], [M - 5, 16], [M + 4, 16]],
  gates: [[23, 0, 1], [20, 1, 2]],
  returnY: 27,
  stairsY: 9,
  torches: [[M - 3, 25], [M + 2, 25], [M - 7, 9], [M + 6, 9], [M - 7, 18], [M + 6, 18]],
  props: [
    [M - 3, 27, 16, 'crate'],
    [M + 2, 27, 16, 'crate'],
    [M - 6, 13, 18, 'barrel'],
    [M + 5, 13, 18, 'barrel'],
    [M - 3, 17, 18, 'barrel'],
    [M + 2, 17, 18, 'barrel'],
  ],
  bossY: 13,
  startY: 26,
};

/** 10Fごと：大ボス専用「鉄鋼魔王・八角決戦アリーナ」 */
export const MAJOR_BOSS_MAP: BossMap = {
  rects: [
    [M - 5, 27, 10, 5, 0, 2], // 決戦準備室
    [M - 2, 21, 4, 6, 1, 1], // 花道
    [M - 10, 5, 20, 16, 2, 2], // アリーナ
  ],
  styles: [
    [M - 1, 21, 2, 6, 2], // 花道中央の赤い床
    [M - 6, 8, 12, 10, 1], // 内側ステージ
  ],
  voids: [[M - 10, 5, 3, 3], [M + 7, 5, 3, 3], [M - 10, 18, 3, 3], [M + 7, 18, 3, 3]],
  pillars: [
    [M - 6, 9], [M - 5, 9], [M + 4, 9], [M + 5, 9],
    [M - 6, 16], [M - 5, 16], [M + 4, 16], [M + 5, 16],
  ],
  gates: [[26, 0, 1], [21, 1, 2]],
  returnY: 30,
  stairsY: 6,
  torches: [
    [M - 2, 24], [M + 1, 24], [M - 2, 22], [M + 1, 22],
    [M - 6, 6], [M + 5, 6], [M - 9, 12], [M + 8, 12],
  ],
  props: [
    [M - 4, 29, 16, 'crate'],
    [M + 3, 29, 16, 'crate'],
    [M - 8, 10, 20, 'barrel'],
    [M + 7, 10, 20, 'barrel'],
    [M - 8, 15, 20, 'barrel'],
    [M + 7, 15, 20, 'barrel'],
    [M - 3, 18, 20, 'barrel'],
    [M + 2, 18, 20, 'barrel'],
  ],
  bossY: 11,
  startY: 29,
};

/** 廃ゲームセンターの中ボス階。クレーン機の中を模した、柱のない四角い箱 */
export const ARCADE_MID_MAP: BossMap = { ...MID_BOSS_MAP, pillars: [] };

/** 廃ゲームセンターの大ボス階。ゲーム画面を模した、切り欠きのない長方形 */
export const ARCADE_MAJOR_MAP: BossMap = { ...MAJOR_BOSS_MAP, styles: [], voids: [], pillars: [] };

/** 廃水族館の中ボス階。水を抜いた水槽 */
export const AQUARIUM_MID_MAP: BossMap = { ...MID_BOSS_MAP, pillars: [] };

/** 廃水族館の大ボス階。角を落とした大水槽 */
export const AQUARIUM_MAJOR_MAP: BossMap = { ...MAJOR_BOSS_MAP, styles: [], pillars: [] };

/** 廃遊園地の中ボス階。サーカスの舞台 */
export const PARK_MID_MAP: BossMap = { ...MID_BOSS_MAP, pillars: [] };

/** 廃遊園地の大ボス階。木馬が端から端まで駆け抜ける広場 */
export const PARK_MAJOR_MAP: BossMap = { ...MAJOR_BOSS_MAP, styles: [], voids: [], pillars: [] };

/** 階層帯ごとのボス階 [中ボス, 大ボス] */
export const BOSS_MAPS: [BossMap, BossMap][] = [
  [MID_BOSS_MAP, MAJOR_BOSS_MAP],
  [ARCADE_MID_MAP, ARCADE_MAJOR_MAP],
  [AQUARIUM_MID_MAP, AQUARIUM_MAJOR_MAP],
  [PARK_MID_MAP, PARK_MAJOR_MAP],
];
