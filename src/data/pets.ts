import type { PetDef } from '../types/index.ts';

export const PET_GACHA_COST = 50;

/** weight はガチャの重み */
export const PET_CATALOG: PetDef[] = [
  {
    id: 'hound',
    name: 'スクラップハウンド',
    icon: '🐶',
    rarity: 'common',
    weight: 40,
    role: 'melee',
    speed: 205,
    atk: 11,
    cd: 0.55,
    desc: '敵へ素早く噛みつきノックバックさせる鉄の番犬',
  },
  {
    id: 'drone',
    name: '溶接ドローン',
    icon: '🛸',
    rarity: 'rare',
    weight: 28,
    role: 'ranged',
    speed: 195,
    atk: 13,
    cd: 0.95,
    desc: '周囲を浮遊しながら敵へ溶接スパーク弾を射撃する',
  },
  {
    id: 'vacbot',
    name: '回収ルンバ改',
    icon: '🤖',
    rarity: 'rare',
    weight: 22,
    role: 'support',
    speed: 185,
    atk: 8,
    cd: 3.4,
    desc: '広範囲のSCコインを自動吸引し、定期的にHPを回復する',
  },
  {
    id: 'sawcat',
    name: 'マルノコキャット',
    icon: '🐱',
    rarity: 'unique',
    weight: 10,
    role: 'spin',
    speed: 225,
    atk: 18,
    cd: 0.72,
    desc: '敵の懐へ飛び込み周囲を丸ノコでまとめて切り裂く',
  },
];

export const getPetDef = (id: string) => PET_CATALOG.find(p => p.id === id) || PET_CATALOG[0];
