import type { Affix, AffixId, Element, Item, ModStacks, Weapon, WeaponTemplate } from '../types/index.ts';

const tint = (w: Weapon, el: Element) => { if (w.element === 'none') w.element = el; };

/** 工具に付くモディファイア。同じものが重なると効果が積み上がる。処理は game/ModSystem.ts */
export const AFFIX_POOL: Affix[] = [
  // 技の形
  { id: 'count', name: 'かず', value: 10, desc: '同時に出る攻撃が増える', apply: w => { w.count += 1; } },
  { id: 'burst', name: 'れんぞく', value: 10, desc: '同じ技を続けて出す', apply: w => { w.burst += 1; } },
  { id: 'pierce', name: '貫通', value: 4, need: 'shot', desc: '弾が敵を貫く', apply: w => { w.pierce += 2; } },
  { id: 'bounce', name: '跳弾', value: 3, need: 'shot', desc: '弾が壁で跳ね返る' },
  { id: 'homing', name: '追尾', value: 6, need: 'shot', desc: '弾が近くの敵を追う' },
  { id: 'reach', name: '射程', value: 3, desc: '技が遠くまで届く', apply: w => { w.range = Math.round(w.range * 1.18); } },
  { id: 'size', name: '拡大', value: 5, desc: '攻撃の範囲が広がる' },
  { id: 'linger', name: '持続', value: 6, need: 'linger', desc: '技が長く続く' },

  // 威力と回転
  { id: 'power', name: '強打', value: 7, desc: '攻撃力が上がる', apply: w => { w.atk = Math.round(w.atk * 1.32); } },
  { id: 'haste', name: '高速チャージ', value: 7, desc: '次の技までが短くなる', apply: w => { w.cd = Math.max(0.18, +(w.cd * 0.72).toFixed(2)); } },
  { id: 'thrift', name: '省力', value: 4, desc: '消費STが減る', apply: w => { w.mpCost = Math.max(2, Math.round(w.mpCost * 0.8)); } },
  { id: 'crit', name: '会心', value: 5, desc: 'ときどき大ダメージ', apply: w => { w.crit = Math.min(0.9, w.crit + 0.18); } },
  { id: 'slayHuman', name: '対人特効', value: 3, desc: '作業員型の敵に強い' },
  { id: 'slayMachine', name: '対機械特効', value: 4, desc: '機械型の敵に強い' },
  { id: 'slayArmor', name: '対重装特効', value: 4, desc: '重装型の敵に強い' },
  { id: 'slayBoss', name: 'ボス特効', value: 6, desc: 'ボスに強い' },

  // 命中時
  { id: 'knock', name: 'ノックバック', value: 2, avoid: 'noknock', desc: '敵を大きく吹き飛ばす', apply: w => { w.knock += 0.7; } },
  { id: 'stun', name: 'スタン', value: 5, desc: '敵をしばらく止める', apply: w => { w.stun += 0.55; } },
  { id: 'burn', name: '炎上', value: 4, desc: '敵を燃やす', apply: w => { w.burn += 2.4; tint(w, 'fire'); } },
  { id: 'chill', name: '冷気', value: 3, desc: '敵の動きを鈍らせる', apply: w => { w.chill += 2.2; tint(w, 'ice'); } },
  { id: 'shock', name: '感電', value: 7, desc: '敵を長く痺れさせる', apply: w => { w.shock += 0.7; tint(w, 'shock'); } },
  { id: 'poison', name: '毒', value: 5, desc: '敵を毒にする', apply: w => { w.poison += 3.2; tint(w, 'poison'); } },
  { id: 'confuse', name: '混乱', value: 5, desc: 'ときどき敵が同士討ちする' },
  { id: 'sunder', name: '装甲破壊', value: 6, desc: '当てた敵が受けるダメージが増える' },
  { id: 'execute', name: '即死', value: 9, desc: 'まれに敵を一撃で倒す。ボスには効かない' },
  { id: 'leech', name: '吸血', value: 8, desc: '与えたダメージでHPが戻る', apply: w => { w.leech += 0.08; } },
  { id: 'drain', name: 'ST吸収', value: 6, desc: '当てるとSTが戻る' },

  // 追加攻撃
  { id: 'blast', name: '爆破', value: 6, desc: '当てた敵の周りが爆発する', apply: w => { w.blast += 1; } },
  { id: 'pillar', name: '火柱', value: 5, desc: '技の終わりに火柱が立つ' },
  { id: 'wave', name: '衝撃波', value: 5, desc: '技の終わりに衝撃波が広がる' },
  { id: 'chain', name: '放電', value: 6, desc: '当てた敵から近くの敵へ電撃が走る' },

  // 装備中。種類が多いので、価値を少し高めにして出すぎないようにする
  { id: 'vitality', name: '体力強化', value: 6, passive: true, desc: '装備中、最大HPが増える' },
  { id: 'stamina', name: '持久力', value: 4, passive: true, desc: '装備中、最大STが増える' },
  { id: 'regen', name: '自動修復', value: 7, passive: true, desc: '装備中、HPが少しずつ戻る' },
  { id: 'recharge', name: '息継ぎ', value: 6, passive: true, desc: '装備中、STの回復が速くなる' },
  { id: 'guard', name: '防護', value: 6, passive: true, desc: '装備中、受けるダメージが減る' },
  { id: 'evade', name: '回避', value: 7, passive: true, desc: '装備中、ときどき攻撃をかわす' },
  { id: 'swift', name: '軽快', value: 6, passive: true, desc: '装備中、移動が速くなる' },
  { id: 'thorns', name: '反射', value: 5, passive: true, desc: '装備中、受けたダメージを相手に返す' },
  { id: 'retort', name: '反撃放電', value: 5, passive: true, desc: '装備中、被弾すると周りに放電することがある' },
  { id: 'ward', name: '異常耐性', value: 4, passive: true, desc: '装備中、状態異常が早く治る' },
  { id: 'buddy', name: '相棒強化', value: 5, passive: true, desc: '装備中、ペットの攻撃が強くなる' },
];

