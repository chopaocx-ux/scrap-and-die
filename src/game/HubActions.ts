import { bossForFloor } from '../data/bosses.ts';
import { CHEST_RATES, DROPS, DROP_RATES } from '../data/drops.ts';
import { HUB_RESIDENTS } from '../data/hub.ts';
import { PET_CATALOG, PET_GACHA_COST, getPetDef } from '../data/pets.ts';
import { WEAPON_TEMPLATES } from '../data/weapons.ts';
import { useGameStore, type ChestView } from '../store/useGameStore.ts';
import type { Chest, HubFacility, Item, ItemDrop, SlotSource, WeaponType } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { noteItem } from './Codex.ts';
import { CombatSystem } from './CombatSystem.ts';
import { PICKUP_RANGE, clamp, dist } from './constants.ts';
import { EntitySystem } from './EntitySystem.ts';
import { buyHubFood } from './HubSecret.ts';
import { ItemFactory } from './ItemFactory.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** 工具箱の空きへ入れる。満杯なら足元へ落とす */
function storeOrDrop(item: Item) {
  noteItem(item);
  const empty = state.bag.findIndex(s => !s);
  if (empty >= 0) {
    state.bag[empty] = item;
    UISystem.toast(`${item.name}を工具箱に入れた`, 'text-lime-300');
  } else {
    EntitySystem.spawnDrop(state.player.x, state.player.y + 18, 'item', item);
    UISystem.toast('工具箱がいっぱいなので足元に置いた', 'text-amber-300');
  }
}

function pickUp(drop: ItemDrop) {
  const empty = state.bag.findIndex(s => !s);
  if (empty < 0) {
    AudioSystem.play('uiError');
    UISystem.toast('工具箱がいっぱいです', 'text-amber-300');
    return;
  }
  state.drops.splice(state.drops.indexOf(drop), 1);
  state.bag[empty] = drop.item;
  noteItem(drop.item);
  AudioSystem.play('pickup');
  UISystem.renderInventory();
}

/** 施設を使ったときの動作。使えない施設は null */
export function facilityAction(f: HubFacility): { label: string; run: () => void } | null {
  switch (f.type) {
    case 'vending': return { label: f.half ? '工具店' : '自販機', run: () => UISystem.openModal('shop') };
    case 'petStation': return { label: 'ペット', run: () => UISystem.openModal('pet') };
    case 'testGate': return { label: 'テスト', run: () => UISystem.openFloorModal(-1) };
    case 'rack': return { label: '工具棚', run: () => UISystem.openModal('rack') };
    case 'codex': return { label: '図鑑', run: () => UISystem.openModal('codex') };
    case 'yakitori': return { label: '買う', run: () => buyHubFood('yakitori') };
    case 'oden': return { label: '買う', run: () => buyHubFood('oden') };
    case 'locker': return {
      label: 'ロッカー',
      run: () => {
        state.storagePick = null;
        UISystem.renderInventory();
        UISystem.openModal('storage');
      },
    };
    case 'resident': return {
      label: '話す',
      run: () => {
        const r = HUB_RESIDENTS[f.who ?? 0];
        const n = f.talks ?? 0;
        f.talks = n + 1;
        AudioSystem.play('uiClick');
        UISystem.toast(`${r.name}「${r.lines[n % r.lines.length]}」`, 'text-gray-100');
      },
    };
    default: return null;
  }
}

/** 施設までの距離。店先は間口のどこからでも使える */
export function facilityDist(f: HubFacility, x: number, y: number) {
  const slack = f.half ? Math.max(0, f.half - 24) : 0;
  return dist(x, y, clamp(x, f.x - slack, f.x + slack), f.y);
}

/** 押した位置が施設の上か */
export function facilityHit(f: HubFacility, x: number, y: number) {
  if (f.half) return Math.abs(x - f.x) < f.half && y > f.y - 112 && y < f.y + 20;
  return dist(x, y, f.x, f.y) < (f.type === 'resident' ? 20 : 28);
}

