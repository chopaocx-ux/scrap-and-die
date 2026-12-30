import { PET_CATALOG } from '../data/pets.ts';
import type { Item, Slots } from '../types/index.ts';
import { BAG_SIZE } from './constants.ts';
import { state } from './state.ts';

const KEY = 'scrap-and-die:save:v1';

const isItem = (v: unknown): v is Item => {
  const it = v as Item | null;
  return !!it && (it.category === 'weapon' || it.category === 'consumable') && typeof it.name === 'string' && Array.isArray(it.affixes);
};

/** 死んでも残るもの（ロッカー・ペット・最高到達階）だけを保存する */
export function writeSave() {
  const { storage, ownedPets, petLevels, equippedPetId, bestFloor } = state;
  try {
    localStorage.setItem(KEY, JSON.stringify({
      storage, ownedPets, petLevels, equippedPetId, bestFloor,
      seenEnemies: state.seenEnemies, seenWeapons: state.seenWeapons, seenCans: state.seenCans,
    }));
  } catch {
    // 保存できない環境（プライベートブラウズ等）でも、その場のプレイは続ける
  }
}

export function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!d) return;
    if (Array.isArray(d.storage)) {
      state.storage = Array.from({ length: BAG_SIZE }, (_, i) => (isItem(d.storage[i]) ? d.storage[i] : null)) as Slots;
    }
    const owned = PET_CATALOG.filter(p => p.id === 'hound' || d.ownedPets?.includes(p.id)).map(p => p.id);
    state.ownedPets = owned;
    state.petLevels = Object.fromEntries(owned.map(id => [id, Math.max(1, Math.floor(Number(d.petLevels?.[id])) || 1)]));
    if (d.equippedPetId === '') state.equippedPetId = '';
    else if (owned.includes(d.equippedPetId)) state.equippedPetId = d.equippedPetId;
    state.bestFloor = Math.max(0, Math.floor(Number(d.bestFloor)) || 0);
    if (Array.isArray(d.seenEnemies)) state.seenEnemies = d.seenEnemies.filter((v: unknown) => typeof v === 'string');
    if (Array.isArray(d.seenWeapons)) state.seenWeapons = d.seenWeapons.filter((v: unknown) => typeof v === 'string');
    if (Array.isArray(d.seenCans)) state.seenCans = d.seenCans.filter((v: unknown) => typeof v === 'string');
  } catch {
    // 壊れたセーブは無視して初期状態で始める
  }
}
