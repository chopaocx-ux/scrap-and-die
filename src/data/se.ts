import type { WeaponType } from '../types/index.ts';

export interface SeDef {
  /** 使う場面 */
  label: string;
  /** 音量の倍率。ファイル自体の大きさはそろえてある */
  gain: number;
  /** 同じ音を続けて鳴らせるまでの秒数。重なりすぎを防ぐ */
  gap: number;
  /** 毎回ずらす音程の幅。同じ音の繰り返しを目立たなくする */
  vary: number;
}

const se = (label: string, gain: number, gap: number, vary: number): SeDef => ({ label, gain, gap, vary });

/** 効果音の一覧。音声は public/audio/se/<id>.mp3（tools/se/mix.py でチップチューンの音を重ねたもの） */
export const SE = {
  // ── 工具 ──
  swing: se('素振り（鉄パイプ・バール）', 0.44, 0.06, 0.06),
  swingHeavy: se('重い薙ぎ払い（モンキーレンチ・解体用鉄球の振りかぶり）', 0.48, 0.07, 0.06),
  stab: se('素早い突き（ドライバー）', 0.32, 0.05, 0.06),
  snip: se('挟み切り（ボルトカッター）', 0.48, 0.07, 0.06),
  smash: se('叩きつけ（スレッジハンマー・解体用鉄球）', 0.56, 0.07, 0.06),
  spinThrow: se('回転する斧（消防斧）', 0.44, 0.07, 0.04),
  drill: se('電動ドリル', 0.34, 0.07, 0.04),
  saw: se('回転刃（電動丸ノコ・ディスクグラインダー・ベルトサンダー）', 0.3, 0.07, 0.04),
  chainsaw: se('チェーンソー', 0.44, 0.07, 0.04),
  nailgun: se('軽い射撃（釘打ち機・自動タレット）', 0.4, 0.07, 0.06),
  cannon: se('重い射撃（リベッター）', 0.52, 0.07, 0.06),
  spray: se('噴射（冷却スプレー）', 0.28, 0.07, 0.04),
  water: se('高圧水流（高圧洗浄機）', 0.36, 0.07, 0.04),
  winch: se('巻き取り（ウインチ）', 0.44, 0.07, 0.04),
  flame: se('火炎（ガスバーナー）', 0.48, 0.07, 0.06),
  piston: se('油圧ピストン（油圧ジャッキ）', 0.52, 0.07, 0.06),
  zap: se('電撃弾（スタンガン・溶接機）', 0.32, 0.07, 0.06),
  magnet: se('電磁パルス（電磁マグネット）', 0.48, 0.07, 0.04),
  deploy: se('設置（自動タレット）', 0.44, 0.07, 0.06),
  laser: se('レーザー照射（レーザーカッター）', 0.38, 0.07, 0.04),
  // ── 戦闘 ──
  hit: se('命中', 0.36, 0.07, 0.06),
  crit: se('会心・即死', 0.4, 0.18, 0.06),
  kill: se('敵の撃破', 0.44, 0.08, 0.06),
  hurt: se('被ダメージ', 0.46, 0.1, 0.06),
  clank: se('弾かれる（盾・鉄扉）', 0.32, 0.1, 0.06),
  clang: se('金属の衝突', 0.44, 0.08, 0.06),
  throw: se('投げる（投擲・スコップ・回避）', 0.4, 0.08, 0.06),
  explode: se('爆発', 0.56, 0.1, 0.06),
  shock: se('電撃（テスラコイル・漏電など）', 0.38, 0.1, 0.06),
  freeze: se('凍結', 0.44, 0.15, 0.06),
  gas: se('錆ガス', 0.36, 0.15, 0.06),
  trap: se('トゲの罠', 0.44, 0.07, 0.06),
  // ── 敵とボス ──
  enemyShot: se('敵の射撃', 0.26, 0.12, 0.06),
  dash: se('突進', 0.44, 0.15, 0.04),
  bossWarn: se('ボスの構え', 0.32, 0.07, 0.04),
  bossCharge: se('ボスの大技の溜め', 0.52, 0.07, 0),
  bossImpact: se('衝撃波・範囲攻撃の着弾', 0.48, 0.1, 0.06),
  bossSlam: se('ボスの大技', 0.64, 0.3, 0.06),
  bossRage: se('ボスの怒り', 0.52, 0.07, 0.04),
  bossDown: se('ボスの撃破', 0.64, 0.07, 0.06),
  // ── 探索 ──
  crateHit: se('木箱を叩く', 0.36, 0.07, 0.06),
  crateBreak: se('木箱の破壊', 0.48, 0.07, 0.06),
  door: se('鉄扉の破壊・ミミックの出現', 0.56, 0.07, 0.06),
  chest: se('廃ロッカー・チェストを開ける', 0.48, 0.07, 0.06),
  lift: se('リフトでの移動', 0.48, 0.07, 0.04),
  // ── アイテムと報酬 ──
  coin: se('SCの取得', 0.26, 0.06, 0.04),
  pickup: se('アイテムの取得', 0.32, 0.07, 0),
  heal: se('回復', 0.34, 0.15, 0),
  eat: se('缶詰を食べる', 0.48, 0.07, 0.04),
  buff: se('強化', 0.34, 0.07, 0),
  uniqueDrop: se('ユニークの入手', 0.4, 0.07, 0),
  legendDrop: se('固有ユニークの入手', 0.46, 0.07, 0),
  levelUp: se('ランクアップ', 0.4, 0.5, 0),
  trade: se('売買', 0.34, 0.07, 0),
  gameOver: se('ゲームオーバー', 0.46, 0.07, 0),
  // ── UI ──
  uiClick: se('メニューを開く・話しかける', 0.26, 0.07, 0),
  uiBack: se('メニューを閉じる', 0.24, 0.07, 0),
  uiError: se('できない操作', 0.22, 0.3, 0),
  equip: se('持ち替え・出し入れ', 0.32, 0.07, 0.04),
  tick: se('ルーレットの回転', 0.22, 0.04, 0.03),
} satisfies Record<string, SeDef>;

