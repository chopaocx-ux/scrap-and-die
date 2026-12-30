import { PET_CATALOG, PET_GACHA_COST, getPetDef } from '../data/pets.ts';
import { WEAPON_TEMPLATES } from '../data/weapons.ts';
import { useGameStore, type ChestView } from '../store/useGameStore.ts';
import type { Chest, Item, ItemDrop, SlotSource, WeaponType } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { noteItem } from './Codex.ts';
import { CombatSystem } from './CombatSystem.ts';
import { PICKUP_RANGE, dist } from './constants.ts';
import { EntitySystem } from './EntitySystem.ts';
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
    UISystem.toast('工具箱がいっぱいです', 'text-amber-300');
    return;
  }
  state.drops.splice(state.drops.indexOf(drop), 1);
  state.bag[empty] = drop.item;
  noteItem(drop.item);
  AudioSystem.pickup();
  UISystem.renderInventory();
}

/** プレイヤーの近くで実行できる操作。withPickup はタッチ用の「拾う」ボタン */
export function getInteraction(withPickup = false): { label: string; run: () => void } | null {
  const p = state.player;
  if (state.mode !== 'play' || state.modalOpen) return null;

  const chest = state.chests.find(c => !c.opened && dist(p.x, p.y, c.x, c.y) < 70);
  if (chest) return { label: '開ける', run: () => openChestGacha(chest) };

  for (const f of state.hubFacilities) {
    if (dist(p.x, p.y, f.x, f.y) >= 75) continue;
    if (f.type === 'vending') return { label: '自販機', run: () => UISystem.openModal('shop') };
    if (f.type === 'petStation') return { label: 'ペット', run: () => UISystem.openModal('pet') };
    if (f.type === 'testGate') return { label: 'テスト', run: () => UISystem.openFloorModal(-1) };
    if (f.type === 'rack') return { label: '工具棚', run: () => UISystem.openModal('rack') };
  }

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

export function equipTestWeapon(type: WeaponType) {
  if (!WEAPON_TEMPLATES[type]) return;
  state.hotbar[state.activeSlot] = ItemFactory.createWeapon(1, type, 'common');
  AudioSystem.pickup();
  UISystem.toast(`${WEAPON_TEMPLATES[type].baseName}を装備した`, 'text-lime-300');
  UISystem.renderInventory();
}

export function buyItem(index: number) {
  const p = state.player;
  const entry = state.shopItems[index];
  if (!entry || entry.sold) return;
  if (p.gold < entry.price) {
    UISystem.toast('SCが足りません', 'text-rose-400');
    return;
  }
  p.gold -= entry.price;
  entry.sold = true;
  AudioSystem.pickup();
  storeOrDrop(entry.item);
  UISystem.renderInventory();
}

export function sellItem(source: SlotSource, index: number) {
  if (state.modalOpen !== 'shop' || state.floor !== 0) return;
  const list = state[source];
  const item = list[index];
  if (!item) return;
  const price = ItemFactory.sellPrice(item);
  list[index] = null;
  state.player.gold += price;
  AudioSystem.coin();
  UISystem.toast(`${item.name}を売った（${price} SC）`, 'text-amber-300');
  UISystem.renderInventory();
}

export function equipPet(id: string) {
  if (id && !state.ownedPets.includes(id)) return;
  state.equippedPetId = id;
  EntitySystem.spawnEquippedPet();
  AudioSystem.pickup();
  UISystem.toast(id ? `${getPetDef(id).name}を連れていく` : 'ペットを連れていかない', 'text-fuchsia-300');
  UISystem.renderInventory();
}

export function rollPetGacha() {
  const p = state.player;
  if (p.gold < PET_GACHA_COST) {
    UISystem.toast(`SCが足りません（必要: ${PET_GACHA_COST} SC）`, 'text-rose-400');
    return;
  }
  p.gold -= PET_GACHA_COST;
  let roll = Math.random() * PET_CATALOG.reduce((s, d) => s + d.weight, 0);
  let picked = PET_CATALOG[0];
  for (const d of PET_CATALOG) {
    roll -= d.weight;
    if (roll <= 0) { picked = d; break; }
  }

  if (!state.ownedPets.includes(picked.id)) {
    state.ownedPets.push(picked.id);
    state.petLevels[picked.id] = 1;
    state.equippedPetId = picked.id;
    EntitySystem.spawnEquippedPet();
    AudioSystem.uniqueDrop();
    UISystem.toast(`🎉 新しいペット: ${picked.icon} ${picked.name}`, 'text-yellow-300 font-bold');
  } else {
    state.petLevels[picked.id] += 1;
    AudioSystem.levelUp();
    UISystem.toast(`✨ ${picked.icon} ${picked.name}が Lv.${state.petLevels[picked.id]} に成長`, 'text-fuchsia-300 font-bold');
  }
  UISystem.renderInventory();
}

const REEL_ICONS = ['🔧', '🔥', '⚙️', '🔫', '🔨', '🛠️', '🪚', '📌', '⚡', '☄️', '🌀', '💥', '🥫'];
const REEL_STEPS = 18;
const BADGES = { legend: 'TRUE UNIQUE!!', unique: 'UNIQUE!', rare: 'RARE', common: 'SUPPLY' };

function openScrapLocker(chest: Chest) {
  chest.opened = true;
  AudioSystem.pickup();
  const coinCount = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < coinCount; i++) {
    EntitySystem.spawnDrop(chest.x, chest.y, 'coin', { value: 4 + Math.floor(Math.max(1, chest.floor) / 2) });
  }
  CombatSystem.dropHealOrb(chest.x, chest.y);
  const r = Math.random();
  if (r < 0.22) EntitySystem.spawnDrop(chest.x, chest.y, 'item', ItemFactory.createWeapon(Math.max(1, chest.floor)));
  else if (r < 0.5) EntitySystem.spawnDrop(chest.x, chest.y, 'item', ItemFactory.createFood(Math.max(1, chest.floor)));
  UISystem.toast('廃ロッカーを開けた', 'text-amber-300');
}

export function openChestGacha(chest: Chest) {
  if (chest.scrap) {
    openScrapLocker(chest);
    return;
  }
  chest.opened = true;
  state.chestSpinning = true;

  const r = Math.random();
  const legendChance = chest.isMajor ? 0.14 : 0.08;
  const uniqueChance = chest.isMajor ? 0.56 : 0.44;
  let reward: Item;
  if (r < legendChance) reward = ItemFactory.createLegendary(chest.floor);
  else if (r < legendChance + uniqueChance) reward = ItemFactory.createWeapon(chest.floor, null, 'unique');
  else if (r < 0.9) reward = ItemFactory.createWeapon(chest.floor, null, 'rare');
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
      AudioSystem.gachaTick();
      setTimeout(spin, 55 + step * 14);
      return;
    }
    state.chestSpinning = false;
    show({ spinning: false, icon: reward.icon, badge: BADGES[reward.rarity], rarity: reward.rarity, reward });
    if (reward.rarity === 'legend') AudioSystem.legendDrop();
    else if (reward.rarity === 'unique') AudioSystem.uniqueDrop();
    else AudioSystem.pickup();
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
