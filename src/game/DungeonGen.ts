import { BOSS_MID_X, MAJOR_BOSS_MAP, MID_BOSS_MAP } from '../data/bossMaps.ts';
import type { Point, Room, Tile } from '../types/index.ts';
import { MAP_H, MAP_W, TILE, TILE_FLOOR, TILE_RETURN, TILE_STAIRS, TILE_VOID, TILE_WALL, dist, randInt } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EntitySystem } from './EntitySystem.ts';
import { ItemFactory } from './ItemFactory.ts';
import { state } from './state.ts';

const grid = (v: number) => Array.from({ length: MAP_H }, () => Array<number>(MAP_W).fill(v));

/** 序盤は部屋を少なく大きく、深い階ほど部屋数と迷路寄りにする */
function floorScale(floor: number) {
  if (floor <= 4) return { cells: 5, minRoom: 8, maxRoom: 9, mega: 0, loops: 0, arch: ['standard', 'pillars4', 'standard'] };
  if (floor <= 9) return { cells: 7, minRoom: 8, maxRoom: 10, mega: 1, loops: 1, arch: ['pillars4', 'centerBlock', 'partition', 'standard'] };
  if (floor <= 14) return { cells: 8, minRoom: 8, maxRoom: 10, mega: 1, loops: 1, arch: ['partition', 'centerBlock', 'pillars4', 'lshape'] };
  if (floor <= 19) return { cells: 9, minRoom: 7, maxRoom: 9, mega: 1, loops: 2, arch: ['partition', 'lshape', 'centerBlock', 'partition'] };
  return { cells: 10, minRoom: 8, maxRoom: 10, mega: 2, loops: 2, arch: ['pillars4', 'centerBlock', 'lshape', 'partition', 'standard'] };
}

/** フロアの中身を空にする */
function resetFloor() {
  DecalLayer.clear();
  Object.assign(state, {
    map: grid(TILE_VOID), zoneMap: grid(-1), floorStyleMap: grid(0), exploredZones: new Set<number>(),
    rooms: [], doors: [], torches: [], hubFacilities: [], props: [], traps: [], chests: [], enemies: [], projectiles: [],
    drops: [], debris: [], slashes: [], shockZones: [], skillFx: [], skillMotion: null, texts: [], burstQueue: [], waveCd: 0,
  });
}

