import type { Affix, WeaponTemplate, WeaponType } from '../types/index.ts';

export const WEAPON_TEMPLATES: Record<WeaponType, WeaponTemplate> = {
  wrench: {
    type: 'wrench',
    baseName: 'モンキーレンチ',
    icon: '🔧',
    baseAtk: 16,
    mpCost: 11,
    cd: 0.45,
    speed: 370,
    range: 260,
    color: '#facc15',
    pierce: 1,
    desc: '鉄の衝撃波を放つ近〜中距離工具',
  },
  burner: {
    type: 'burner',
    baseName: 'ガスバーナー',
    icon: '🔥',
    baseAtk: 22,
    mpCost: 18,
    cd: 0.85,
    speed: 280,
    range: 310,
    color: '#fb923c',
    explosive: true,
    desc: '着弾時に周囲を爆破する火炎弾',
  },
  saw: {
    type: 'saw',
    baseName: '電動丸ノコ',
    icon: '⚙️',
    baseAtk: 20,
    mpCost: 14,
    cd: 0.65,
    speed: 330,
    range: 280,
    color: '#38bdf8',
    boomerang: true,
    pierce: 2,
    desc: '高速回転して敵を切り裂き戻る刃',
  },
  nailgun: {
    type: 'nailgun',
    baseName: '釘打ち機',
    icon: '🔫',
    baseAtk: 11,
    mpCost: 10,
    cd: 0.38,
    speed: 490,
    range: 340,
    color: '#e4e4e7',
    count: 3,
    desc: '高速の鉄釘を扇状に連射する',
  },
};

export const AFFIX_POOL: Affix[] = [
  { name: 'かず+1', apply: w => { w.count += 1; } },
  { name: 'れんぞく+1', apply: w => { w.burst += 1; } },
  { name: '貫通', apply: w => { w.pierce += 2; } },
  { name: '高速チャージ', apply: w => { w.cd = Math.max(0.18, +(w.cd * 0.72).toFixed(2)); } },
  { name: '強打', apply: w => { w.atk = Math.round(w.atk * 1.32); } },
];

export const UNIQUE_PREFIXES = ['改造', '血染め', '鬼畜', '超高圧', '処刑用'];
