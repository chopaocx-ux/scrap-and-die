import { useGameStore } from '../store/useGameStore.ts';
import type { ItemDrop } from '../types/index.ts';
import { AudioSystem } from './AudioSystem.ts';
import { CombatSystem } from './CombatSystem.ts';
import { PICKUP_RANGE, dist } from './constants.ts';
import { claimChestReward, facilityAction, facilityDist, facilityHit, getInteraction, openChestGacha } from './HubActions.ts';
import { InventoryDnD } from './InventoryDnD.ts';
import { Pathfinding } from './Pathfinding.ts';
import { dragState, mouse, state } from './state.ts';
import { UISystem } from './UISystem.ts';
import { canvas, resizeCanvas, updateMouse } from './view.ts';

const STICK_RADIUS = 48;
const STICK_DEADZONE = 8;
const STICK_AREA = 0.45; // 画面左のこの割合をスティック専用にする
const AIM_THRESHOLD = 16;

const keys = new Set<string>();
const stick = { id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
const pad = { id: -1, ox: 0, oy: 0 };

const down = (...codes: string[]) => codes.some(c => keys.has(c));

/** 移動方向。長さは呼び出し側で正規化する */
export function getMove() {
  if (stick.id !== -1) {
    return Math.hypot(stick.dx, stick.dy) < STICK_DEADZONE ? { x: 0, y: 0 } : { x: stick.dx, y: stick.dy };
  }
  return {
    x: Number(down('KeyD', 'ArrowRight')) - Number(down('KeyA', 'ArrowLeft')),
    y: Number(down('KeyS', 'ArrowDown')) - Number(down('KeyW', 'ArrowUp')),
  };
}

function setStick(e: PointerEvent) {
  const dx = e.clientX - stick.ox;
  const dy = e.clientY - stick.oy;
  const k = Math.min(1, STICK_RADIUS / (Math.hypot(dx, dy) || 1));
  stick.dx = dx * k;
  stick.dy = dy * k;
  useGameStore.setState({ stick: { ox: stick.ox, oy: stick.oy, x: stick.dx, y: stick.dy } });
}

function releaseStick() {
  stick.id = -1;
  useGameStore.setState({ stick: null });
}

/** 右手のスキルパッド。タップで自動照準、ドラッグして離すと手動照準 */
export const skillPad = {
  down(e: PointerEvent) {
    if (pad.id !== -1) return;
    AudioSystem.init();
    pad.id = e.pointerId;
    pad.ox = e.clientX;
    pad.oy = e.clientY;
  },
  move(e: PointerEvent) {
    if (e.pointerId !== pad.id) return;
    const dx = e.clientX - pad.ox;
    const dy = e.clientY - pad.oy;
    state.aimAng = Math.hypot(dx, dy) > AIM_THRESHOLD ? Math.atan2(dy, dx) : null;
  },
  up(e: PointerEvent) {
    if (e.pointerId !== pad.id) return;
    const ang = state.aimAng;
    this.cancel();
    if (state.hotbar[state.activeSlot]?.category === 'consumable') InventoryDnD.tryUseItem('hotbar', state.activeSlot);
    else CombatSystem.castWeaponSkill(false, ang ?? CombatSystem.autoAim());
  },
  cancel() {
    pad.id = -1;
    state.aimAng = null;
  },
};

function dropAt(radius: number) {
  return state.drops.find(
    (d): d is ItemDrop => d.kind === 'item' && Pathfinding.isTileExplored(d.x, d.y) && dist(mouse.worldX, mouse.worldY, d.x, d.y) < radius
  );
}

/** チェスト・施設・床アイテムを直接押したときの処理。何かに当たったら true */
function pressWorld(e: PointerEvent) {
  const p = state.player;
  const { worldX: wx, worldY: wy } = mouse;

  const chest = state.chests.find(c => !c.opened && dist(wx, wy, c.x, c.y) < 26 && Pathfinding.isTileExplored(c.x, c.y));
  if (chest) {
    if (dist(p.x, p.y, chest.x, chest.y) < 85) openChestGacha(chest);
    else UISystem.toast('チェストにもう少し近づいてください');
    return true;
  }

  for (const f of state.hubFacilities) {
    const act = facilityAction(f);
    if (!act || !facilityHit(f, wx, wy)) continue;
    // 店先に落ちている物は先に拾わせる
    if (f.half && dropAt(22)) break;
    if (facilityDist(f, p.x, p.y) < (f.half ? 110 : 90)) act.run();
    else UISystem.toast(`${f.label}にもう少し近づいてください`, 'text-amber-300');
    return true;
  }

  const drop = dropAt(22);
  if (drop) {
    if (dist(p.x, p.y, drop.x, drop.y) <= PICKUP_RANGE) InventoryDnD.startFromGround(drop, e);
    else UISystem.toast('遠くて届きません', 'text-amber-300');
    return true;
  }
  return false;
}

function onPointerDown(e: PointerEvent) {
  const isTouch = e.pointerType === 'touch';
  if (isTouch) UISystem.setTouch();
  UISystem.hideTooltip();
  if (e.target !== canvas || e.button !== 0 || state.mode !== 'play' || state.modalOpen) return;
  AudioSystem.init();

  if (isTouch && e.clientX < window.innerWidth * STICK_AREA) {
    if (stick.id !== -1) return;
    Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
    setStick(e);
    return;
  }
  if (dragState.active) return;
  updateMouse(e.clientX, e.clientY);
  if (pressWorld(e) || isTouch) return;
  mouse.down = true;
  CombatSystem.castWeaponSkill();
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerId === stick.id) {
    setStick(e);
    return;
  }
  if (dragState.active) {
    if (e.pointerId === dragState.pointerId) InventoryDnD.onMove(e);
    return;
  }
  if (e.pointerType === 'touch') return;
  updateMouse(e.clientX, e.clientY);

  if (e.target !== canvas || state.mode !== 'play' || state.modalOpen) {
    state.hoverEnemyId = 0;
    return;
  }
  const hovered = dropAt(20);
  if (hovered) {
    state.hoverEnemyId = 0;
    const canGrab = dist(state.player.x, state.player.y, hovered.x, hovered.y) <= PICKUP_RANGE;
    UISystem.showTooltip(hovered.item, e.clientX, e.clientY, canGrab ? 'ドラッグで拾う' : 'もう少し近づくと拾えます');
    return;
  }
  UISystem.hideTooltip();
  let best = 22;
  let id = 0;
  for (const enemy of state.enemies) {
    if (!Pathfinding.isTileExplored(enemy.x, enemy.y)) continue;
    const d = dist(mouse.worldX, mouse.worldY, enemy.x, enemy.y) - enemy.r;
    if (d < best) {
      best = d;
      id = enemy.id;
    }
  }
  state.hoverEnemyId = id;
}

