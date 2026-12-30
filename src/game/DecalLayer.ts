import { MAP_H, MAP_W, TILE } from './constants.ts';

/** 床に破片と残骸を焼き付けるオフスクリーンCanvas */
export const DecalLayer = {
  canvas: null as HTMLCanvasElement | null,
  ctx: null as CanvasRenderingContext2D | null,

  init() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = MAP_W * TILE;
    this.canvas.height = MAP_H * TILE;
    this.ctx = this.canvas.getContext('2d');
  },

  clear() {
    if (!this.ctx) this.init();
    this.ctx?.clearRect(0, 0, MAP_W * TILE, MAP_H * TILE);
  },

  stampRect(x: number, y: number, size: number, color: string, alpha = 0.72) {
    if (!this.ctx) return;
    this.ctx.save();
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.floor(x), Math.floor(y), size, size);
    this.ctx.restore();
  },

  stampScorch(x: number, y: number, radius: number) {
    if (!this.ctx) return;
    this.ctx.save();
    this.ctx.globalAlpha = 0.45;
    this.ctx.fillStyle = '#09090b';
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  },
};
