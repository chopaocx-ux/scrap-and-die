export const TILE = 32;
export const MAP_W = 48;
export const MAP_H = 36;
export const BAG_SIZE = 9;
export const PICKUP_RANGE = TILE * 3.5;

export const TILE_VOID = 0;
export const TILE_FLOOR = 1;
export const TILE_WALL = 2;
export const TILE_STAIRS = 3;
export const TILE_RETURN = 4;
/** ロビーから入る試験場。進行度には数えない */
export const FLOOR_TEST = -1;

export const rand = (min: number, max: number) => Math.random() * (max - min) + min;
export const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const dist = (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1);