/** 各メソッドはプレイヤーの開始位置を返す */
export const DungeonGen = {
  wrapWallsAroundFloors() {
    for (let y = 1; y < MAP_H - 1; y++) {
      for (let x = 1; x < MAP_W - 1; x++) {
        if (state.map[y][x] !== TILE_VOID) continue;
        let adj = false;
        for (let dy = -1; dy <= 1 && !adj; dy++) {
          for (let dx = -1; dx <= 1 && !adj; dx++) {
            if (state.map[y + dy][x + dx] === TILE_FLOOR) adj = true;
          }
        }
        if (adj) state.map[y][x] = TILE_WALL;
      }
    }
  },

  generateHub(): Point {
    resetFloor();
    state.exploredZones.add(0);

    const rw = 16;
    const rh = 12;
    const rx = Math.floor((MAP_W - rw) / 2);
    const ry = Math.floor((MAP_H - rh) / 2);
    const cx = Math.floor(rx + rw / 2);
    const cy = Math.floor(ry + rh / 2);

    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        state.map[y][x] = TILE_FLOOR;
        state.zoneMap[y][x] = 0;
        state.floorStyleMap[y][x] = (x === rx || x === rx + rw - 1 || y === ry || y === ry + rh - 1) ? 2 : 0;
      }
    }
    this.wrapWallsAroundFloors();

    state.map[ry + 1][cx] = TILE_STAIRS;
    state.torches.push(
      { x: (rx + 1) * TILE + 16, y: (ry + 1) * TILE + 16 },
      { x: (rx + rw - 2) * TILE + 16, y: (ry + 1) * TILE + 16 },
      { x: (rx + 1) * TILE + 16, y: (ry + rh - 2) * TILE + 16 },
      { x: (rx + rw - 2) * TILE + 16, y: (ry + rh - 2) * TILE + 16 }
    );

    state.hubFacilities.push(
      { type: 'campfire', x: (rx + 3) * TILE + 16, y: cy * TILE + 16, label: '焚き火（HP・ST回復）', healCd: 0 },
      { type: 'vending', x: (rx + rw - 4) * TILE + 16, y: cy * TILE + 16, label: '自販機' },
      { type: 'locker', x: (cx - 3) * TILE + 16, y: (ry + rh - 2) * TILE + 16, label: '保管ロッカー' },
      { type: 'petStation', x: (cx + 3) * TILE + 16, y: (ry + rh - 2) * TILE + 16, label: 'ペットカプセル' },
      { type: 'testGate', x: (rx + 2) * TILE + 16, y: (ry + 2) * TILE + 16, label: 'テストルーム' }
    );

    state.props.push(
      { x: (rx + 2) * TILE + 16, y: (ry + rh - 3) * TILE + 16, hp: 18, type: 'crate' },
      { x: (rx + rw - 3) * TILE + 16, y: (ry + rh - 3) * TILE + 16, hp: 18, type: 'crate' }
    );

    const shopTier = Math.max(1, state.maxFloor);
    state.shopItems = [
      { item: ItemFactory.createWeapon(shopTier, null, Math.random() < 0.35 ? 'unique' : 'rare'), price: 45 + shopTier * 20, sold: false },
      { item: ItemFactory.createFood(shopTier, 'energy'), price: 25 + shopTier * 5, sold: false },
      { item: ItemFactory.createFood(shopTier, 'ramen'), price: 25 + shopTier * 5, sold: false },
      { item: ItemFactory.createFood(shopTier, 'canned'), price: 18 + shopTier * 4, sold: false },
    ];

    return { x: cx * TILE + 16, y: cy * TILE + 16 };
  },

  spawnTestEnemies() {
    const spots = state.rooms[0];
    if (!spots) return;
    const kinds = ['scrapper', 'welder', 'heavy', 'drone', 'spitter', 'bomber', 'sniper', 'mimic'] as const;
    const pts = [
      [spots.cx + 3, spots.cy - 2],
      [spots.cx + 4, spots.cy + 1],
      [spots.cx + 2, spots.cy + 3],
      [spots.cx - 3, spots.cy + 2],
      [spots.cx + 5, spots.cy - 1],
      [spots.cx - 4, spots.cy - 1],
      [spots.cx - 2, spots.cy + 3],
      [spots.cx + 1, spots.cy - 3],
    ];
    pts.forEach(([tx, ty], i) => EntitySystem.spawnEnemy(tx * TILE + 16, ty * TILE + 16, 1, kinds[i]));
  },

  /** 工具と敵を試す試験場。進行用の階ではない */
  generateTestRoom(): Point {
    resetFloor();
    state.exploredZones.add(0);

    const rw = 18;
    const rh = 14;
    const rx = Math.floor((MAP_W - rw) / 2);
    const ry = Math.floor((MAP_H - rh) / 2);
    const cx = Math.floor(rx + rw / 2);
    const cy = Math.floor(ry + rh / 2);

    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        state.map[y][x] = TILE_FLOOR;
        state.zoneMap[y][x] = 0;
        state.floorStyleMap[y][x] = (x === rx || x === rx + rw - 1 || y === ry || y === ry + rh - 1) ? 2 : 1;
      }
    }

    // 鉄扉の向こうに小さな確認用の部屋を付ける
    const sideX = rx + rw;
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = sideX + 1; x <= sideX + 5; x++) {
        state.map[y][x] = TILE_FLOOR;
        state.zoneMap[y][x] = 1;
        state.floorStyleMap[y][x] = 1;
      }
    }
    this.wrapWallsAroundFloors();
    for (const ty of [cy - 1, cy]) {
      state.map[ty][sideX] = TILE_FLOOR;
      state.zoneMap[ty][sideX] = 0;
      state.floorStyleMap[ty][sideX] = 1;
    }

    state.rooms.push({
      id: 0, isMega: false, arch: 'standard', floorStyle: 1, cells: [0],
      x: rx, y: ry, w: rw, h: rh, cx, cy,
    });
    state.doors.push({
      tiles: [{ tx: sideX, ty: cy - 1 }, { tx: sideX, ty: cy }],
      x: sideX * TILE,
      y: cy * TILE,
      horizontal: false,
      zoneA: 0,
      zoneB: 1,
      open: false,
    });

    state.map[ry + 1][cx] = TILE_RETURN;
    state.torches.push(
      { x: (rx + 1) * TILE + 16, y: (ry + 1) * TILE + 16 },
      { x: (rx + rw - 2) * TILE + 16, y: (ry + 1) * TILE + 16 },
      { x: (rx + 1) * TILE + 16, y: (ry + rh - 2) * TILE + 16 },
      { x: (rx + rw - 2) * TILE + 16, y: (ry + rh - 2) * TILE + 16 }
    );
    state.hubFacilities.push(
      { type: 'campfire', x: (rx + 3) * TILE + 16, y: cy * TILE + 16, label: '焚き火（HP・ST回復）', healCd: 0 },
      { type: 'rack', x: (rx + rw - 4) * TILE + 16, y: cy * TILE + 16, label: '工具棚' }
    );
    state.props.push(
      { x: (rx + 4) * TILE + 16, y: (ry + rh - 3) * TILE + 16, hp: 18, type: 'crate' },
      { x: (rx + 6) * TILE + 16, y: (ry + rh - 3) * TILE + 16, hp: 22, type: 'barrel' }
    );
    this.spawnTestEnemies();
    return { x: cx * TILE + 16, y: (cy + 2) * TILE + 16 };
  },

  /** 5Fごとの中ボス階・10Fごとの大ボス階。形は data/bossMaps.ts で決める */
  generateBossFloor(floor: number, isMajor: boolean): Point {
    resetFloor();
    const def = isMajor ? MAJOR_BOSS_MAP : MID_BOSS_MAP;
    const each = (x0: number, y0: number, w: number, h: number, fn: (x: number, y: number) => void) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) fn(x, y);
    };

    for (const [x0, y0, w, h, zone, style] of def.rects) {
      each(x0, y0, w, h, (x, y) => {
        state.map[y][x] = TILE_FLOOR;
        state.zoneMap[y][x] = zone;
        state.floorStyleMap[y][x] = style;
      });
    }
    for (const [x0, y0, w, h, style] of def.styles) each(x0, y0, w, h, (x, y) => { state.floorStyleMap[y][x] = style; });
    for (const [x0, y0, w, h] of def.voids) {
      each(x0, y0, w, h, (x, y) => {
        state.map[y][x] = TILE_VOID;
        state.zoneMap[y][x] = -1;
      });
    }
    for (const [x, y] of def.pillars) state.map[y][x] = TILE_WALL;
    for (const [ty, zoneA, zoneB] of def.gates) {
      state.doors.push({
        tiles: [{ tx: BOSS_MID_X - 1, ty }, { tx: BOSS_MID_X, ty }],
        x: BOSS_MID_X * TILE,
        y: ty * TILE + TILE / 2,
        horizontal: true,
        zoneA,
        zoneB,
        open: false,
      });
    }
    this.wrapWallsAroundFloors();
    state.map[def.returnY][BOSS_MID_X] = TILE_RETURN;
    state.map[def.stairsY][BOSS_MID_X] = TILE_STAIRS;

    for (const [x, y] of def.torches) state.torches.push({ x: x * TILE + 16, y: y * TILE + 16 });
    for (const [x, y, hp, type] of def.props) state.props.push({ x: x * TILE + 16, y: y * TILE + 16, hp, type });
    EntitySystem.spawnBoss(BOSS_MID_X * TILE, def.bossY * TILE + 16, floor, isMajor);
    return { x: BOSS_MID_X * TILE, y: def.startY * TILE + 16 };
  },

  generate(floor: number): Point {
    if (floor > 0 && floor % 5 === 0) return this.generateBossFloor(floor, floor % 10 === 0);
    resetFloor();

    // 4×3の区画グリッド（1セル = 12×12タイル）
    const COLS = 4;
    const ROWS = 3;
    const CELL_W = 12;
    const CELL_H = 12;
    const scale = floorScale(floor);
    const targetCells = scale.cells;

    const cellGrid = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
    const cells: { gx: number; gy: number; cellId: number }[] = [];
    const rawEdges: [number, number][] = [];
    const rawEdgeSet = new Set<string>();
    const addRawEdge = (a: number, b: number) => {
      const k = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (!rawEdgeSet.has(k)) {
        rawEdgeSet.add(k);
        rawEdges.push([a, b]);
      }
    };

    const startGx = randInt(0, COLS - 1);
    const startGy = randInt(0, ROWS - 1);
    cellGrid[startGy][startGx] = 0;
    cells.push({ gx: startGx, gy: startGy, cellId: 0 });

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let guard = 0;
    while (cells.length < targetCells && guard++ < 240) {
      const base = cells[randInt(0, cells.length - 1)];
      const [dx, dy] = dirs[randInt(0, 3)];
      const ngx = base.gx + dx;
      const ngy = base.gy + dy;
      if (ngx < 0 || ngy < 0 || ngx >= COLS || ngy >= ROWS) continue;
      if (cellGrid[ngy][ngx] !== -1) continue;
      const nid = cells.length;
      cellGrid[ngy][ngx] = nid;
      cells.push({ gx: ngx, gy: ngy, cellId: nid });
      addRawEdge(base.cellId, nid);
    }

    // ループ通路候補を追加
    let extraLoops = 0;
    for (const c of cells) {
      if (extraLoops >= scale.loops) break;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const ngx = c.gx + dx;
        const ngy = c.gy + dy;
        if (ngx < COLS && ngy < ROWS && cellGrid[ngy][ngx] !== -1) {
          const otherId = cellGrid[ngy][ngx];
          const k = c.cellId < otherId ? `${c.cellId}-${otherId}` : `${otherId}-${c.cellId}`;
          if (!rawEdgeSet.has(k) && Math.random() < 0.35) {
            addRawEdge(c.cellId, otherId);
            extraLoops++;
          }
        }
      }
    }

    // 隣接する2セルを連結して「大広間（メガルーム）」を1〜2箇所作成
    const cellToRoom = Array(cells.length).fill(-1);
    const usedForMerge = new Set([0]);
    const shuffledEdges = [...rawEdges].sort(() => Math.random() - 0.5);
    let megaCount = 0;
    const maxMega = scale.mega;

    for (const [a, b] of shuffledEdges) {
      if (megaCount >= maxMega) break;
      if (usedForMerge.has(a) || usedForMerge.has(b)) continue;
      usedForMerge.add(a);
      usedForMerge.add(b);
      const ca = cells[a];
      const cb = cells[b];
      const minGx = Math.min(ca.gx, cb.gx);
      const minGy = Math.min(ca.gy, cb.gy);
      const horiz = ca.gy === cb.gy;

      const rid = state.rooms.length;
      const x = minGx * CELL_W + 2;
      const y = minGy * CELL_H + 2;
      const w = horiz ? CELL_W * 2 - 4 : randInt(7, 8);
      const h = horiz ? randInt(7, 8) : CELL_H * 2 - 4;
      const room = {
        id: rid,
        isMega: true,
        horiz,
        arch: 'megaHall',
        floorStyle: Math.random() < 0.5 ? 1 : 2,
        cells: [a, b],
        x,
        y,
        w,
        h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2),
      };
      state.rooms.push(room);
      cellToRoom[a] = rid;
      cellToRoom[b] = rid;
      megaCount++;
    }

    // 残りのセルを単独部屋として生成
    const archPool = scale.arch;
    for (const c of cells) {
      if (cellToRoom[c.cellId] !== -1) continue;
      const rid = state.rooms.length;
      const isStart = c.cellId === 0;
      const arch = isStart ? 'standard' : archPool[randInt(0, archPool.length - 1)];
      const minSize = Math.max(scale.minRoom, (arch === 'pillars4' || arch === 'centerBlock' || arch === 'lshape') ? 7 : scale.minRoom);
      const maxSize = Math.max(minSize, scale.maxRoom);
      const w = randInt(minSize, maxSize);
      const h = randInt(minSize, maxSize);
      const x = c.gx * CELL_W + randInt(2, Math.max(2, CELL_W - w - 2));
      const y = c.gy * CELL_H + randInt(2, Math.max(2, CELL_H - h - 2));

      const room = {
        id: rid,
        isMega: false,
        arch,
        floorStyle: isStart ? 0 : randInt(0, 2),
        cells: [c.cellId],
        x,
        y,
        w,
        h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2),
      };
      state.rooms.push(room);
      cellToRoom[c.cellId] = rid;
    }

    for (const r of state.rooms) {
      for (let ry = r.y; ry < r.y + r.h; ry++) {
        for (let rx = r.x; rx < r.x + r.w; rx++) {
          state.map[ry][rx] = TILE_FLOOR;
          state.zoneMap[ry][rx] = r.id;
          state.floorStyleMap[ry][rx] = r.floorStyle;
        }
      }
    }

    const roomEdges: [number, number][] = [];
    const roomEdgeSet = new Set<string>();
    const protectedTiles = new Set<string>();
    const markProtected = (tx: number, ty: number, radius = 2) => {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          protectedTiles.add(`${tx + dx},${ty + dy}`);
        }
      }
    };

    let nextZoneId = state.rooms.length;
    const carveCorridor = (tx: number, ty: number, zid: number) => {
      if (tx <= 0 || ty <= 0 || tx >= MAP_W - 1 || ty >= MAP_H - 1) return;
      if (state.zoneMap[ty][tx] === -1) {
        state.map[ty][tx] = TILE_FLOOR;
        state.zoneMap[ty][tx] = zid;
        state.floorStyleMap[ty][tx] = 0;
      }
    };
    const addGate = (tiles: Tile[], horizontal: boolean, zoneA: number, zoneB: number) => {
      const cx = tiles.reduce((s, t) => s + t.tx * TILE + TILE / 2, 0) / tiles.length;
      const cy = tiles.reduce((s, t) => s + t.ty * TILE + TILE / 2, 0) / tiles.length;
      for (const t of tiles) markProtected(t.tx, t.ty, 2);
      state.doors.push({
        tiles,
        x: cx,
        y: cy,
        horizontal,
        zoneA,
        zoneB,
        open: false,
      });
    };

    for (const [cA, cB] of rawEdges) {
      const rA = cellToRoom[cA];
      const rB = cellToRoom[cB];
      if (rA === rB) continue;
      const rk = rA < rB ? `${rA}-${rB}` : `${rB}-${rA}`;
      if (roomEdgeSet.has(rk)) continue;
      roomEdgeSet.add(rk);
      roomEdges.push([rA, rB]);

      let cell1 = cells[cA];
      let cell2 = cells[cB];
      let room1 = state.rooms[rA];
      let room2 = state.rooms[rB];
      const zid = nextZoneId++;

      if (cell1.gy === cell2.gy) {
        if (cell1.gx > cell2.gx) { [cell1, cell2] = [cell2, cell1]; [room1, room2] = [room2, room1]; }
        const r1Right = room1.x + room1.w - 1;
        const r2Left = room2.x;
        const yMin1 = Math.max(room1.y + 1, cell1.gy * CELL_H + 2);
        const yMax1 = Math.min(room1.y + room1.h - 3, (cell1.gy + 1) * CELL_H - 4);
        const yMin2 = Math.max(room2.y + 1, cell2.gy * CELL_H + 2);
        const yMax2 = Math.min(room2.y + room2.h - 3, (cell2.gy + 1) * CELL_H - 4);
        const ovMin = Math.max(yMin1, yMin2);
        const ovMax = Math.min(yMax1, yMax2);
        const yA = ovMax >= ovMin ? randInt(ovMin, ovMax) : randInt(Math.min(yMin1, yMax1), Math.max(yMin1, yMax1));
        const yB = ovMax >= ovMin ? yA : randInt(Math.min(yMin2, yMax2), Math.max(yMin2, yMax2));
        const midX = Math.floor((r1Right + 1 + r2Left) / 2);

        for (let x = r1Right + 1; x <= midX; x++) {
          carveCorridor(x, yA, zid);
          carveCorridor(x, yA + 1, zid);
        }
        for (let y = Math.min(yA, yB); y <= Math.max(yA, yB) + 1; y++) {
          carveCorridor(midX - 1, y, zid);
          carveCorridor(midX, y, zid);
        }
        for (let x = midX; x <= r2Left - 1; x++) {
          carveCorridor(x, yB, zid);
          carveCorridor(x, yB + 1, zid);
        }
        addGate([{ tx: r1Right + 1, ty: yA }, { tx: r1Right + 1, ty: yA + 1 }], false, room1.id, zid);
        addGate([{ tx: r2Left - 1, ty: yB }, { tx: r2Left - 1, ty: yB + 1 }], false, room2.id, zid);
      } else {
        if (cell1.gy > cell2.gy) { [cell1, cell2] = [cell2, cell1]; [room1, room2] = [room2, room1]; }
        const r1Bot = room1.y + room1.h - 1;
        const r2Top = room2.y;
        const xMin1 = Math.max(room1.x + 1, cell1.gx * CELL_W + 2);
        const xMax1 = Math.min(room1.x + room1.w - 3, (cell1.gx + 1) * CELL_W - 4);
        const xMin2 = Math.max(room2.x + 1, cell2.gx * CELL_W + 2);
        const xMax2 = Math.min(room2.x + room2.w - 3, (cell2.gx + 1) * CELL_W - 4);
        const ovMin = Math.max(xMin1, xMin2);
        const ovMax = Math.min(xMax1, xMax2);
        const xA = ovMax >= ovMin ? randInt(ovMin, ovMax) : randInt(Math.min(xMin1, xMax1), Math.max(xMin1, xMax1));
        const xB = ovMax >= ovMin ? xA : randInt(Math.min(xMin2, xMax2), Math.max(xMin2, xMax2));
        const midY = Math.floor((r1Bot + 1 + r2Top) / 2);

        for (let y = r1Bot + 1; y <= midY; y++) {
          carveCorridor(xA, y, zid);
          carveCorridor(xA + 1, y, zid);
        }
        for (let x = Math.min(xA, xB); x <= Math.max(xA, xB) + 1; x++) {
          carveCorridor(x, midY - 1, zid);
          carveCorridor(x, midY, zid);
        }
        for (let y = midY; y <= r2Top - 1; y++) {
          carveCorridor(xB, y, zid);
          carveCorridor(xB + 1, y, zid);
        }
        addGate([{ tx: xA, ty: r1Bot + 1 }, { tx: xA + 1, ty: r1Bot + 1 }], true, room1.id, zid);
        addGate([{ tx: xB, ty: r2Top - 1 }, { tx: xB + 1, ty: r2Top - 1 }], true, room2.id, zid);
      }
    }

    const startRoomId = cellToRoom[0];
    const adjList = Array.from({ length: state.rooms.length }, (): number[] => []);
    for (const [a, b] of roomEdges) {
      adjList[a].push(b);
      adjList[b].push(a);
    }
    const distRoom = Array(state.rooms.length).fill(-1);
    const q = [startRoomId];
    distRoom[startRoomId] = 0;
    let farthestId = startRoomId;
    while (q.length > 0) {
      const cur = q.shift()!;
      if (distRoom[cur] > distRoom[farthestId]) farthestId = cur;
      for (const nxt of adjList[cur]) {
        if (distRoom[nxt] === -1) {
          distRoom[nxt] = distRoom[cur] + 1;
          q.push(nxt);
        }
      }
    }

    const startRoom = state.rooms[startRoomId];
    const endRoom = state.rooms[farthestId];
    markProtected(startRoom.cx, startRoom.cy, 2);
    markProtected(endRoom.cx, endRoom.cy, 2);

    const canBlock = (tx: number, ty: number) => {
      if (protectedTiles.has(`${tx},${ty}`)) return false;
      return state.map[ty] && state.map[ty][tx] === TILE_FLOOR;
    };
    const placePillar = (tx: number, ty: number, makeVoid = false) => {
      if (!canBlock(tx, ty)) return;
      state.map[ty][tx] = makeVoid ? TILE_VOID : TILE_WALL;
      if (makeVoid) state.zoneMap[ty][tx] = -1;
    };

    for (const r of state.rooms) {
      if (r.id === startRoomId) continue;

      if (r.isMega) {
        if (r.horiz) {
          for (let x = r.x + 3; x <= r.x + r.w - 4; x += 4) {
            placePillar(x, r.y + 2);
            placePillar(x, r.y + r.h - 3);
          }
        } else {
          for (let y = r.y + 3; y <= r.y + r.h - 4; y += 4) {
            placePillar(r.x + 2, y);
            placePillar(r.x + r.w - 3, y);
          }
        }
      } else if (r.arch === 'pillars4' && r.w >= 7 && r.h >= 7) {
        placePillar(r.x + 2, r.y + 2);
        placePillar(r.x + r.w - 3, r.y + 2);
        placePillar(r.x + 2, r.y + r.h - 3);
        placePillar(r.x + r.w - 3, r.y + r.h - 3);
      } else if (r.arch === 'centerBlock' && r.id !== farthestId && r.w >= 7 && r.h >= 7) {
        for (let dy = 0; dy <= 1; dy++) {
          for (let dx = 0; dx <= 1; dx++) {
            placePillar(r.cx - 1 + dx, r.cy - 1 + dy);
          }
        }
      } else if (r.arch === 'lshape' && r.w >= 7 && r.h >= 7) {
        const corners = [
          { x0: r.x, y0: r.y },
          { x0: r.x + r.w - 3, y0: r.y },
          { x0: r.x, y0: r.y + r.h - 3 },
          { x0: r.x + r.w - 3, y0: r.y + r.h - 3 },
        ].sort(() => Math.random() - 0.5);
        for (const c of corners) {
          let safe = true;
          for (let dy = 0; dy < 3 && safe; dy++) {
            for (let dx = 0; dx < 3 && safe; dx++) {
              if (!canBlock(c.x0 + dx, c.y0 + dy)) safe = false;
            }
          }
          if (safe) {
            for (let dy = 0; dy < 3; dy++) {
              for (let dx = 0; dx < 3; dx++) {
                placePillar(c.x0 + dx, c.y0 + dy, true);
              }
            }
            break;
          }
        }
      } else if (r.arch === 'partition' && r.w >= 6 && r.h >= 6) {
        if (Math.random() < 0.5) {
          for (let dx = -1; dx <= 1; dx++) placePillar(r.cx + dx, r.cy);
        } else {
          for (let dy = -1; dy <= 1; dy++) placePillar(r.cx, r.cy + dy);
        }
      }
    }

    this.wrapWallsAroundFloors();

    state.map[endRoom.cy][endRoom.cx] = TILE_STAIRS;
    const returnY = Math.max(startRoom.y + 1, startRoom.cy - 1);
    state.map[returnY][startRoom.cx] = TILE_RETURN;

    const pickFloorTileInRoom = (r: Room, minDistFromStart = 0) => {
      for (let tries = 0; tries < 25; tries++) {
        const tx = randInt(r.x + 1, r.x + r.w - 2);
        const ty = randInt(r.y + 1, r.y + r.h - 2);
        if (state.map[ty][tx] !== TILE_FLOOR) continue;
        const wx = tx * TILE + 16;
        const wy = ty * TILE + 16;
        if (minDistFromStart > 0 && dist(wx, wy, startRoom.cx * TILE + 16, startRoom.cy * TILE + 16) < minDistFromStart) continue;
        return { x: wx, y: wy };
      }
      return null;
    };

    state.rooms.forEach(r => {
      const corners = [
        [r.x + 1, r.y + 1],
        [r.x + r.w - 2, r.y + r.h - 2],
      ];
      for (const [tx, ty] of corners) {
        if (state.map[ty][tx] === TILE_FLOOR) {
          state.torches.push({ x: tx * TILE + 16, y: ty * TILE + 16 });
        }
      }

      const propCount = r.isMega ? randInt(4, 6) : randInt(2, 3);
      for (let p = 0; p < propCount; p++) {
        const pt = pickFloorTileInRoom(r, 64);
        if (!pt) continue;
        state.props.push({
          x: pt.x,
          y: pt.y,
          hp: 16 + floor * 4,
          type: Math.random() < 0.34 ? 'barrel' : 'crate',
        });
      }

      if (r.id !== startRoomId && floor >= 2) {
        const traps = randInt(0, r.isMega ? 2 : 1);
        const kinds = ['spike', 'oil', 'shock'] as const;
        for (let t = 0; t < traps; t++) {
          const pt = pickFloorTileInRoom(r, 80);
          if (!pt) continue;
          state.traps.push({ x: pt.x, y: pt.y, type: kinds[randInt(0, kinds.length - 1)], armed: true, cd: 0 });
        }
      }

      if (r.id === startRoomId) return;

      const baseEnemies = r.isMega ? randInt(4, 6) : randInt(2, 4);
      const enemyCount = baseEnemies + Math.min(3, Math.floor(floor / 2));
      for (let e = 0; e < enemyCount; e++) {
        const pt = pickFloorTileInRoom(r, 0);
        if (pt) EntitySystem.spawnEnemy(pt.x, pt.y, floor);
      }
    });

    if (Math.random() < 0.68) {
      const lootRooms = state.rooms.filter(r => r.id !== startRoomId);
      const room = lootRooms[randInt(0, Math.max(0, lootRooms.length - 1))];
      const pt = room ? pickFloorTileInRoom(room, 72) : null;
      if (pt) state.chests.push({ x: pt.x, y: pt.y, floor, isMajor: false, opened: false, scrap: true });
    }

    return { x: startRoom.cx * TILE + 16, y: startRoom.cy * TILE + 16 };
  },
};
