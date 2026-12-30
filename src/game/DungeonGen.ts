import { BONUS_UNIQUE_RATE } from '../data/drops.ts';
import { ENEMIES, MIMIC_FLOOR, MIMIC_RATE } from '../data/enemies.ts';
import { BOSS_MAPS, BOSS_MID_X } from '../data/bossMaps.ts';
import { floorBandIndex } from '../data/floors.ts';
import { stageLayout } from '../data/stages.ts';
import { HUB_AREAS, HUB_BLOCKS, HUB_CRATES, HUB_LIFT, HUB_ORIGIN, HUB_RESIDENTS, HUB_SHOPS, HUB_START } from '../data/hub.ts';
import type { EnemyKind, Point, Room, Tile } from '../types/index.ts';
import { CELL_PAD, CELL_SIZE, GRID_COLS, GRID_ROWS, MAP_H, MAP_W, MAX_ROOM, TILE, TILE_FLOOR, TILE_RETURN, TILE_STAIRS, TILE_VOID, TILE_WALL, clamp, dist, randInt } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { EntitySystem } from './EntitySystem.ts';
import { resetHubSecret, shopFacility } from './HubSecret.ts';
import { ItemFactory } from './ItemFactory.ts';
import { state } from './state.ts';

let testShift = 0;
const grid = (v: number) => Array.from({ length: MAP_H }, () => Array<number>(MAP_W).fill(v));

/** 序盤は部屋を少なく大きく、深い階ほど部屋数と迷路寄りにする */
function floorScale(floor: number) {
  if (floor <= 4) return { cells: 5, minRoom: 8, maxRoom: 9, mega: 0, loops: 0, arch: ['standard', 'pillars4', 'standard'] };
  if (floor <= 9) return { cells: 7, minRoom: 8, maxRoom: 10, mega: 1, loops: 1, arch: ['pillars4', 'centerBlock', 'partition', 'standard'] };
  if (floor <= 14) return { cells: 8, minRoom: 8, maxRoom: 10, mega: 1, loops: 1, arch: ['partition', 'centerBlock', 'pillars4', 'lshape'] };
  if (floor <= 19) return { cells: 9, minRoom: 7, maxRoom: 9, mega: 1, loops: 2, arch: ['partition', 'lshape', 'centerBlock', 'partition'] };
  return { cells: 10, minRoom: 8, maxRoom: 10, mega: 2, loops: 2, arch: ['pillars4', 'centerBlock', 'lshape', 'partition', 'standard'] };
}

/** 床を置けるのはマップ外周から CELL_PAD マス内側だけ。外周には必ず外壁と埋めを残す */
const canCarve = (x: number, y: number) => x >= CELL_PAD && y >= CELL_PAD && x < MAP_W - CELL_PAD && y < MAP_H - CELL_PAD;

/** フロアの中身を空にする */
function resetFloor() {
  DecalLayer.clear();
  Object.assign(state, {
    map: grid(TILE_VOID), zoneMap: grid(-1), floorStyleMap: grid(0), exploredZones: new Set<number>(),
    rooms: [], doors: [], torches: [], hubFacilities: [], props: [], traps: [], chests: [], enemies: [], projectiles: [],
    drops: [], debris: [], slashes: [], shockZones: [], skillFx: [], skillMotion: null, texts: [], burstQueue: [], fields: [], waveCd: 0, bossZones: [], bossArena: null, bossGrace: false,
  });
}

