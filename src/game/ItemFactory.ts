import { AFFIXES, AFFIX_POOL, HIGH_SLOT_RATES, UNIQUE_SLOT_RATES, affixFits, affixWeight, applyAffix, modLabels, modValue, slotRates } from '../data/affixes.ts';
import { CANS, canDrops, canIcon } from '../data/cans.ts';
import { floorDrops, legendRate, type DropTable } from '../data/drops.ts';
import { LEGENDARY_WEAPONS } from '../data/legendaries.ts';
import { UNIQUE_PREFIXES, WEAPON_TEMPLATES } from '../data/weapons.ts';
import type { AffixId, Can, CanType, Element, Item, Rarity, Weapon, WeaponSpec, WeaponType } from '../types/index.ts';
import { randInt } from './constants.ts';

function weighted<T>(list: [T, number][]): T {
  let r = Math.random() * list.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of list) {
    r -= w;
    if (r < 0) return v;
  }
  return list[list.length - 1][0];
}

/** 3枠以上は固定の確率で先に引く */
function highSlots(rates: [number, number][]) {
  let r = Math.random();
  for (const [n, p] of rates) {
    if (r < p) return n;
    r -= p;
  }
  return 0;
}

function rollSlots(floor: number, rarity: Rarity | null) {
  if (rarity === 'common') return 0;
  if (rarity === 'rare') return 1;
  if (rarity === 'unique') return highSlots(UNIQUE_SLOT_RATES) || 2;
  return highSlots(HIGH_SLOT_RATES) || weighted(slotRates(floor).slice(0, 3).map((p, n): [number, number] => [n, p]));
}

function baseWeapon(id: number, tpl: WeaponSpec, rarity: Rarity, atk: number, name: string): Weapon {
  return {
    id,
    category: 'weapon',
    type: tpl.type,
    icon: tpl.icon,
    rarity,
    atk,
    mpCost: tpl.mpCost,
    cd: tpl.cd,
    cdLeft: 0,
    speed: tpl.speed,
    range: tpl.range,
    color: tpl.color,
    pierce: tpl.pierce || 0,
    explosive: !!tpl.explosive,
    boomerang: !!tpl.boomerang,
    count: tpl.count || 1,
    burst: 1,
    style: tpl.style,
    element: (tpl.element || 'none') as Element,
    knock: 1,
    stun: 0,
    burn: 0,
    chill: 0,
    shock: 0,
    poison: 0,
    leech: 0,
    crit: 0,
    blast: 0,
    mods: {},
    affixes: [],
    desc: tpl.desc,
    name,
  };
}