/** いま使える一番近い施設 */
export function nearestFacility() {
  const p = state.player;
  let best: HubFacility | null = null;
  let bd = Infinity;
  for (const f of state.hubFacilities) {
    if (f.type === 'campfire') continue;
    const d = facilityDist(f, p.x, p.y);
    if (d < (f.type === 'resident' ? 48 : 75) && d < bd) { bd = d; best = f; }
  }
  return best;
}

/** プレイヤーの近くで実行できる操作。withPickup はタッチ用の「拾う」ボタン */
export function getInteraction(withPickup = false): { label: string; run: () => void } | null {
  const p = state.player;
  if (state.mode !== 'play' || state.modalOpen) return null;

  const chest = state.chests.find(c => !c.opened && dist(p.x, p.y, c.x, c.y) < 70 && Pathfinding.isTileExplored(c.x, c.y));
  if (chest) return { label: '開ける', run: () => openChestGacha(chest) };

  const near = nearestFacility();
  if (near) return facilityAction(near);

  if (withPickup) {
    let nearest: ItemDrop | null = null;
    let best = PICKUP_RANGE;
    for (const d of state.drops) {
      const dd = dist(p.x, p.y, d.x, d.y);
      if (d.kind === 'item' && dd <= best && Pathfinding.isTileExplored(d.x, d.y)) {
        best = dd;
        nearest = d;
      }
    }
    if (nearest) {
      const drop = nearest;
      return { label: '拾う', run: () => pickUp(drop) };
    }
  }
  return null;
}

// ── 保管ロッカー ──

const atStorage = () => state.modalOpen === 'storage' && state.floor === 0;

/** 手持ちならロッカーへ、ロッカーなら工具箱（満杯ならホットバー）へ移す */
export function transferStorage(source: SlotSource, index: number) {
  if (!atStorage()) return;
  const list = state[source];
  const item = list[index];
  if (!item) return;
  const out = source === 'storage';
  const to = (out ? ['bag', 'hotbar'] as const : ['storage'] as const).find(k => state[k].includes(null));
  if (!to) {
    AudioSystem.play('uiError');
    UISystem.toast(out ? '持ち物がいっぱいです' : '保管ロッカーがいっぱいです', 'text-amber-300');
    return;
  }
  const free = state[to].indexOf(null);
  state[to][free] = item;
  list[index] = null;
  state.storagePick = { source: to, index: free };
  AudioSystem.play('equip');
  UISystem.hideTooltip();
  UISystem.renderInventory();
}

export function storeAllFromBag() {
  if (!atStorage()) return;
  let moved = 0;
  state.bag.forEach((item, i) => {
    const free = state.storage.indexOf(null);
    if (!item || free < 0) return;
    state.storage[free] = item;
    state.bag[i] = null;
    moved++;
  });
  if (moved) {
    state.storagePick = null;
    AudioSystem.play('equip');
    UISystem.renderInventory();
  }
  if (state.bag.some(Boolean)) {
    AudioSystem.play('uiError');
    UISystem.toast('保管ロッカーがいっぱいです', 'text-amber-300');
  }
}

const RARITY_ORDER = { legend: 0, unique: 1, rare: 2, common: 3 };

/** 工具を先に、レア度の高い順に並べて詰める */
export function sortStorage() {
  if (!atStorage()) return;
  const items = state.storage.filter((it): it is Item => !!it).sort((a, b) =>
    Number(a.category !== 'weapon') - Number(b.category !== 'weapon')
    || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]
    || ItemFactory.sellPrice(b) - ItemFactory.sellPrice(a));
  state.storage = state.storage.map((_, i) => items[i] ?? null);
  state.storagePick = null;
  AudioSystem.play('equip');
  UISystem.renderInventory();
}

export function equipTestWeapon(type: WeaponType, slots = 0, toPet = false) {
  if (!WEAPON_TEMPLATES[type] || (toPet && !state.pet)) return;
  const w = ItemFactory.rollAffixes(ItemFactory.createWeapon(1, type, 'common'), slots);
  if (toPet) state.petSlot[0] = w;
  else state.hotbar[state.activeSlot] = w;
  AudioSystem.play('equip');
  UISystem.toast(`${WEAPON_TEMPLATES[type].baseName}を${toPet ? 'ペットに持たせた' : '装備した'}`, 'text-lime-300');
  UISystem.renderInventory();
}

