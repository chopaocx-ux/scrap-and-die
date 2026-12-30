import { useGameStore } from '../store/useGameStore.ts';
import type { Item, ItemDrop, SlotSource } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { noteItem } from './Codex.ts';
import { CombatSystem } from './CombatSystem.ts';
import { EntitySystem } from './EntitySystem.ts';
import { dragState, mouse, state } from './state.ts';
import { UISystem } from './UISystem.ts';
import { canvas, updateMouse } from './view.ts';

const DOUBLE_TAP_MS = 320;
const lastTap = { key: '', at: 0 };

type PointerLike = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerId' | 'pointerType'>;

export const itemHint = (item: Item) => {
  if (item.category !== 'consumable') return 'ドラッグで移動 / 画面へドラッグで投げる';
  return state.touch ? 'ダブルタップで食べる / 画面へドラッグで投げる' : '右クリックで食べる / 画面へドラッグで投げる';
};

/** 指の下にあるスロット。elementFromPoint なのでタッチのポインターキャプチャ中でも正しい */
function slotAt(x: number, y: number) {
  const el = document.elementFromPoint(x, y);
  const slot = el?.closest<HTMLElement>('[data-slot-source]');
  return {
    onCanvas: el === canvas,
    slot: slot ? { source: slot.dataset.slotSource as SlotSource, index: Number(slot.dataset.slotIndex) } : null,
  };
}

function begin(source: SlotSource | 'ground', index: number, item: Item, e: PointerLike, originDrop: ItemDrop | null = null) {
  Object.assign(dragState, { active: true, pointerId: e.pointerId, source, index, item, originDrop, overCanvas: false });
  UISystem.hideTooltip();
  useGameStore.setState({ drag: { item, x: e.clientX, y: e.clientY, target: null } });
}

function end() {
  Object.assign(dragState, { active: false, pointerId: -1, item: null, originDrop: null, overCanvas: false });
  useGameStore.setState({ drag: null });
  UISystem.renderInventory();
}

export const InventoryDnD = {
  getList(source: SlotSource) {
    return state[source];
  },

  slotDown(source: SlotSource, index: number, e: PointerLike) {
    if (state.mode !== 'play' || dragState.active) return;
    if (source === 'hotbar') {
      state.activeSlot = index;
      UISystem.renderInventory();
    }
    const list = this.getList(source);
    const item = list[index];
    if (!item) return;

    const key = `${source}:${index}`;
    const isDouble = lastTap.key === key && performance.now() - lastTap.at < DOUBLE_TAP_MS;
    lastTap.key = key;
    lastTap.at = isDouble ? 0 : performance.now();
    if (isDouble && item.category === 'consumable') {
      this.tryUseItem(source, index);
      return;
    }

    list[index] = null;
    begin(source, index, item, e);
    UISystem.renderInventory();
  },

  startFromGround(drop: ItemDrop, e: PointerLike) {
    const idx = state.drops.indexOf(drop);
    if (idx >= 0) state.drops.splice(idx, 1);
    begin('ground', -1, drop.item, e, drop);
  },

  onMove(e: PointerLike) {
    if (!dragState.active || !dragState.item) return;
    updateMouse(e.clientX, e.clientY);
    const { slot, onCanvas } = slotAt(e.clientX, e.clientY);
    dragState.overCanvas = onCanvas;
    useGameStore.setState({
      drag: { item: dragState.item, x: e.clientX, y: e.clientY, target: slot ? `${slot.source}:${slot.index}` : null },
    });
  },

  onRelease(e: PointerLike) {
    const item = dragState.item;
    if (!dragState.active || !item) return;
    const { slot, onCanvas } = slotAt(e.clientX, e.clientY);

    if (slot) {
      const list = this.getList(slot.source);
      const swapped = list[slot.index];
      list[slot.index] = item;
      if (swapped) {
        if (dragState.source === 'ground') EntitySystem.spawnDrop(state.player.x, state.player.y + 10, 'item', swapped);
        else this.getList(dragState.source)[dragState.index] = swapped;
      }
      noteItem(item);
      AudioSystem.pickup();
    } else if (onCanvas) {
      updateMouse(e.clientX, e.clientY);
      CombatSystem.throwItem(item, mouse.worldX, mouse.worldY);
    } else {
      this.restoreOrigin();
    }

    const tapped = !!slot && slot.source === dragState.source && slot.index === dragState.index;
    end();
    // タッチにはホバーがないので、タップしたら説明を出す
    if (tapped && e.pointerType === 'touch') UISystem.showTooltip(item, e.clientX, e.clientY, itemHint(item));
  },

  restoreOrigin() {
    const { item, source, index } = dragState;
    if (!item) return;
    if (source !== 'ground' && this.getList(source)[index] === null) this.getList(source)[index] = item;
    else EntitySystem.spawnDrop(state.player.x, state.player.y, 'item', item);
  },

  cancel() {
    if (!dragState.active) return;
    this.restoreOrigin();
    end();
  },

  tryUseItem(source: SlotSource, index: number) {
    const list = this.getList(source);
    const item = list[index];
    if (state.mode !== 'play' || item?.category !== 'consumable') return;
    const p = state.player;

    if (item.type === 'canned') {
      if (p.hp >= p.maxHp) {
        UISystem.toast('HPは満タンです', 'text-gray-300');
        return;
      }
      EntitySystem.addText(p.x, p.y - 20, `+${item.heal} HP`, '#34d399', 14);
    } else if (item.type === 'energy') {
      p.mp = p.maxMp;
      p.speedBuff = 8.0;
      EntitySystem.addText(p.x, p.y - 22, '⚡速度UP', '#38bdf8', 14);
    } else if (item.type === 'freeze') {
      CombatSystem.frostBurst(p.x, p.y, 72, 8 + state.floor * 2);
      EntitySystem.addText(p.x, p.y - 22, '冷気', '#7dd3fc', 14);
    } else if (item.type === 'rust') {
      p.resistTimer = 8;
      p.poisonTimer = 0;
      EntitySystem.addText(p.x, p.y - 22, '防錆', '#84cc16', 14);
    } else {
      p.atkBuff = 8.0;
      EntitySystem.addText(p.x, p.y - 22, '🔥攻撃力UP', '#fb923c', 14);
    }
    p.hp = Math.min(p.maxHp, p.hp + item.heal);

    list[index] = null;
    AudioSystem.pickup();
    UISystem.hideTooltip();
    UISystem.renderInventory();
  },

  /** 選択中の缶詰。空きならホットバー、次に工具箱から食べる */
  eatSelectedCan() {
    const selected = state.hotbar[state.activeSlot];
    if (selected?.category === 'consumable') {
      this.tryUseItem('hotbar', state.activeSlot);
      return;
    }
    const hot = state.hotbar.findIndex(s => s?.category === 'consumable');
    if (hot >= 0) {
      this.tryUseItem('hotbar', hot);
      return;
    }
    const bag = state.bag.findIndex(s => s?.category === 'consumable');
    if (bag >= 0) this.tryUseItem('bag', bag);
    else UISystem.toast('食べる缶詰がない', 'text-gray-300');
  },
};
