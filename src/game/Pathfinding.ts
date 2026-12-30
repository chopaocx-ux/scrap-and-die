import type { Body, Mover, Point } from '../types/index.ts';
import { CombatSystem } from './CombatSystem.ts';
import { MAP_H, MAP_W, TILE, TILE_VOID, TILE_WALL, dist } from './constants.ts';
import { state } from './state.ts';

/** 区画の霧・当たり判定・視線・A*経路探索 */
export const Pathfinding = {
  revealCurrentZone() {
    if (state.floor === 0) return;
    const p = state.player;
    if (!p) return;
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor(p.y / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return;
    const zid = state.zoneMap[ty][tx];
    if (zid >= 0 && !state.exploredZones.has(zid)) {
      state.exploredZones.add(zid);
    }
  },

  isTileExplored(wx: number, wy: number) {
    if (state.floor === 0) return true;
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    const zid = state.zoneMap[ty][tx];
    return zid >= 0 && state.exploredZones.has(zid);
  },

  getClosedDoorAtTile(tx: number, ty: number) {
    for (const dr of state.doors) {
      if (dr.open) continue;
      for (const t of dr.tiles) {
        if (t.tx === tx && t.ty === ty) return dr;
      }
    }
    return null;
  },

  isSolid(wx: number, wy: number, ignoreDoors = false) {
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
    const t = state.map[ty][tx];
    if (t === TILE_VOID || t === TILE_WALL) return true;
    if (!ignoreDoors && this.getClosedDoorAtTile(tx, ty)) return true;
    return false;
  },

  moveWithCollision(ent: Body, dx: number, dy: number, isPlayer = false) {
    const r = ent.r;
    const nx = ent.x + dx;

    if (isPlayer) {
      const probePoints = [
        [nx - r - 2, ent.y], [nx + r + 2, ent.y],
        [ent.x, ent.y + dy - r - 2], [ent.x, ent.y + dy + r + 2],
      ];
      for (const [px, py] of probePoints) {
        const dr = this.getClosedDoorAtTile(Math.floor(px / TILE), Math.floor(py / TILE));
        if (dr) CombatSystem.smashDoor(dr);
      }
    }

    if (
      !this.isSolid(nx - r, ent.y - r) &&
      !this.isSolid(nx + r, ent.y - r) &&
      !this.isSolid(nx - r, ent.y + r) &&
      !this.isSolid(nx + r, ent.y + r)
    ) {
      ent.x = nx;
    }
    const ny = ent.y + dy;
    if (
      !this.isSolid(ent.x - r, ny - r) &&
      !this.isSolid(ent.x + r, ny - r) &&
      !this.isSolid(ent.x - r, ny + r) &&
      !this.isSolid(ent.x + r, ny + r)
    ) {
      ent.y = ny;
    }
  },

  isWalkableTile(tx: number, ty: number) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
    const t = state.map[ty][tx];
    if (t === TILE_VOID || t === TILE_WALL) return false;
    if (this.getClosedDoorAtTile(tx, ty)) return false;
    return true;
  },

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number, r = 6) {
    const d = dist(x1, y1, x2, y2);
    if (d < 4) return true;
    const steps = Math.ceil(d / 10);
    const nx = -(y2 - y1) / d;
    const ny = (x2 - x1) / d;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      if (
        this.isSolid(px, py) ||
        this.isSolid(px + nx * r, py + ny * r) ||
        this.isSolid(px - nx * r, py - ny * r)
      ) {
        return false;
      }
    }
    return true;
  },

  findPath(x1: number, y1: number, x2: number, y2: number, maxIter = 320): Point[] {
    const sx = Math.floor(x1 / TILE);
    const sy = Math.floor(y1 / TILE);
    const gx = Math.floor(x2 / TILE);
    const gy = Math.floor(y2 / TILE);
    if (sx === gx && sy === gy) return [{ x: x2, y: y2 }];
    if (!this.isWalkableTile(gx, gy)) return [];

    const key = (x: number, y: number) => y * MAP_W + x;
    const startKey = key(sx, sy);
    const goalKey = key(gx, gy);

    const open = [{ x: sx, y: sy, g: 0, f: Math.abs(gx - sx) + Math.abs(gy - sy) }];
    const gScore = new Map([[startKey, 0]]);
    const cameFrom = new Map<number, number>();
    const closed = new Set();

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
    ];

    let iter = 0;
    while (open.length > 0 && iter++ < maxIter) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      const cKey = key(cur.x, cur.y);
      if (closed.has(cKey)) continue;
      closed.add(cKey);

      if (cKey === goalKey) {
        const path = [];
        let trace = goalKey;
        while (trace !== startKey && cameFrom.has(trace)) {
          const tx = trace % MAP_W;
          const ty = Math.floor(trace / MAP_W);
          path.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });
          trace = cameFrom.get(trace)!;
        }
        path.reverse();
        return path;
      }

      for (const [dx, dy, cost] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!this.isWalkableTile(nx, ny)) continue;
        if (dx !== 0 && dy !== 0) {
          if (!this.isWalkableTile(cur.x + dx, cur.y) || !this.isWalkableTile(cur.x, cur.y + dy)) {
            continue;
          }
        }
        const nKey = key(nx, ny);
        if (closed.has(nKey)) continue;
        const ng = cur.g + cost;
        if (ng < (gScore.get(nKey) ?? Infinity)) {
          gScore.set(nKey, ng);
          cameFrom.set(nKey, cKey);
          const h = Math.hypot(gx - nx, gy - ny);
          open.push({ x: nx, y: ny, g: ng, f: ng + h });
        }
      }
    }
    return [];
  },

  moveSmart(ent: Mover, targetX: number, targetY: number, speed: number, dt: number) {
    ent.pathCd = Math.max(0, ent.pathCd - dt);
    if (this.hasLineOfSight(ent.x, ent.y, targetX, targetY, ent.r * 0.85)) {
      ent.path = [];
      const ang = Math.atan2(targetY - ent.y, targetX - ent.x);
      this.moveWithCollision(ent, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
      return;
    }

    if (ent.path.length === 0 || ent.pathCd <= 0) {
      ent.path = this.findPath(ent.x, ent.y, targetX, targetY);
      ent.pathCd = 0.22;
    }

    if (ent.path.length > 0) {
      const wp = ent.path[0];
      if (dist(ent.x, ent.y, wp.x, wp.y) < 10) ent.path.shift();
      const nextWp = ent.path[0] || wp;
      const ang = Math.atan2(nextWp.y - ent.y, nextWp.x - ent.x);
      this.moveWithCollision(ent, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
    }
  },
};