export const AFFIXES = Object.fromEntries(AFFIX_POOL.map(a => [a.id, a])) as Record<AffixId, Affix>;

/** これ以上の価値を「強力」として扱う */
export const STRONG_VALUE = 7;

export const affixLabel = (a: Affix, n: number) => `${a.name}+${n}`;

export function affixFits(a: Affix, tpl: WeaponTemplate) {
  const tags = tpl.tags ?? [];
  return (!a.need || tags.includes(a.need)) && (!a.avoid || !tags.includes(a.avoid));
}

/** 抽選の重み。価値が高いほど小さく、重なるほどさらに小さい */
export function affixWeight(a: Affix, have: ModStacks) {
  const n = have[a.id] ?? 0;
  const strong = a.value >= STRONG_VALUE;
  if (n >= (strong ? 3 : 5)) return 0;
  let w = 100 * Math.pow(0.84, a.value);
  if (n > 0) {
    // 候補が多いので、控えめなものほど重なりやすくする。価値2で約6倍、価値6で約2倍、価値10で0.4倍
    w *= strong ? Math.pow(Math.max(0.4, 1.6 - a.value * 0.12), n) : (8 - a.value) * Math.pow(0.6, n - 1);
  }
  if (strong) {
    // 強力なものどうしも重なりにくくする
    for (const id in have) {
      const o = AFFIXES[id as AffixId];
      if (o !== a && o.value >= STRONG_VALUE) w *= Math.pow(0.6, have[o.id]!);
    }
  }
  return w;
}

export function applyAffix(w: Weapon, id: AffixId, n = 1) {
  const a = AFFIXES[id];
  w.mods ??= {};
  w.mods[id] = (w.mods[id] ?? 0) + n;
  for (let i = 0; i < n; i++) a.apply?.(w);
}

/** mods の中身から表示用の名前を作る */
export const modLabels = (mods: ModStacks) =>
  (Object.keys(mods) as AffixId[]).filter(id => AFFIXES[id]).map(id => affixLabel(AFFIXES[id], mods[id]!));

export const modCount = (mods: ModStacks) => (Object.keys(mods) as AffixId[]).reduce((s, id) => s + mods[id]!, 0);

/** 表示色。価値が高いほど目立つ */
export const affixColor = (a: Affix) => (a.value >= 9 ? '#fb7185' : a.value >= STRONG_VALUE ? '#fbbf24' : a.passive ? '#7dd3fc' : '#bef264');

/** 表示用。説明の付かない名前（固有ユニークの固定効果など）も並べる */
export function affixRows(item: Item) {
  if (item.category !== 'weapon') return [];
  return item.affixes.map(label => {
    const a = AFFIX_POOL.find(o => o.name === label.replace(/\+\d+$/, ''));
    return { label, color: a ? affixColor(a) : '#fde047', desc: a?.desc ?? '' };
  });
}

export const modValue = (mods: ModStacks) =>
  (Object.keys(mods) as AffixId[]).reduce((s, id) => s + (AFFIXES[id]?.value ?? 0) * mods[id]!, 0);

/**
 * 抽選枠の数ごとの出やすさ。3枠以上は階層に関係なく固定で、枠が増えるほど出にくい。
 * 0〜2枠だけ、深い階ほど少しずつ上へ寄る。
 */
export const HIGH_SLOT_RATES: [number, number][] = [[5, 0.002], [4, 0.006], [3, 0.02]];

export function slotRates(floor: number): number[] {
  const high = HIGH_SLOT_RATES.reduce((s, [, r]) => s + r, 0);
  const k = Math.min(1, Math.max(0, floor - 1) / 30);
  const two = 0.05 + 0.05 * k;
  const zero = 0.55 - 0.15 * k;
  return [zero, 1 - high - two - zero, two, ...HIGH_SLOT_RATES.map(([, r]) => r).reverse()];
}

/** ボス報酬や自販機の「ユニーク」枠の内訳 */
export const UNIQUE_SLOT_RATES: [number, number][] = [[5, 0.02], [4, 0.06], [3, 0.2]];
