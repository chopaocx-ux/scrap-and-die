import type { CanSpec, CanType } from '../types/index.ts';

/** 食べたときの効果は InventoryDnD.tryUseItem、投げたときの効果は CombatSystem.resolveThrownImpact。絵は canArt.ts */
export const CANS: Record<CanType, CanSpec> = {
  soup: {
    name: 'コーンスープ缶',
    rarity: 'common',
    heal: 0.25,
    healOnly: true,
    sell: 4,
    affixes: ['飲:HP25%回復'],
    desc: '最大HPの25%を回復する小ぶりの缶。投げても硬い。',
  },
  // 古いセーブの回復缶はこの種類を引き継ぐ
  canned: {
    name: 'シチュー缶',
    rarity: 'common',
    heal: 0.5,
    healOnly: true,
    sell: 6,
    affixes: ['食:HP50%回復'],
    desc: '最大HPの50%を回復する、現場の定番缶詰。投げても硬い。',
  },
  yakiniku: {
    name: '特上焼肉缶',
    rarity: 'rare',
    heal: 0.75,
    healOnly: true,
    sell: 12,
    affixes: ['食:HP75%回復'],
    desc: '最大HPの75%を回復する大ぶりの缶。なかなか見つからない。',
  },
  energy: {
    name: 'シビレエナジー缶',
    rarity: 'rare',
    heal: 0.1,
    sell: 8,
    affixes: ['飲:速度&ST急回復', '投:周囲感電スタン'],
    desc: '飲むと8秒間、足が速くなりSTが急回復。投げると周囲を感電させる。',
  },
  ramen: {
    name: '激辛チリ缶',
    rarity: 'rare',
    heal: 0.15,
    sell: 8,
    affixes: ['食:8秒攻撃力UP', '投:激辛大爆発'],
    desc: '食べるとHPが少し回復し、攻撃力が上がる。投げると激辛スープが大爆発。',
  },
  freeze: {
    name: '冷凍みかん缶',
    rarity: 'rare',
    heal: 0.1,
    sell: 8,
    affixes: ['食:周囲を冷やす', '投:凍結衝撃'],
    desc: '食べると周囲の敵が鈍る。投げると着弾点を凍らせる。',
  },
  rust: {
    name: '防錆スプレー缶',
    rarity: 'rare',
    heal: 0.1,
    sell: 8,
    affixes: ['吹:毒を防ぐ', '投:錆びガス'],
    desc: '吹きかけると少しの間、毒を受けにくい。投げると錆びたガスが広がる。',
  },
};

/** 床に落ちる缶詰の出やすさ。回復缶は合わせて3割ほどで、深い階ほど大きい缶が増える */
export function canDrops(floor: number): [CanType, number][] {
  const k = Math.min(1, Math.max(0, floor - 1) / 30);
  return [
    ['soup', 2.2 - k * 1.2],
    ['canned', 1.2 + k * 0.5],
    ['yakiniku', 0.3 + k * 0.7],
    ['energy', 2], ['ramen', 2], ['freeze', 2], ['rust', 2],
  ];
}

export const canIcon = (type: CanType) => `can:${type}`;