/** 各メソッドはプレイヤーの開始位置を返す */
export const DungeonGen = {
  wrapWallsAroundFloors() {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (state.map[y][x] !== TILE_VOID) continue;
        let adj = false;
        for (let dy = -1; dy <= 1 && !adj; dy++) {
          for (let dx = -1; dx <= 1 && !adj; dx++) {
            if (state.map[y + dy]?.[x + dx] === TILE_FLOOR) adj = true;
          }
        }
        if (adj) state.map[y][x] = TILE_WALL;
      }
    }
  },

  generateHub(): Point {
    resetFloor();
    state.exploredZones.add(0);

    const at = (x: number, y: number) => ({ x: (HUB_ORIGIN.x + x) * TILE + 16, y: (HUB_ORIGIN.y + y) * TILE + 16 });
    const fill = (x0: number, y0: number, w: number, h: number, t: number) => {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          state.map[HUB_ORIGIN.y + y][HUB_ORIGIN.x + x] = t;
          state.zoneMap[HUB_ORIGIN.y + y][HUB_ORIGIN.x + x] = t === TILE_FLOOR ? 0 : -1;
        }
      }
    };
    for (const [x, y, w, h] of HUB_AREAS) fill(x, y, w, h, TILE_FLOOR);
    this.wrapWallsAroundFloors();
    for (const [, x, y, w, h] of HUB_BLOCKS) fill(x, y, w, h, TILE_WALL);
    state.map[HUB_ORIGIN.y + HUB_LIFT.y][HUB_ORIGIN.x + HUB_LIFT.x] = TILE_STAIRS;

    resetHubSecret();
    for (const s of HUB_SHOPS) {
      const f = shopFacility(s);
      // テストルームは開放するまで入れない
      if (f && (f.type !== 'testGate' || state.testRoomOpen)) state.hubFacilities.push(f);
    }
    HUB_RESIDENTS.forEach((r, who) => state.hubFacilities.push({ type: 'resident', ...at(r.x, r.y), label: r.name, who, talks: 0 }));
    for (const [x, y] of HUB_CRATES) state.props.push({ ...at(x, y), hp: 18, type: 'crate' });

    const shopTier = Math.max(1, state.maxFloor);
    state.shopItems = [
      { item: ItemFactory.createWeapon(shopTier, null, Math.random() < BONUS_UNIQUE_RATE ? 'unique' : 'rare'), price: 45 + shopTier * 20, sold: false },
      { item: ItemFactory.createFood(shopTier, 'energy'), price: 25 + shopTier * 5, sold: false },
      { item: ItemFactory.createFood(shopTier, 'ramen'), price: 25 + shopTier * 5, sold: false },
      { item: ItemFactory.createFood(shopTier, 'soup'), price: 12 + shopTier * 3, sold: false },
      { item: ItemFactory.createFood(shopTier, 'canned'), price: 18 + shopTier * 4, sold: false },
      { item: ItemFactory.createFood(shopTier, 'yakiniku'), price: 40 + shopTier * 8, sold: false },
    ];

    return at(HUB_START.x, HUB_START.y);
  },

  spawnTestEnemies() {
    const spots = state.rooms[0];
    if (!spots) return;
    // 湧くたびに顔ぶれをずらし、全種類を試せるようにする
    const kinds = Object.keys(ENEMIES) as EnemyKind[];
    const shift = testShift;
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
    testShift = (testShift + pts.length) % kinds.length;
    pts.forEach(([tx, ty], i) => EntitySystem.spawnEnemy(tx * TILE + 16, ty * TILE + 16, 1, kinds[(i + shift) % kinds.length]));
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
    const def = BOSS_MAPS[floorBandIndex(floor)][isMajor ? 1 : 0];
    // 固定マップ（48×36基準）をマップ中央へ寄せる
    const ox = Math.floor(MAP_W / 2) - BOSS_MID_X;
    const oy = Math.floor((MAP_H - 36) / 2);
    const midX = BOSS_MID_X + ox;
    const each = (x0: number, y0: number, w: number, h: number, fn: (x: number, y: number) => void) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) fn(x + ox, y + oy);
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
    for (const [x, y] of def.pillars) state.map[y + oy][x + ox] = TILE_WALL;
    for (const [gateY, zoneA, zoneB] of def.gates) {
      const ty = gateY + oy;
      // 広い通路でも鉄扉の横をすり抜けられないよう、両脇を壁でふさぐ
      for (let x = midX - 2; state.map[ty][x] === TILE_FLOOR; x--) state.map[ty][x] = TILE_WALL;
      for (let x = midX + 1; state.map[ty][x] === TILE_FLOOR; x++) state.map[ty][x] = TILE_WALL;
      state.doors.push({
        tiles: [{ tx: midX - 1, ty }, { tx: midX, ty }],
        x: midX * TILE,
        y: ty * TILE + TILE / 2,
        horizontal: true,
        zoneA,
        zoneB,
        open: false,
      });
    }
    this.wrapWallsAroundFloors();
    state.map[def.returnY + oy][midX] = TILE_RETURN;
    state.map[def.stairsY + oy][midX] = TILE_STAIRS;

    for (const [x, y] of def.torches) state.torches.push({ x: (x + ox) * TILE + 16, y: (y + oy) * TILE + 16 });
    for (const [x, y, hp, type] of def.props) state.props.push({ x: (x + ox) * TILE + 16, y: (y + oy) * TILE + 16, hp, type });
    const [ax, ay, aw, ah] = def.rects[def.rects.length - 1];
    state.bossArena = { x: (ax + ox) * TILE, y: (ay + oy) * TILE, w: aw * TILE, h: ah * TILE };
    EntitySystem.spawnBoss(midX * TILE, (def.bossY + oy) * TILE + 16, floor, isMajor);
    return { x: midX * TILE, y: (def.startY + oy) * TILE + 16 };
  },

  generate(floor: number): Point {
    if (floor > 0 && floor % 5 === 0) return this.generateBossFloor(floor, floor % 10 === 0);
    resetFloor();

    // 区画グリッド。各セルの四方に CELL_PAD マス空けるので、隣の部屋とは最低4マス離れる
    const COLS = GRID_COLS;
    const ROWS = GRID_ROWS;
    const CELL_W = CELL_SIZE;
    const CELL_H = CELL_SIZE;
    const scale = floorScale(floor);
    const layout = stageLayout(floor);
    const hub = layout?.grow === 'hub';
    const targetCells = Math.min(scale.cells, COLS * ROWS);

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

    const startGx = hub ? Math.floor(COLS / 2) - 1 : randInt(0, COLS - 1);
    const startGy = hub ? Math.floor(ROWS / 2) : randInt(0, ROWS - 1);
    cellGrid[startGy][startGx] = 0;
    cells.push({ gx: startGx, gy: startGy, cellId: 0 });

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (cells.length < targetCells) {
      const frontier: { base: number; gx: number; gy: number }[] = [];
      for (const base of cells) {
        for (const [dx, dy] of dirs) {
          const gx = base.gx + dx;
          const gy = base.gy + dy;
          if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS || cellGrid[gy][gx] !== -1) continue;
          let weight = 1;
          if (layout?.grow === 'wide' && dx !== 0) weight = 3;
          // 順路をたどるように、いちばん奥の区画から伸ばす
          if (layout?.grow === 'route' && base.cellId === cells.length - 1) weight = 12;
          // 中央広場の2区画から四方へ伸ばす
          if (hub && cells.length === 1 && dx !== 1) continue;
          if (hub && base.cellId <= 1) weight = 8;
          for (let i = 0; i < weight; i++) frontier.push({ base: base.cellId, gx, gy });
        }
      }
      if (!frontier.length) break;
      const { base, gx, gy } = frontier[randInt(0, frontier.length - 1)];
      const nid = cells.length;
      cellGrid[gy][gx] = nid;
      cells.push({ gx, gy, cellId: nid });
      addRawEdge(base, nid);
    }

    // 使った区画のかたまりをマップ中央へ寄せる
    const gxs = cells.map(c => c.gx);
    const gys = cells.map(c => c.gy);
    const spanX = Math.max(...gxs) - Math.min(...gxs) + 1;
    const spanY = Math.max(...gys) - Math.min(...gys) + 1;
    const shiftX = Math.floor((COLS - spanX) / 2) - Math.min(...gxs);
    const shiftY = Math.floor((ROWS - spanY) / 2) - Math.min(...gys);
    for (const row of cellGrid) row.fill(-1);
    for (const c of cells) {
      c.gx += shiftX;
      c.gy += shiftY;
      cellGrid[c.gy][c.gx] = c.cellId;
    }

    // 中央広場には、隣り合う区画をすべてつなぐ
    if (hub) {
      for (const c of cells.slice(0, 2)) {
        for (const [dx, dy] of dirs) {
          const other = cellGrid[c.gy + dy]?.[c.gx + dx] ?? -1;
          if (other > 1) addRawEdge(c.cellId, other);
        }
      }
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
          if (!rawEdgeSet.has(k) && Math.random() < (layout?.loopRate ?? 0.35)) {
            addRawEdge(c.cellId, otherId);
            extraLoops++;
          }
        }
      }
    }

    // 隣接する2セルを連結して「大広間（メガルーム）」を1〜2箇所作成
    const cellToRoom = Array(cells.length).fill(-1);
    const usedForMerge = new Set(hub ? [] : [0]);
    const shuffledEdges = [...rawEdges].sort(() => Math.random() - 0.5);
    // 横に広がるステージでは、横長の大広間を優先する
    if (layout?.grow === 'wide') shuffledEdges.sort(([a, b], [c, d]) => Number(cells[c].gy === cells[d].gy) - Number(cells[a].gy === cells[b].gy));
    if (hub) shuffledEdges.unshift([0, 1]);
    const styleShift = layout ? randInt(0, 2) : 0;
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
      const shortSide = layout ? layout.megaSide : Math.min(MAX_ROOM, randInt(Math.max(8, scale.minRoom), Math.max(8, scale.maxRoom)));
      const w = horiz ? CELL_W * 2 - CELL_PAD * 2 : shortSide;
      const h = horiz ? shortSide : CELL_H * 2 - CELL_PAD * 2;
      const x = minGx * CELL_W + (horiz ? CELL_PAD : Math.floor((CELL_W - w) / 2));
      const y = minGy * CELL_H + (horiz ? Math.floor((CELL_H - h) / 2) : CELL_PAD);
      const room = {
        id: rid,
        isMega: true,
        horiz,
        arch: 'megaHall',
        floorStyle: layout ? (hub && rid === 0 ? 0 : layout.megaStyle ?? (rid + styleShift) % 3) : Math.random() < 0.5 ? 1 : 2,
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
      const style = (rid + styleShift) % 3;
      const arch = isStart ? 'standard' : layout ? layout.arch[style] : archPool[randInt(0, archPool.length - 1)];
      const minSize = clamp(scale.minRoom, 7, MAX_ROOM);
      const maxSize = clamp(scale.maxRoom, minSize, MAX_ROOM);
      const w = layout ? layout.size[style][0] : randInt(minSize, maxSize);
      const h = layout ? randInt(layout.size[style][1], layout.size[style][2]) : randInt(minSize, maxSize);
      const centered = layout && layout.grow !== 'wide';
      const x = c.gx * CELL_W + (centered ? Math.floor((CELL_W - w) / 2) : randInt(CELL_PAD, CELL_W - w - CELL_PAD));
      const y = c.gy * CELL_H + (centered ? Math.floor((CELL_H - h) / 2) : randInt(CELL_PAD, CELL_H - h - CELL_PAD));

      const room = {
        id: rid,
        isMega: false,
        arch,
        floorStyle: layout ? style : isStart ? 0 : randInt(0, 2),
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
          if (!canCarve(rx, ry)) continue;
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
      if (!canCarve(tx, ty)) return;
      if (state.zoneMap[ty][tx] === -1) {
        state.map[ty][tx] = TILE_FLOOR;
        state.zoneMap[ty][tx] = zid;
        state.floorStyleMap[ty][tx] = 0;
      }
    };
    const addGate = (tiles: Tile[], horizontal: boolean, zoneA: number, zoneB: number) => {
      const cx = tiles.reduce((s, t) => s + t.tx * TILE + TILE / 2, 0) / tiles.length;
      const cy = tiles.reduce((s, t) => s + t.ty * TILE + TILE / 2, 0) / tiles.length;
      for (const t of tiles) markProtected(t.tx, t.ty, layout ? 1 : 2);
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

    /** 2マス幅の通路を通せる範囲。部屋の角と区画の余白を避ける */
    const gateRange = (start: number, size: number, cell: number): [number, number] => {
      const origin = cell * CELL_SIZE;
      return [Math.max(start + 1, origin + CELL_PAD + 1), Math.min(start + size - 3, origin + CELL_SIZE - CELL_PAD - 3)];
    };
    /** 重なりがあればまっすぐ通し、なければ互いに近い端どうしをつなぐ */
    const pickGates = ([min1, max1]: [number, number], [min2, max2]: [number, number]): [number, number] => {
      const lo = Math.max(min1, min2);
      const hi = Math.min(max1, max2);
      if (hi >= lo) {
        // 整った間取りのステージでは、区画の真ん中に通路を通す
        const v = layout ? Math.floor((lo + hi) / 2) : randInt(lo, hi);
        return [v, v];
      }
      return max1 < min2 ? [max1, min2] : [min1, max2];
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
        const [yA, yB] = pickGates(gateRange(room1.y, room1.h, cell1.gy), gateRange(room2.y, room2.h, cell2.gy));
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
        const [xA, xB] = pickGates(gateRange(room1.x, room1.w, cell1.gx), gateRange(room2.x, room2.w, cell2.gx));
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
    markProtected(startRoom.cx, startRoom.cy, layout ? 1 : 2);
    markProtected(endRoom.cx, endRoom.cy, layout && layout.grow !== 'wide' ? 1 : 2);

    const canBlock = (tx: number, ty: number) => {
      if (protectedTiles.has(`${tx},${ty}`)) return false;
      return state.map[ty] && state.map[ty][tx] === TILE_FLOOR;
    };
    const placePillar = (tx: number, ty: number, makeVoid = false) => {
      if (!canBlock(tx, ty)) return;
      state.map[ty][tx] = makeVoid ? TILE_VOID : TILE_WALL;
      if (makeVoid) state.zoneMap[ty][tx] = -1;
    };
    /** 複数マスの障害物は、欠けずに全部置けるときだけ置く */
    const placeBlock = (x0: number, y0: number, w: number, h: number) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (!canBlock(x, y)) return;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) placePillar(x, y);
    };

    for (const r of state.rooms) {
      if (layout) {
        // リフトのある部屋は中央を空ける
        const arch = r.id === startRoomId ? 'entry' : r.arch;
        for (const [bx, by, bw, bh] of layout.blocks(arch, r.w, r.h, r.isMega, r.id === farthestId)) placeBlock(r.x + bx, r.y + by, bw, bh);
        continue;
      }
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
        placeBlock(r.cx - 1, r.cy - 1, 2, 2);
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
        if (Math.random() < 0.5) placeBlock(r.cx - 1, r.cy, 3, 1);
        else placeBlock(r.cx, r.cy - 1, 1, 3);
      }
    }

    // 開始位置から歩けない床が残ったら埋める
    const reached = grid(0);
    const walk = [[startRoom.cx, startRoom.cy]];
    reached[startRoom.cy][startRoom.cx] = 1;
    while (walk.length) {
      const [x, y] = walk.pop()!;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (state.map[ny]?.[nx] !== TILE_FLOOR || reached[ny][nx]) continue;
        reached[ny][nx] = 1;
        walk.push([nx, ny]);
      }
    }
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (state.map[y][x] === TILE_FLOOR && !reached[y][x]) {
          state.map[y][x] = TILE_VOID;
          state.zoneMap[y][x] = -1;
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
      // 中央広場から始まる階は、敵のいる大広間が1つ減るぶんを補う
      const extra = startRoom.isMega && r.id <= 2 ? 1 : 0;
      const enemyCount = baseEnemies + extra + Math.min(3, Math.floor(floor / 2));
      for (let e = 0; e < enemyCount; e++) {
        const pt = pickFloorTileInRoom(r, 0);
        if (pt) EntitySystem.spawnEnemy(pt.x, pt.y, floor);
      }
    });

    if (Math.random() < 0.68) {
      const lootRooms = state.rooms.filter(r => r.id !== startRoomId);
      const room = lootRooms[randInt(0, Math.max(0, lootRooms.length - 1))];
      const pt = room ? pickFloorTileInRoom(room, 72) : null;
      if (pt) state.chests.push({ x: pt.x, y: pt.y, floor, isMajor: false, opened: false, scrap: true, mimic: floor >= MIMIC_FLOOR && Math.random() < MIMIC_RATE });
    }

    return { x: startRoom.cx * TILE + 16, y: startRoom.cy * TILE + 16 };
  },
};
