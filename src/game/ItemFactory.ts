import { CANS } from '../data/cans.ts';
import { LEGENDARY_WEAPONS } from '../data/legendaries.ts';
import { AFFIX_POOL, UNIQUE_PREFIXES, WEAPON_TEMPLATES } from '../data/weapons.ts';
import type { Can, CanType, Element, Item, Rarity, Weapon, WeaponType } from '../types/index.ts';
import { randInt } from './constants.ts';

function blankMods() {
  return {
    element: 'none' as Element,
    knock: 1,
    stun: 0,
    burn: 0,
    chill: 0,
    shock: 0,
    poison: 0,
    leech: 0,
    crit: 0,
    blast: 0,
  };
}

export const ItemFactory = {
  nextId: 1,

  createLegendary(floor = 5): Weapon {
    const tpl = LEGENDARY_WEAPONS[randInt(0, LEGENDARY_WEAPONS.length - 1)];
    const scale = 1 + Math.max(0, floor - 1) * 0.18;
    const w: Weapon = {
      id: this.nextId++,
      category: 'weapon',
      type: tpl.type,
      icon: tpl.icon,
      rarity: 'legend',
      isTrueUnique: true,
      atk: Math.round(tpl.baseAtk * scale),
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
      burst: tpl.burst || 1,
      style: tpl.style,
      ...blankMods(),
      element: tpl.element || 'none',
      affixes: [...tpl.affixes],
      desc: tpl.desc,
      name: tpl.name,
    };
    return w;
  },

  createWeapon(floor = 1, forceType: WeaponType | null = null, forceRarity: Rarity | null = null): Weapon {
    if (forceRarity === 'legend') return this.createLegendary(floor);

    const types = Object.keys(WEAPON_TEMPLATES) as WeaponType[];
    const tKey = forceType || types[randInt(0, types.length - 1)];
    const tpl = WEAPON_TEMPLATES[tKey];

    let rarity = forceRarity;
    if (!rarity) {
      const r = Math.random();
      if (r < 0.015 + floor * 0.004) return this.createLegendary(floor);
      if (r < 0.14 + floor * 0.025) rarity = 'unique';
      else if (r < 0.48 + floor * 0.03) rarity = 'rare';
      else rarity = 'common';
    }

    const scale = 1 + Math.max(0, floor - 1) * 0.22;
    const mult = rarity === 'unique' ? 1.42 : rarity === 'rare' ? 1.18 : 1.0;
    const plus = floor > 1 ? randInt(0, floor) : 0;

    const w: Weapon = {
      id: this.nextId++,
      category: 'weapon',
      type: tpl.type,
      icon: tpl.icon,
      rarity,
      atk: Math.round(tpl.baseAtk * scale * mult) + plus * 2,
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
      ...blankMods(),
      element: tpl.element || 'none',
      affixes: [],
      desc: tpl.desc,
      name: tpl.baseName,
    };

    const affixCount = rarity === 'unique' ? 2 : rarity === 'rare' ? 1 : 0;
    const pool = [...AFFIX_POOL];
    for (let i = 0; i < affixCount && pool.length > 0; i++) {
      const idx = randInt(0, pool.length - 1);
      const af = pool.splice(idx, 1)[0];
      af.apply(w);
      w.affixes.push(af.name);
    }

    const prefix = rarity === 'unique' ? UNIQUE_PREFIXES[randInt(0, UNIQUE_PREFIXES.length - 1)] : '';
    w.name = `${prefix}${tpl.baseName}${plus > 0 ? `+${plus}` : ''}`;
    return w;
  },

  createFood(floor = 1, forceKind: CanType | null = null): Can {
    const kinds = Object.keys(CANS) as CanType[];
    const type = forceKind || kinds[randInt(0, kinds.length - 1)];
    const { healBase, healPerFloor, affixes, ...spec } = CANS[type];
    return {
      id: this.nextId++,
      category: 'consumable',
      type,
      icon: '🥫',
      ...spec,
      affixes: [...affixes],
      heal: healBase + floor * healPerFloor,
    };
  },

  /** 自販機の買取額。攻撃力などの数値は使わず、種類とレア度だけで決める */
  sellPrice(item: Item) {
    if (item.category === 'consumable') return item.type === 'canned' ? 6 : 8;
    const base = item.rarity === 'legend' ? 48 : item.rarity === 'unique' ? 22 : item.rarity === 'rare' ? 12 : 7;
    return base + item.affixes.length * 3;
  },
};
