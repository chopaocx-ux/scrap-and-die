import type { CanSpec, CanType } from '../types/index.ts';

/** 食べたときの効果は InventoryDnD.tryUseItem、投げたときの効果は CombatSystem.resolveThrownImpact */
export const CANS: Record<CanType, CanSpec> = {
  canned: {
    name: 'シチュー缶',
    rarity: 'common',
    shortTag: '回復',
    tagColor: '#34d399',
    healBase: 42,
    healPerFloor: 12,
    affixes: ['食:HP大幅回復'],
    desc: 'HPを大きく回復する、現場の定番缶詰。投げても硬い。',
  },
  energy: {
    name: 'シビレエナジー缶',
    rarity: 'rare',
    shortTag: '感電',
    tagColor: '#38bdf8',
    healBase: 15,
    healPerFloor: 4,
    affixes: ['飲:速度&ST急回復', '投:周囲感電スタン'],
    desc: '飲むと8秒間、足が速くなりSTが急回復。投げると周囲を感電させる。',
  },
  ramen: {
    name: '激辛チリ缶',
    rarity: 'rare',
    shortTag: '爆辛',
    tagColor: '#fb923c',
    healBase: 25,
    healPerFloor: 6,
    affixes: ['食:8秒攻撃力UP', '投:激辛大爆発'],
    desc: '食べるとHPが少し回復し、攻撃力が上がる。投げると激辛スープが大爆発。',
  },
};
