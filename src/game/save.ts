import { DEFAULT_VOLUME } from '../data/bgm.ts';
import { bossForFloor } from '../data/bosses.ts';
import { HUB_FOODS } from '../data/hub.ts';
import { PET_CATALOG } from '../data/pets.ts';
import type { HubFood, Item, Slots, Volume } from '../types/index.ts';
import { STORAGE_SIZE } from './constants.ts';
import { ItemFactory } from './ItemFactory.ts';
import { state } from './state.ts';

const KEY = 'scrap-and-die:save:v1';
const SETTINGS_KEY = 'scrap-and-die:settings:v1';

const isItem = (v: unknown): v is Item => {
  const it = v as Item | null;
  return !!it && (it.category === 'weapon' || it.category === 'consumable') && typeof it.name === 'string' && Array.isArray(it.affixes);
};

/** 記録のない古いセーブでは、到達階と図鑑から倒した大ボスを割り出す */
function guessClearedBoss() {
  const best = state.bestFloor;
  const passed = Math.max(0, Math.floor((best - 1) / 10) * 10);
  // 41F以降は同じボスが再び出るので、図鑑だけでは判断できない
  return best > 0 && best % 10 === 0 && best <= 40 && state.seenEnemies.includes(bossForFloor(best)) ? best : passed;
}

/** 死んでも残るもの（ロッカー・ペット・最高到達階・倒した大ボス・テストルームの開放）だけを保存する */
export function writeSave() {
  const { storage, ownedPets, equippedPetId, bestFloor, clearedBoss, hubFoods, testRoomOpen } = state;
  try {
    localStorage.setItem(KEY, JSON.stringify({
      storage, ownedPets, equippedPetId, bestFloor, clearedBoss, hubFoods, testRoomOpen,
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
      state.storage = Array.from({ length: STORAGE_SIZE }, (_, i) => (isItem(d.storage[i]) ? (d.storage[i].category === 'weapon' ? ItemFactory.migrate(d.storage[i]) : ItemFactory.migrateCan(d.storage[i])) : null)) as Slots;
    }
    const owned = PET_CATALOG.filter(p => p.id === 'hound' || d.ownedPets?.includes(p.id)).map(p => p.id);
    state.ownedPets = owned;
    if (d.equippedPetId === '') state.equippedPetId = '';
    else if (owned.includes(d.equippedPetId)) state.equippedPetId = d.equippedPetId;
    state.bestFloor = Math.max(0, Math.floor(Number(d.bestFloor)) || 0);
    if (Array.isArray(d.seenEnemies)) state.seenEnemies = d.seenEnemies.filter((v: unknown) => typeof v === 'string');
    if (Array.isArray(d.seenWeapons)) state.seenWeapons = d.seenWeapons.filter((v: unknown) => typeof v === 'string');
    if (Array.isArray(d.seenCans)) state.seenCans = d.seenCans.filter((v: unknown) => typeof v === 'string');
    state.hubFoods = (Object.keys(HUB_FOODS) as HubFood[]).filter(f => Array.isArray(d.hubFoods) && d.hubFoods.includes(f));
    state.testRoomOpen = d.testRoomOpen === true;
    state.clearedBoss = d.clearedBoss === undefined ? guessClearedBoss() : Math.max(0, Math.floor((Number(d.clearedBoss) || 0) / 10) * 10);
  } catch {
    // 壊れたセーブは無視して初期状態で始める
  }
}

/** 進行状況をすべて消して、初めて遊ぶときの状態に戻す。音量の設定は残す */
export function clearSave() {
  Object.assign(state, {
    storage: Array(STORAGE_SIZE).fill(null), storagePick: null,
    ownedPets: ['hound'], equippedPetId: 'hound',
    bestFloor: 0, clearedBoss: 0, maxFloor: 0,
    hubFoods: [], testRoomOpen: false,
    seenEnemies: [], seenWeapons: [], seenCans: [],
    hotbar: [], bag: [], petSlot: [null],
  });
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 保存できない環境では、もともと記録が残っていない
  }
}

export const clampVolume = (v: number) => Math.min(100, Math.max(0, Math.round(v)));

/** 音量の設定は、ゲームの進行とは別に保存する */
export function writeVolume(volume: Volume) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(volume));
  } catch {
    // 保存できなくても、その場の設定は効く
  }
}

export function loadVolume(): Volume {
  const volume: Volume = { ...DEFAULT_VOLUME };
  try {
    const d = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
    for (const k of ['bgm', 'se'] as const) {
      if (typeof d?.[k] === 'number' && Number.isFinite(d[k])) volume[k] = clampVolume(d[k]);
    }
  } catch {
    // 壊れた設定は無視して初期値に戻す
  }
  return volume;
}
