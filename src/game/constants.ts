export const TILE = 32;
/** PCで使う固定の表示枠（4:3） */
export const FRAME_W = 960;
export const FRAME_H = 720;
/** ダンジョンは区画グリッドで組む。部屋は区画の内側に余白を残して置く */
export const GRID_COLS = 4;
export const GRID_ROWS = 3;
export const CELL_SIZE = 14;
export const CELL_PAD = 2;
export const MAX_ROOM = CELL_SIZE - CELL_PAD * 2;
export const MAP_W = GRID_COLS * CELL_SIZE;
export const MAP_H = GRID_ROWS * CELL_SIZE;
/** 敵撃破・木箱破壊で回復オーブが落ちる確率 */
export const ORB_DROP_ENEMY = 0.5;
export const ORB_DROP_CRATE = 0.5;
/** 1秒あたりのST回復量。BOOST は速度アップ中 */
export const ST_REGEN = 18;
export const ST_REGEN_BOOST = 33;
export const BAG_SIZE = 9;
export const STORAGE_SIZE = 30;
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
