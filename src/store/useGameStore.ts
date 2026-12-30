import { create } from 'zustand';
import { DEFAULT_VOLUME } from '../data/bgm.ts';
import type { GameMode, Item, ModalKind, Rarity, ShopEntry, SlotSource, Slots, UpdateStatus, Volume } from '../types/index.ts';

export interface Toast {
  id: number;
  msg: string;
  cls: string;
}
export interface ChestView {
  isMajor: boolean;
  spinning: boolean;
  icon: string;
  badge: string;
  rarity: Rarity | null;
  reward: Item | null;
}

/** ゲーム本体（src/game）が書き、React が読むだけの写し。React から直接書き換えるのは bagOpen のみ */
export const useGameStore = create(() => ({
  mode: 'title' as GameMode,
  touch: false,
  volume: { ...DEFAULT_VOLUME } as Volume,
  bagOpen: false,
  update: 'idle' as UpdateStatus,
  /** ブラウザにページを拡大されたときの、見えている範囲 */
  pageZoom: null as { x: number; y: number; scale: number } | null,

  floor: 0,
  bestFloor: 0,
  clearedBoss: 0,
  level: 1,
  gold: 0,
  hp: 0,
  maxHp: 1,
  mp: 0,
  maxMp: 1,
  expPct: 0,
  speedBuff: 0,
  atkBuff: 0,
  resistBuff: 0,
  slowBuff: 0,
  stunBuff: 0,
  hurtBuff: 0,
  bossAlive: false,
  bossHp: 0,
  bossMaxHp: 1,
  /** 近くの施設・床アイテムに対する操作名（タッチ用ボタン） */
  action: null as string | null,

  activeSlot: 0,
  /** ホットバーの残りクールタイム（%） */
  cds: [0, 0, 0, 0],
  hotbar: [] as Slots,
  bag: [] as Slots,
  storage: [] as Slots,
  storagePick: null as { source: SlotSource; index: number } | null,
  ownedPets: [] as string[],
  petSlot: [] as Slots,
  petCd: 0,
  equippedPetId: 'hound',
  seenEnemies: [] as string[],
  seenWeapons: [] as string[],
  seenCans: [] as string[],

  modal: null as ModalKind | null,
  floorTarget: 0,
  shopItems: [] as ShopEntry[],
  chest: null as ChestView | null,
  result: { floor: 0, level: 1, kills: 0, gold: 0 },

  toasts: [] as Toast[],
  tooltip: null as { item: Item; x: number; y: number; hint: string } | null,
  drag: null as { item: Item; x: number; y: number; target: `${SlotSource}:${number}` | null } | null,
  stick: null as { ox: number; oy: number; x: number; y: number } | null,
}));