export const ItemFactory = {
  nextId: 1,

  /** table を渡すと、その中の工具種の固有ユニークから選ぶ */
  createLegendary(floor = 5, table?: DropTable): Weapon {
    const fit = table ? LEGENDARY_WEAPONS.filter(l => table.some(([t]) => t === l.type)) : [];
    const list = fit.length ? fit : LEGENDARY_WEAPONS;
    const tpl = list[randInt(0, list.length - 1)];
    const scale = 1 + Math.max(0, floor - 1) * 0.18;
    const w = baseWeapon(this.nextId++, tpl, 'legend', Math.round(tpl.baseAtk * scale), tpl.name);
    w.isTrueUnique = true;
    w.burst = tpl.burst || 1;
    w.affixes = [...tpl.affixes];
    for (const [id, n] of Object.entries(tpl.mods ?? {})) applyAffix(w, id as AffixId, n);
    return w;
  },

  /** 価値に応じた重みで1枠ずつ引く。同じものも重なる */
  rollAffixes(w: Weapon, slots: number) {
    const tpl = WEAPON_TEMPLATES[w.type];
    const pool = AFFIX_POOL.filter(a => affixFits(a, tpl));
    w.mods ??= {};
    for (let i = 0; i < slots; i++) {
      const list = pool.map((a): [AffixId, number] => [a.id, affixWeight(a, w.mods!)]).filter(([, v]) => v > 0);
      if (!list.length) break;
      applyAffix(w, weighted(list));
    }
    w.affixes = modLabels(w.mods);
    return w;
  },

  /** 工具種を指定しなければ table（省略時はその階の敵）から選ぶ */
  createWeapon(floor = 1, forceType: WeaponType | null = null, forceRarity: Rarity | null = null, table?: DropTable): Weapon {
    const drops = table ?? floorDrops(floor);
    if (forceRarity === 'legend') return this.createLegendary(floor, drops);
    if (!forceRarity && Math.random() < legendRate(floor)) return this.createLegendary(floor, drops);

    const tpl = WEAPON_TEMPLATES[forceType || weighted(drops)];
    const slots = rollSlots(floor, forceRarity);
    const rarity: Rarity = slots >= 2 ? 'unique' : slots === 1 ? 'rare' : 'common';

    const scale = 1 + Math.max(0, floor - 1) * 0.22;
    const mult = rarity === 'unique' ? 1.42 : rarity === 'rare' ? 1.18 : 1.0;
    const plus = floor > 1 ? randInt(0, floor) : 0;
    const prefix = rarity === 'unique' ? UNIQUE_PREFIXES[randInt(0, UNIQUE_PREFIXES.length - 1)] : '';

    const w = baseWeapon(this.nextId++, tpl, rarity, Math.round(tpl.baseAtk * scale * mult) + plus * 2, `${prefix}${tpl.baseName}${plus > 0 ? `+${plus}` : ''}`);
    return this.rollAffixes(w, slots);
  },

  /** 古いセーブの工具を今の形にそろえる。効果は保存済みの数値をそのまま使う */
  migrate(w: Weapon): Weapon {
    const tpl = WEAPON_TEMPLATES[w.type];
    if (!tpl) return w;
    w.icon = tpl.icon;
    w.style = tpl.style;
    if (w.isTrueUnique) {
      const spec = LEGENDARY_WEAPONS.find(l => l.name === w.name);
      if (spec && !w.mods) {
        w.mods = {};
        w.affixes = [...spec.affixes];
        for (const [id, n] of Object.entries(spec.mods ?? {})) applyAffix(w, id as AffixId, n);
      }
      return w;
    }
    w.desc = tpl.desc;
    if (!w.mods) {
      w.mods = {};
      for (const label of w.affixes) {
        const a = AFFIX_POOL.find(o => o.name === label.replace(/\+1?$/, ''));
        if (a) w.mods[a.id] = (w.mods[a.id] ?? 0) + 1;
      }
    } else {
      for (const id of Object.keys(w.mods) as AffixId[]) if (!AFFIXES[id]) delete w.mods[id];
    }
    w.affixes = modLabels(w.mods);
    return w;
  },

  createFood(floor = 1, forceKind: CanType | null = null): Can {
    const type = forceKind || weighted(canDrops(floor));
    const { name, rarity, desc, affixes, heal } = CANS[type];
    return { id: this.nextId++, category: 'consumable', type, icon: canIcon(type), name, rarity, desc, affixes: [...affixes], heal };
  },

  /** 古いセーブの缶詰を今の絵と回復量にそろえる */
  migrateCan(c: Can): Can | null {
    return Object.hasOwn(CANS, c.type) ? { ...this.createFood(1, c.type), id: c.id } : null;
  },

  /** 自販機の買取額。攻撃力などの数値は使わず、レア度とモディファイアの価値で決める */
  sellPrice(item: Item) {
    if (item.category === 'consumable') return CANS[item.type]?.sell ?? 6;
    const base = item.rarity === 'legend' ? 48 : item.rarity === 'unique' ? 22 : item.rarity === 'rare' ? 12 : 7;
    if (item.rarity === 'legend' || !item.mods) return base + item.affixes.length * 3;
    return base + Math.round(modValue(item.mods) * 0.6);
  },
};
