import { useGameStore } from '../store/useGameStore.ts';
import type { Item, ModalKind } from '../types/index.ts';
import { clamp } from './constants.ts';
import { getInteraction } from './HubActions.ts';
import { Pathfinding } from './Pathfinding.ts';
import { writeSave } from './save.ts';
import { dragState, state } from './state.ts';

const set = useGameStore.setState;
let toastId = 0;

/** ゲーム → Zustand の唯一の出口 */
export const UISystem = {
  toast(msg: string, cls = 'text-yellow-300') {
    const { toasts } = useGameStore.getState();
    if (toasts.some(t => t.msg === msg)) return;
    const id = ++toastId;
    set({ toasts: [...toasts, { id, msg, cls }] });
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), 2200);
  },

  updateHud() {
    const p = state.player;
    if (!p) return;
    const boss = state.enemies.find(e => e.isBoss && Pathfinding.isTileExplored(e.x, e.y));
    set({
      floor: state.floor,
      level: p.level,
      gold: p.gold,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      mp: Math.floor(p.mp),
      maxMp: p.maxMp,
      expPct: Math.round(clamp((p.exp / p.nextExp) * 100, 0, 100)),
      speedBuff: Math.ceil(p.speedBuff),
      atkBuff: Math.ceil(p.atkBuff),
      resistBuff: Math.ceil(p.resistTimer),
      slowBuff: Math.ceil(p.slowTimer),
      stunBuff: Math.ceil(p.stunTimer),
      hurtBuff: Math.ceil(Math.max(p.burnTimer, p.poisonTimer)),
      bossAlive: state.enemies.some(e => e.isBoss),
      bossName: boss?.bossTitle ?? '',
      bossHp: boss ? Math.ceil(boss.hp) : 0,
      bossMaxHp: boss?.maxHp ?? 1,
      cds: state.hotbar.map(w => (w?.category === 'weapon' ? Math.round(clamp((w.cdLeft / w.cd) * 100, 0, 100)) : 0)),
      action: state.touch ? (getInteraction(true)?.label ?? null) : null,
    });
  },

  /** 持ち物・ペット・施設の表示を更新し、あわせてセーブする */
  renderInventory() {
    set({
      activeSlot: state.activeSlot,
      hotbar: [...state.hotbar],
      bag: [...state.bag],
      storage: [...state.storage],
      ownedPets: [...state.ownedPets],
      petLevels: { ...state.petLevels },
      equippedPetId: state.equippedPetId,
      bestFloor: state.bestFloor,
      seenEnemies: [...state.seenEnemies],
      seenWeapons: [...state.seenWeapons],
      seenCans: [...state.seenCans],
      shopItems: state.shopItems.map(e => ({ ...e })),
    });
    this.updateHud();
    // ドラッグ中はロッカーから抜けた状態なので、置き終わるまで保存しない
    if (!dragState.active) writeSave();
  },

  setMode(mode: typeof state.mode) {
    state.mode = mode;
    set({ mode });
  },

  setTouch() {
    if (state.touch) return;
    state.touch = true;
    set({ touch: true });
  },

  gameOver() {
    set({ result: { floor: state.maxFloor, level: state.player.level, kills: state.kills, gold: state.totalGold } });
    this.setMode('gameover');
    this.closeAllModals();
  },

  showTooltip(item: Item, x: number, y: number, hint: string) {
    set({ tooltip: { item, x, y, hint } });
  },
  hideTooltip() {
    if (useGameStore.getState().tooltip) set({ tooltip: null });
  },

  openModal(modal: ModalKind) {
    state.modalOpen = modal;
    this.hideTooltip();
    set({ modal });
  },
  openFloorModal(target: number) {
    state.floorTarget = target;
    set({ floorTarget: target });
    this.openModal('floor');
  },
  closeAllModals() {
    state.modalOpen = null;
    state.chestSpinning = false;
    set({ modal: null, chest: null });
  },
};