function onPointerEnd(e: PointerEvent) {
  if (e.pointerId === stick.id) releaseStick();
  if (e.pointerType !== 'touch') mouse.down = false;
  if (dragState.active && e.pointerId === dragState.pointerId) {
    if (e.type === 'pointercancel') InventoryDnD.cancel();
    else InventoryDnD.onRelease(e);
  }
}

function onKeyDown(e: KeyboardEvent) {
  keys.add(e.code);
  if (e.repeat) return;

  const closeOpen = () => {
    InventoryDnD.cancel();
    if (state.modalOpen === 'chest') claimChestReward();
    else if (state.modalOpen === 'floor') cancelFloorMove();
    else if (state.modalOpen) UISystem.closeAllModals();
    else if (useGameStore.getState().bagOpen) useGameStore.setState({ bagOpen: false });
  };

  if (e.code === 'Escape' || e.code === 'Space') {
    if (state.modalOpen || useGameStore.getState().bagOpen) {
      e.preventDefault();
      closeOpen();
      return;
    }
    if (e.code === 'Escape' && state.mode === 'play') UISystem.openModal('menu');
    return;
  }
  if (state.mode !== 'play') return;
  if (e.code === 'KeyE') {
    if (state.modalOpen === 'storage') closeOpen();
    else if (state.modalOpen === 'shop' || state.modalOpen === 'pet' || state.modalOpen === 'rack' || state.modalOpen === 'codex') UISystem.closeAllModals();
    else getInteraction()?.run();
    return;
  }
  if (e.code === 'KeyQ') {
    if (!state.modalOpen) InventoryDnD.eatSelectedCan();
    return;
  }
  if (state.modalOpen) return;
  const slot = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
  if (slot >= 0) selectSlot(slot);
}

function selectSlot(slot: number) {
  if (slot !== state.activeSlot) AudioSystem.play('equip', { vol: 0.6 });
  state.activeSlot = slot;
  UISystem.renderInventory();
}

export function cancelFloorMove() {
  UISystem.closeAllModals();
  state.stairsCd = 1.4;
}

