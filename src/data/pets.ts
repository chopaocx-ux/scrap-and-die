import type { PetDef } from '../types/index.ts';

export const PET_GACHA_COST = 50;
/** ペットが与える最終ダメージの倍率 */
export const PET_DAMAGE = 0.5;
/** どの工具でも同じ攻撃間隔。全工具の平均（約0.72秒）より少し遅い */
export const PET_COOLDOWN = 0.9;
export const PET_SPEED = 230;

/** 違いは見た目だけ。weight はガチャの重み。絵は petArt.ts */
export const PET_CATALOG: PetDef[] = [
  { id: 'hound', name: 'スクラップハウンド', icon: 'pet:hound', rarity: 'common', weight: 40, desc: '廃材をつなぎ合わせた鉄の番犬' },
  { id: 'canbird', name: '空き缶ペンギン', icon: 'pet:canbird', rarity: 'common', weight: 36, desc: '空き缶の胴体でよちよち歩く' },
  { id: 'boltbunny', name: 'ボルトラビット', icon: 'pet:boltbunny', rarity: 'common', weight: 36, desc: '長いボルトの耳が自慢' },
  { id: 'drone', name: '溶接ドローン', icon: 'pet:drone', rarity: 'rare', weight: 24, float: true, desc: 'ふわふわ浮かんでついてくる小型機' },
  { id: 'vacbot', name: '回収ルンバ改', icon: 'pet:vacbot', rarity: 'rare', weight: 24, desc: '床をすべるように走る掃除ロボ' },
  { id: 'bulbghost', name: '電球オバケ', icon: 'pet:bulbghost', rarity: 'rare', weight: 20, float: true, desc: '切れかけの電球に宿ったオバケ' },
  { id: 'frogbot', name: 'ナットガエル', icon: 'pet:frogbot', rarity: 'rare', weight: 20, desc: '六角ナットの目をしたカエル' },
  { id: 'sawcat', name: 'マルノコキャット', icon: 'pet:sawcat', rarity: 'unique', weight: 10, desc: 'しっぽの先で丸ノコが回る猫' },
  { id: 'minitrain', name: 'ちび機関車', icon: 'pet:minitrain', rarity: 'unique', weight: 8, desc: '線路がなくても走る小さな機関車' },
  { id: 'goldgear', name: '黄金ギア', icon: 'pet:goldgear', rarity: 'legend', weight: 3, float: true, desc: 'めったに出ない、金色に輝く歯車' },
];

export const getPetDef = (id: string) => PET_CATALOG.find(p => p.id === id) || PET_CATALOG[0];
