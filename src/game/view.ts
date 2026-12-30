import { FRAME_H, FRAME_W } from './constants.ts';
import { mouse, state } from './state.ts';

export let canvas: HTMLCanvasElement;
export let ctx: CanvasRenderingContext2D;
export let mmCtx: CanvasRenderingContext2D | null = null;
export let zoom = 1.25;

export function setCanvas(el: HTMLCanvasElement) {
  canvas = el;
  ctx = el.getContext('2d')!;
  resizeCanvas();
}

export function setMinimap(el: HTMLCanvasElement | null) {
  mmCtx = el ? el.getContext('2d') : null;
}

/** 枠をページに収める倍率。等倍より大きくはしない */
export function frameScale(viewW: number, viewH: number, margin = 24) {
  return Math.max(0.1, Math.min(1, (viewW - margin * 2) / FRAME_W, (viewH - margin * 2) / FRAME_H));
}

export function resizeCanvas() {
  // 固定枠の中では、枠が縮小表示されていても見える範囲を変えない
  const framed = !!canvas.closest?.('[data-framed]');
  const w = framed ? FRAME_W : canvas.clientWidth;
  const h = framed ? FRAME_H : canvas.clientHeight;
  if (framed && canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  // スマホ横画面は縦が狭いので控えめにし、PCは一部屋が画面の主役になる距離にする
  // 4:3の固定枠は横が狭いので、拠点の施設が収まるところまで少し引く
  zoom = framed ? 1.6 : canvas.height < 500 ? 1 : 1.85;
  if (state.player) centerCamera();
}

export function centerCamera() {
  state.camera.x = state.player.x - canvas.width / (2 * zoom);
  state.camera.y = state.player.y - canvas.height / (2 * zoom);
}

export function screenToWorld(sx: number, sy: number) {
  return { x: sx / zoom + state.camera.x, y: sy / zoom + state.camera.y };
}

export function updateMouse(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const sx = rect.width ? canvas.width / rect.width : 1;
  const sy = rect.height ? canvas.height / rect.height : 1;
  mouse.x = (clientX - rect.left) * sx;
  mouse.y = (clientY - rect.top) * sy;
  refreshMouseWorld();
}

/** カメラが動いた分だけ、止まっているマウスのワールド座標も更新する */
export function refreshMouseWorld() {
  const w = screenToWorld(mouse.x, mouse.y);
  mouse.worldX = w.x;
  mouse.worldY = w.y;
}