const VIEWPORT = 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
const isPageZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
let resetTimer: ReturnType<typeof setTimeout> | undefined;

/** iOS の Safari は、viewport の指定を書き直すと拡大が解けることがある */
export function resetPageZoom() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  clearTimeout(resetTimer);
  meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
  resetTimer = setTimeout(() => {
    meta.content = VIEWPORT;
    window.scrollTo(0, 0);
  }, 50);
}

/** クリックを使わず、Pointer Events だけで操作する場所 */
function ownsTouch(target: EventTarget | null) {
  if (target === canvas) return true;
  const el = target instanceof Element ? target : null;
  if (!el) return false;
  if (el.closest('[data-touch-owned]')) return true;
  // ロッカーの枠は一覧のスクロールにも使う
  return !!el.closest('[data-slot-source]') && !el.closest('.touch-pan-y');
}

/** スティックとスキルを同時に触っても、ブラウザがピンチ操作と受け取らないようにする */
function lockPageZoom(signal: AbortSignal) {
  const opt = { passive: false, signal };
  let recovering = false;
  const stop = (e: Event) => {
    if (!recovering && e.cancelable) e.preventDefault();
  };

  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(type, stop, opt);
  document.addEventListener('touchstart', e => {
    // 触り始めた時点で拡大されていたときだけ、つまんで戻す操作を通す
    if (e.touches.length === e.changedTouches.length) recovering = state.touch && isPageZoomed();
    if (ownsTouch(e.target)) stop(e);
  }, opt);
  document.addEventListener('touchmove', e => {
    const scale = (e as TouchEvent & { scale?: number }).scale ?? 1;
    if (e.touches.length > 1 || scale !== 1 || ownsTouch(e.target)) stop(e);
  }, opt);
  // touchstart を止めた場所でも音が鳴り出すようにする
  document.addEventListener('touchend', () => { if (AudioSystem.ctx) AudioSystem.init(); }, { signal });

  const view = window.visualViewport;
  if (!view) return;
  let tried = false;
  const sync = () => {
    const zoomed = state.touch && isPageZoomed();
    document.documentElement.toggleAttribute('data-zoomed', zoomed);
    UISystem.setPageZoom(zoomed ? { x: view.offsetLeft + view.width / 2, y: view.offsetTop + view.height / 2, scale: view.scale } : null);
    if (zoomed && !tried) resetPageZoom();
    tried = zoomed;
  };
  view.addEventListener('resize', sync, { signal });
  view.addEventListener('scroll', sync, { signal });
  sync();
  signal.addEventListener('abort', () => {
    clearTimeout(resetTimer);
    document.querySelector<HTMLMetaElement>('meta[name="viewport"]')?.setAttribute('content', VIEWPORT);
    document.documentElement.removeAttribute('data-zoomed');
  });
}

export function attachInput() {
  const ac = new AbortController();
  const opt = { signal: ac.signal };
  if (window.matchMedia('(pointer: coarse)').matches) UISystem.setTouch();

  lockPageZoom(ac.signal);
  window.addEventListener('resize', resizeCanvas, opt);
  window.addEventListener('pointerdown', onPointerDown, opt);
  window.addEventListener('pointermove', onPointerMove, opt);
  window.addEventListener('pointerup', onPointerEnd, opt);
  window.addEventListener('pointercancel', onPointerEnd, opt);
  window.addEventListener('contextmenu', e => e.preventDefault(), opt);
  window.addEventListener('keydown', onKeyDown, opt);
  window.addEventListener('keyup', e => keys.delete(e.code), opt);
  window.addEventListener('wheel', e => {
    if (state.mode === 'play' && !state.modalOpen) selectSlot((state.activeSlot + (e.deltaY > 0 ? 1 : 3)) % 4);
  }, opt);
  // 別ウィンドウへ移った間に離したキーが押しっぱなし扱いになるのを防ぐ
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
  }, opt);
  // ブラウザに止められた BGM を、次の操作で鳴らし直す
  window.addEventListener('pointerup', () => { if (AudioSystem.bgm) AudioSystem.init(); }, opt);
  document.addEventListener('visibilitychange', () => AudioSystem.setHidden(document.hidden), opt);
  // 固定枠と全画面が切り替わったときも描画サイズを合わせる
  const observer = new ResizeObserver(() => resizeCanvas());
  observer.observe(canvas);
  return () => {
    observer.disconnect();
    ac.abort();
  };
}
