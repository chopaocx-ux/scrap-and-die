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

export function resizeCanvas() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  // スマホ横画面は縦が狭いので控えめにし、PCは一部屋が画面の主役になる距離にする
  zoom = canvas.height < 500 ? 1 : 1.85;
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
  mouse.x = clientX - rect.left;
  mouse.y = clientY - rect.top;
  refreshMouseWorld();
}

/** カメラが動いた分だけ、止まっているマウスのワールド座標も更新する */
export function refreshMouseWorld() {
  const w = screenToWorld(mouse.x, mouse.y);
  mouse.worldX = w.x;
  mouse.worldY = w.y;
}
