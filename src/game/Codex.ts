import { useGameStore } from '../store/useGameStore.ts';
import type { Item } from '../types/index.ts';
import { writeSave } from './save.ts';
import { state } from './state.ts';

function add(list: string[], key: string) {
  if (list.includes(key)) return;
  list.push(key);
  useGameStore.setState({
    seenEnemies: [...state.seenEnemies],
    seenWeapons: [...state.seenWeapons],
    seenCans: [...state.seenCans],
  });
  writeSave();
}

export function noteEnemy(kind: string) {
  add(state.seenEnemies, kind);
}

export function noteItem(item: Item) {
  if (item.category === 'weapon') add(state.seenWeapons, item.isTrueUnique ? `legend:${item.name}` : item.type);
  else add(state.seenCans, item.type);
}

export function noteHeldItems() {
  for (const item of [...state.hotbar, ...state.bag, ...state.storage, ...state.petSlot]) {
    if (item) noteItem(item);
  }
}
