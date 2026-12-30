import type { SkillStyle, WeaponTemplate, WeaponType } from '../types/index.ts';

type Extra = Partial<Pick<WeaponTemplate, 'pierce' | 'explosive' | 'count' | 'element' | 'tags'>>;

/** アイコンは data/toolArt.ts の絵を使う */
const tool = (
  type: WeaponType, baseName: string, style: SkillStyle,
  baseAtk: number, mpCost: number, cd: number, speed: number, range: number,
  color: string, desc: string, extra: Extra = {},
): WeaponTemplate => ({ type, icon: type, baseName, style, baseAtk, mpCost, cd, speed, range, color, desc, ...extra });

const LIST: WeaponTemplate[] = [
  // 手工具
  tool('pipe', '鉄パイプ', 'wave', 19, 9, 0.55, 620, 140, '#f8fafc', '振り抜いて、まっすぐ飛ぶ衝撃波を放つ', { tags: ['shot'] }),
  tool('wrench', 'モンキーレンチ', 'sweep', 16, 11, 0.45, 370, 98, '#facc15', '巨大なレンチで前方を薙ぎ払う'),
  tool('crowbar', 'バール', 'slash', 18, 10, 0.5, 360, 96, '#f87171', '左右に切り返す二連撃。二撃目で弾き飛ばす'),
  tool('driver', 'ドライバー', 'thrust', 14, 8, 0.34, 400, 84, '#fbbf24', '素早く三度突く。会心が出やすい'),
  tool('shovel', 'スコップ', 'shot', 9, 12, 0.6, 420, 170, '#a8a29e', 'すくい上げた瓦礫をまとめて投げつける', { count: 3, tags: ['shot'] }),
  tool('cutter', 'ボルトカッター', 'slash', 17, 12, 0.52, 340, 104, '#94a3b8', '太い刃を左右から閉じ、挟み切る'),
  tool('hammer', 'スレッジハンマー', 'smash', 24, 16, 0.78, 300, 92, '#f59e0b', '振りかぶって叩きつけ、衝撃で弾き飛ばす'),
  tool('axe', '消防斧', 'shot', 12, 14, 0.7, 430, 190, '#ef4444', '回転する斧を投げる。戻るときにも当たる', { tags: ['noknock'] }),
  // 電動工具
  tool('drill', '電動ドリル', 'thrust', 14, 12, 0.42, 340, 86, '#a3e635', '踏み込みながら連続で穿つドリル', { tags: ['linger'] }),
  tool('saw', '電動丸ノコ', 'slash', 20, 14, 0.65, 330, 112, '#38bdf8', '回転刃で前方を連続で斬る'),
  tool('nailgun', '釘打ち機', 'shot', 11, 10, 0.38, 490, 340, '#e4e4e7', '高速の鉄釘を扇状に連射する', { count: 3, tags: ['shot'] }),
  tool('grinder', 'ディスクグラインダー', 'spin', 12, 11, 0.4, 330, 78, '#e879f9', '周囲を回転して削るグラインダー', { tags: ['linger'] }),
  tool('sander', 'ベルトサンダー', 'grind', 15, 13, 0.6, 310, 108, '#fdba74', '広いベルトで前方を削り続ける', { tags: ['linger'] }),
  tool('chainsaw', 'チェーンソー', 'grind', 18, 15, 0.7, 320, 100, '#f97316', '前方に刃を押し当てて削る', { tags: ['linger'] }),
  tool('riveter', 'リベッター', 'shot', 19, 13, 0.62, 520, 300, '#cbd5e1', '重い鋲を一直線に撃ち出す', { pierce: 2, tags: ['shot'] }),
  // 設備・特殊工具
  tool('welder', '溶接機', 'cone', 13, 12, 0.5, 420, 220, '#67e8f9', '扇状の火花で敵を怯ませる'),
  tool('sprayer', '冷却スプレー', 'cone', 12, 13, 0.58, 300, 200, '#7dd3fc', '前方に冷気を吹きつけ、敵の動きを鈍らせる', { element: 'ice', tags: ['linger'] }),
  tool('washer', '高圧洗浄機', 'beam', 22, 14, 0.65, 400, 210, '#60a5fa', '水の勢いで一直線上の敵を押し流す', { tags: ['linger'] }),
  tool('winch', 'ウインチ', 'shot', 25, 12, 0.7, 640, 280, '#d6a35c', 'フックを撃ち込み、掛かった敵を引き寄せる', { tags: ['noknock'] }),
  tool('burner', 'ガスバーナー', 'shot', 22, 18, 0.85, 280, 310, '#fb923c', '着弾時に周囲を爆破する火炎弾', { explosive: true, tags: ['shot'] }),
  tool('jack', '油圧ジャッキ', 'smash', 23, 16, 0.82, 280, 88, '#fb7185', '足元からピストンを突き上げ、敵を跳ね上げる'),
  tool('stunner', 'スタンガン', 'shot', 10, 12, 0.48, 460, 260, '#fde047', '電撃弾を撃ち、当たった敵を痺れさせる', { element: 'shock', tags: ['shot'] }),
  tool('magnet', '電磁マグネット', 'spin', 13, 14, 0.66, 300, 92, '#818cf8', '周囲の敵を引き寄せてから放電する', { element: 'shock', tags: ['noknock'] }),
  tool('coil', 'テスラコイル', 'beam', 24, 16, 0.75, 400, 230, '#c4b5fd', '敵から敵へ次々に飛び移る電撃', { element: 'shock' }),
  tool('turret', '自動タレット', 'deploy', 9, 24, 3, 460, 240, '#4ade80', '近くの敵を撃ち続ける砲台を置く', { tags: ['linger', 'shot'] }),
  tool('laser', 'レーザーカッター', 'beam', 32, 20, 0.95, 400, 280, '#f43f5e', '照射したまま横へ薙ぎ、触れた敵を焼く', { tags: ['linger'] }),
  tool('crane', '解体用鉄球', 'drop', 42, 24, 1.3, 400, 240, '#d4d4d8', '狙った先に巨大な鉄球を落として押し潰す'),
];

export const WEAPON_TEMPLATES = Object.fromEntries(LIST.map(t => [t.type, t])) as Record<WeaponType, WeaponTemplate>;

export const UNIQUE_PREFIXES = ['改造', '血染め', '鬼畜', '超高圧', '処刑用'];