export type SeId = keyof typeof SE;
export const SE_IDS = Object.keys(SE) as SeId[];
/** 音を作り直したら番号を上げ、古い音声がブラウザに残らないようにする */
const SE_VERSION = 2;
export const seSrc = (id: SeId) => `audio/se/${id}.mp3?v=${SE_VERSION}`;

export interface SeOpts {
  /** 音量の倍率 */
  vol?: number;
  /** 音程の倍率 */
  rate?: number;
  /** 鳴らし始めるまでの秒数 */
  delay?: number;
  /** この秒数で鳴り終わるように速さを合わせる */
  fit?: number;
}

type Cue = [SeId, SeOpts?];

/** 工具を使った瞬間の音。着弾の音は SkillSystem 側で鳴らす */
export const SKILL_SE: Record<WeaponType, Cue[]> = {
  pipe: [['swing']],
  wrench: [['swingHeavy']],
  crowbar: [['swing', { rate: 1.1 }], ['swing', { rate: 1.25, delay: 0.13 }]],
  driver: [['stab'], ['stab', { rate: 1.08, delay: 0.07 }], ['stab', { rate: 1.16, delay: 0.14 }]],
  shovel: [['swingHeavy', { vol: 0.6, rate: 1.2 }], ['throw', { rate: 0.85, delay: 0.05 }]],
  cutter: [['snip', { delay: 0.06 }]],
  hammer: [['swing', { vol: 0.6, rate: 0.8 }]],
  axe: [['spinThrow']],
  drill: [['drill']],
  saw: [['saw']],
  nailgun: [['nailgun']],
  grinder: [['saw', { rate: 1.15 }]],
  sander: [['saw', { rate: 0.75 }]],
  chainsaw: [['chainsaw']],
  riveter: [['cannon']],
  welder: [['zap', { rate: 0.85 }]],
  sprayer: [['spray']],
  washer: [['water']],
  winch: [['winch']],
  burner: [['flame']],
  jack: [],
  stunner: [['zap']],
  magnet: [['magnet']],
  coil: [['shock']],
  turret: [['deploy']],
  laser: [['laser']],
  crane: [['swingHeavy', { rate: 0.8 }]],
};