export function buyItem(index: number) {
  const p = state.player;
  const entry = state.shopItems[index];
  if (!entry || entry.sold) return;
  if (p.gold < entry.price) {
    AudioSystem.play('uiError');
    UISystem.toast('SCが足りません', 'text-rose-400');
    return;
  }
  p.gold -= entry.price;
  entry.sold = true;
  AudioSystem.play('trade');
  storeOrDrop(entry.item);
  UISystem.renderInventory();
}

export function sellItem(source: SlotSource, index: number) {
  if (state.modalOpen !== 'shop' || state.floor !== 0 || source === 'storage') return;
  const list = state[source];
  const item = list[index];
  if (!item) return;
  const price = ItemFactory.sellPrice(item);
  list[index] = null;
  state.player.gold += price;
  AudioSystem.play('trade');
  UISystem.toast(`${item.name}を売った（${price} SC）`, 'text-amber-300');
  UISystem.renderInventory();
}

export function equipPet(id: string) {
  if (state.floor !== 0) return;
  if (id && !state.ownedPets.includes(id)) return;
  state.equippedPetId = id;
  EntitySystem.spawnEquippedPet();
  AudioSystem.play(id ? 'equip' : 'uiBack');
  UISystem.toast(id ? `${getPetDef(id).name}を連れていく` : 'ペットを連れていかない', 'text-fuchsia-300');
  const held = state.petSlot[0];
  if (!id && held) {
    state.petSlot[0] = null;
    storeOrDrop(held);
  }
  UISystem.renderInventory();
}

/** 手持ちの工具をペットに渡す。持っていた工具は空いた枠へ戻す */
export function givePetWeapon(source: SlotSource, index: number) {
  if (!state.pet || source === 'petSlot' || source === 'storage') return;
  const list = state[source];
  const item = list[index];
  if (item?.category !== 'weapon') return;
  list[index] = state.petSlot[0];
  state.petSlot[0] = item;
  AudioSystem.play('equip');
  UISystem.toast(`${getPetDef(state.pet.id).name}に${item.name}を持たせた`, 'text-fuchsia-300');
  UISystem.renderInventory();
}

export function takePetWeapon() {
  const item = state.petSlot[0];
  if (!item) return;
  const lists = [state.bag, state.hotbar];
  const list = lists.find(l => l.includes(null));
  if (!list) {
    AudioSystem.play('uiError');
    UISystem.toast('空きがありません', 'text-amber-300');
    return;
  }
  list[list.indexOf(null)] = item;
  state.petSlot[0] = null;
  AudioSystem.play('equip');
  UISystem.renderInventory();
}

/** まだ持っていないペットから1体引く */
export function rollPetGacha() {
  if (state.floor !== 0) return;
  const p = state.player;
  const pool = PET_CATALOG.filter(d => !state.ownedPets.includes(d.id));
  if (!pool.length) {
    UISystem.toast('ペットはすべて揃っています', 'text-gray-300');
    return;
  }
  if (p.gold < PET_GACHA_COST) {
    AudioSystem.play('uiError');
    UISystem.toast(`SCが足りません（必要: ${PET_GACHA_COST} SC）`, 'text-rose-400');
    return;
  }
  p.gold -= PET_GACHA_COST;
  let roll = Math.random() * pool.reduce((s, d) => s + d.weight, 0);
  let picked = pool[pool.length - 1];
  for (const d of pool) {
    roll -= d.weight;
    if (roll <= 0) { picked = d; break; }
  }
  state.ownedPets.push(picked.id);
  state.equippedPetId = picked.id;
  EntitySystem.spawnEquippedPet();
  if (picked.rarity === 'legend') AudioSystem.play('legendDrop');
  else AudioSystem.play('uniqueDrop');
  UISystem.toast(`🎉 新しいペット: ${picked.name}`, 'text-yellow-300 font-bold');
  UISystem.renderInventory();
}

const REEL_ICONS = ['wrench', 'burner', 'saw', 'nailgun', 'hammer', 'drill', 'chainsaw', 'axe', 'coil', 'laser', 'crane', 'can:ramen'];
const REEL_STEPS = 18;
const BADGES = { legend: 'TRUE UNIQUE!!', unique: 'UNIQUE!', rare: 'RARE', common: 'SUPPLY' };

