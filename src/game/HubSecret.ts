import { HUB_FOODS, HUB_ORIGIN, HUB_SECRET, HUB_SHOPS, type HubShop } from '../data/hub.ts';
import type { HubFacility, HubFood, Point } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { TILE, dist } from './constants.ts';
import { EntitySystem } from './EntitySystem.ts';
import { Pathfinding } from './Pathfinding.ts';
import { state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** 地下街の隠し要素。横丁で食べ歩いてから植木を叩くと、テストルームが開く */

const hubPoint = (x: number, y: number): Point => ({ x: (HUB_ORIGIN.x + x) * TILE + 16, y: (HUB_ORIGIN.y + y) * TILE + 16 });

export const SECRET_PLANTER = hubPoint(HUB_SECRET.x, HUB_SECRET.y);
/** 植木の当たり判定。マスの角まで含める */
export const PLANTER_R = 24;

const GARAGE = HUB_SHOPS.find(s => s.kind === 'garage')!;
const GARAGE_POS = hubPoint(GARAGE.x + (GARAGE.w - 1) / 2, GARAGE.y);

export function shopFacility(s: HubShop): HubFacility | null {
  if (!s.use) return null;
  return { ...s.use, ...hubPoint(s.x + (s.w - 1) / 2, s.y), half: (s.w * TILE) / 2, ...(s.use.type === 'campfire' ? { healCd: 0 } : {}) };
}

export function resetHubSecret() {
  state.hubSecret = { hits: 0, shake: 0, shutter: state.testRoomOpen ? 1 : 0 };
}

/** 横丁の店で買って、その場で食べる */
export function buyHubFood(food: HubFood) {
  if (state.floor !== 0) return;
  const p = state.player;
  const { name, price, line } = HUB_FOODS[food];
  if (p.gold < price) {
    AudioSystem.play('uiError');
    UISystem.toast(`SCが足りません（必要: ${price} SC）`, 'text-rose-400');
    return;
  }
  p.gold -= price;
  if (!state.hubFoods.includes(food)) state.hubFoods.push(food);
  AudioSystem.play('trade');
  AudioSystem.play('eat', { delay: 0.3 });
  UISystem.toast(line, 'text-gray-100');
  UISystem.toast(`${name}を食べた（${price} SC）`, 'text-amber-300');
  UISystem.renderInventory();
}

/** いま叩くと反応する植木。条件を満たすまでは null */
export function activePlanter(): Point | null {
  if (state.floor !== 0 || state.testRoomOpen) return null;
  return (Object.keys(HUB_FOODS) as HubFood[]).every(f => state.hubFoods.includes(f)) ? SECRET_PLANTER : null;
}

/** その地点から植木までの間に、壁やベンチがないか */
export function seesPlanter(o: Point) {
  const t = SECRET_PLANTER;
  const steps = Math.ceil(dist(o.x, o.y, t.x, t.y) / 6);
  for (let i = 1; i < steps; i++) {
    const x = o.x + ((t.x - o.x) * i) / steps;
    const y = o.y + ((t.y - o.y) * i) / steps;
    if (Math.floor(x / TILE) === Math.floor(t.x / TILE) && Math.floor(y / TILE) === Math.floor(t.y / TILE)) return true;
    if (Pathfinding.isSolid(x, y)) return false;
  }
  return true;
}

/** 植木を1回叩く。token が同じ攻撃は、何度当たっても1回と数える */
export function hitPlanter(token?: { hit: boolean }) {
  const t = activePlanter();
  if (!t || token?.hit) return;
  if (token) token.hit = true;
  const s = state.hubSecret;
  s.hits++;
  s.shake = 0.35;
  AudioSystem.play('crateHit', { rate: 1 + s.hits * 0.08 });
  EntitySystem.spawnDebris(t.x, t.y - 8, 8, ['#166534', '#22a04a', '#86efac'], false);
  if (s.hits < HUB_SECRET.hits) return;

  state.testRoomOpen = true;
  state.hubFacilities.push(shopFacility(GARAGE)!);
  state.shake = Math.max(state.shake, 6);
  AudioSystem.play('clank');
  AudioSystem.play('uniqueDrop', { delay: 0.25 });
  EntitySystem.addText(t.x + 8, t.y - 28, 'カチッ', '#67e8f9', 14);
  EntitySystem.spawnDebris(t.x, t.y - 8, 18, ['#22a04a', '#86efac', '#67e8f9'], false);
  UISystem.toast('通りの左奥でシャッターが動く音がした', 'text-cyan-300 font-bold');
  UISystem.renderInventory();
}

export function updateHubSecret(dt: number) {
  if (state.floor !== 0) return;
  const s = state.hubSecret;
  s.shake = Math.max(0, s.shake - dt);
  if (!state.testRoomOpen || s.shutter >= 1) return;
  // 上がるところが見えるよう、近づいてから開ける
  if (s.shutter === 0) {
    if (dist(state.player.x, state.player.y, GARAGE_POS.x, GARAGE_POS.y) > 260) return;
    AudioSystem.play('lift');
  }
  s.shutter = Math.min(1, s.shutter + dt / 1.2);
}