function openScrapLocker(chest: Chest) {
  chest.opened = true;
  if (chest.mimic) {
    state.chests.splice(state.chests.indexOf(chest), 1);
    EntitySystem.spawnEnemy(chest.x, chest.y, Math.max(1, chest.floor), 'lockerMimic');
    const e = state.enemies[state.enemies.length - 1];
    // 開いた直後に噛まれないよう、ひと呼吸おく
    e.act = { phase: 'recover', t: 0, dur: 1, ang: 0, tx: 0, ty: 0 };
    state.shake = Math.max(state.shake, 7);
    AudioSystem.play('door');
    EntitySystem.spawnDebris(chest.x, chest.y, 14, ['#a3e635', '#3f4a3a', '#fde047'], false);
    EntitySystem.addText(chest.x, chest.y - 26, 'ミミック!', '#f59e0b', 14);
    UISystem.toast('廃ロッカーが襲いかかってきた', 'text-rose-400 font-bold');
    return;
  }
  AudioSystem.play('chest');
  const coinCount = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < coinCount; i++) {
    EntitySystem.spawnDrop(chest.x, chest.y, 'coin', { value: 4 + Math.floor(Math.max(1, chest.floor) / 2) });
  }
  CombatSystem.dropHealOrb(chest.x, chest.y);
  const r = Math.random();
  const { weapon, can } = DROP_RATES.locker;
  if (r < weapon) EntitySystem.spawnDrop(chest.x, chest.y, 'item', ItemFactory.createWeapon(Math.max(1, chest.floor)));
  else if (r < weapon + can) EntitySystem.spawnDrop(chest.x, chest.y, 'item', ItemFactory.createFood(Math.max(1, chest.floor)));
  UISystem.toast('廃ロッカーを開けた', 'text-amber-300');
}

export function openChestGacha(chest: Chest) {
  if (chest.scrap) {
    openScrapLocker(chest);
    return;
  }
  chest.opened = true;
  state.chestSpinning = true;
  AudioSystem.play('chest');

  const r = Math.random();
  const { legend: legendChance, unique: uniqueChance } = CHEST_RATES[chest.isMajor ? 'major' : 'mid'];
  const table = DROPS[chest.boss ?? bossForFloor(chest.floor)];
  let reward: Item;
  if (r < legendChance) reward = ItemFactory.createLegendary(chest.floor, table);
  else if (r < legendChance + uniqueChance) reward = ItemFactory.createWeapon(chest.floor, null, 'unique', table);
  else if (r < 0.9) reward = ItemFactory.createWeapon(chest.floor, null, 'rare', table);
  else reward = ItemFactory.createFood(chest.floor, Math.random() < 0.5 ? 'ramen' : 'energy');
  state.chestReward = reward;

  const show = (v: Partial<ChestView>) =>
    useGameStore.setState(s => ({
      chest: { isMajor: chest.isMajor, spinning: true, icon: '🎁', badge: 'READY', rarity: null, reward: null, ...s.chest, ...v },
    }));

  let step = 0;
  const spin = () => {
    if (state.modalOpen !== 'chest') return;
    step++;
    if (step < REEL_STEPS) {
      show({ icon: REEL_ICONS[step % REEL_ICONS.length], badge: step % 3 === 0 ? 'UNIQUE?' : 'ROLLING' });
      AudioSystem.play('tick');
      setTimeout(spin, 55 + step * 14);
      return;
    }
    state.chestSpinning = false;
    show({ spinning: false, icon: reward.icon, badge: BADGES[reward.rarity], rarity: reward.rarity, reward });
    if (reward.rarity === 'legend') AudioSystem.play('legendDrop');
    else if (reward.rarity === 'unique') AudioSystem.play('uniqueDrop');
    else AudioSystem.play('pickup');
  };
  UISystem.openModal('chest');
  spin();
}

export function claimChestReward() {
  if (state.chestSpinning) return;
  const reward = state.chestReward;
  state.chestReward = null;
  UISystem.closeAllModals();
  if (reward) storeOrDrop(reward);
  UISystem.renderInventory();
}
