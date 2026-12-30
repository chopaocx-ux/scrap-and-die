import { useGameStore } from '../store/useGameStore.ts';
import type { Chest, Enemy, HubFacility, Pet, Player, Projectile } from '../types/index.ts';
import { MAP_H, MAP_W, TILE, TILE_RETURN, TILE_STAIRS, TILE_VOID, TILE_WALL, clamp, dist, rand } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { Pathfinding } from './Pathfinding.ts';
import { dragState, mouse, state } from './state.ts';
import { canvas, ctx, mmCtx, zoom } from './view.ts';

const keyHint = () => (useGameStore.getState().touch ? '' : ' [E/クリック]');

const RenderSystem = {
  drawPlayer(p: Player) {
    const bob = state.moving ? Math.sin(state.time * 18) * 2 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.speedBuff > 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p.invuln > 0 && Math.floor(state.time * 24) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.translate(0, bob);

    ctx.fillStyle = '#27272a';
    ctx.fillRect(-7, -2, 14, 11);
    ctx.fillStyle = p.atkBuff > 0 ? '#fb923c' : '#facc15';
    ctx.fillRect(-6, -1, 12, 8);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-2, -1, 4, 8);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-5, -10, 10, 8);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-7, -14, 14, 5);
    ctx.fillRect(-8, -10, 16, 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-4, -8, 3, 2);
    ctx.fillRect(1, -8, 3, 2);

    const aw = state.hotbar[state.activeSlot];
    if (aw && aw.category === 'weapon') {
      ctx.save();
      ctx.rotate(p.facing);
      ctx.fillStyle = aw.color;
      ctx.fillRect(7, -2, 10, 4);
      ctx.restore();
    }
    ctx.restore();
  },

  drawPet(pet: Pet) {
    const bob = Math.sin(state.time * 10) * (pet.role === 'ranged' ? 3.5 : 1.5);
    ctx.save();
    ctx.translate(pet.x, pet.y);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pet.spinFx > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 44, state.time * 22, state.time * 22 + Math.PI * 1.4);
      ctx.stroke();
    }

    ctx.translate(0, bob);
    if (pet.id === 'hound') {
      ctx.fillStyle = '#71717a';
      ctx.fillRect(-7, -4, 14, 9);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-6, -8, 4, 4);
      ctx.fillRect(2, -8, 4, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-3, -2, 6, 2);
    } else if (pet.id === 'drone') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-9, -6, 18, 3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-2, -5, 4, 3);
    } else if (pet.id === 'vacbot') {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-7, -5, 14, 10);
      ctx.fillStyle = '#e4e4e7';
      ctx.fillRect(-7, -9, 3, 4);
      ctx.fillRect(4, -9, 3, 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-4, -2, 3, 2);
      ctx.fillRect(1, -2, 3, 2);
    }
    ctx.restore();
  },

  drawEnemy(e: Enemy) {
    const bob = e.stunTimer > 0 ? Math.sin(state.time * 40) * 1.5 : Math.sin(state.time * 9 + e.id) * 1.5;
    ctx.save();
    ctx.translate(e.x, e.y);

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, e.r + 1, e.r, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bob);
    const bodyCol = e.hitFlash > 0 ? '#ffffff' : e.color;

    if (e.isBoss) {
      const s = e.isMajor ? 18 : 14;
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-s - 2, -s - 2, (s + 2) * 2, (s + 2) * 2);
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-s, -s, s * 2, s * 2);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-s + 2, -s - 6, 6, 6);
      ctx.fillRect(s - 8, -s - 6, 6, 6);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-s + 3, -5, (s - 3) * 2, 7);
      ctx.fillStyle = e.isMajor ? '#38bdf8' : '#ef4444';
      ctx.fillRect(-6, -3, 4, 3);
      ctx.fillRect(2, -3, 4, 3);
    } else if (e.kind === 'heavy') {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-11, -12, 22, 22);
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-9, -10, 18, 16);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-10, -15, 4, 5);
      ctx.fillRect(6, -15, 4, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-5, -5, 10, 3);
    } else if (e.kind === 'welder') {
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-7, -8, 14, 16);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(-6, -11, 12, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-4, -8, 8, 3);
    } else {
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-5, -10, 10, 7);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-3, -7, 2, 2);
      ctx.fillRect(1, -7, 2, 2);
    }

    if (e.stunTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 4, state.time * 12, state.time * 12 + Math.PI * 1.2);
      ctx.stroke();
    }

    if (!e.isBoss && e.hp < e.maxHp) {
      const w = 22;
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-w / 2, -e.r - 10, w, 4);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-w / 2, -e.r - 10, w * clamp(e.hp / e.maxHp, 0, 1), 4);
    }
    ctx.restore();
  },

  drawProjectile(pr: Projectile) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    if (pr.kind === 'thrown') {
      ctx.rotate(pr.rot);
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pr.item!.icon, 0, 0);
    } else if (pr.kind === 'saw') {
      ctx.rotate(pr.rot);
      ctx.fillStyle = pr.color || '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
        ctx.stroke();
      }
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'burner') {
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'wrench') {
      ctx.rotate(Math.atan2(pr.vy, pr.vx));
      ctx.strokeStyle = pr.color || '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 9, -0.9, 0.9);
      ctx.stroke();
    } else if (pr.kind === 'nailgun') {
      ctx.rotate(Math.atan2(pr.vy, pr.vx));
      ctx.fillStyle = pr.color || '#e4e4e7';
      ctx.fillRect(-7, -1.5, 14, 3);
    } else {
      ctx.fillStyle = pr.color || '#fb923c';
      ctx.beginPath();
      ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  drawChest(ch: Chest) {
    ctx.save();
    ctx.translate(ch.x, ch.y);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-13, 8, 26, 5);
    ctx.fillStyle = ch.opened ? '#3f3f46' : ch.isMajor ? '#dc2626' : '#ca8a04';
    ctx.fillRect(-12, -10, 24, 18);
    ctx.strokeStyle = ch.opened ? '#71717a' : '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(-12, -10, 24, 18);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-3, -3, 6, 5);
    if (!ch.opened) {
      ctx.font = 'bold 10px DotGothic16, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('CHEST' + keyHint(), 0, -15);
    }
    ctx.restore();
  },

  drawHubFacility(f: HubFacility) {
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.type === 'campfire') {
      const flicker = 0.85 + Math.sin(state.time * 14) * 0.15;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 56 * flicker);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 56 * flicker, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#78350f';
      ctx.fillRect(-10, 2, 20, 5);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, -2, 8 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, -3, 4 * flicker, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.type === 'vending') {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-14, -18, 28, 32);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -18, 28, 32);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-10, -13, 20, 14);
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-8, 5, 16, 6);
    } else if (f.type === 'locker') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-14, -15, 28, 28);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -15, 28, 28);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-2, -13, 2, 24);
    } else if (f.type === 'petStation') {
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(-14, -16, 28, 30);
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -16, 28, 30);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, -4, 7, Math.PI, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '10px DotGothic16, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(f.type === 'vending' || f.type === 'petStation' ? f.label + keyHint() : f.label, 0, 26);
    ctx.restore();
  },
};

function drawMinimap() {
  if (!mmCtx) return;
  mmCtx.fillStyle = '#060608';
  mmCtx.fillRect(0, 0, mmCtx.canvas.width, mmCtx.canvas.height);
  if (!state.player || !state.map.length) return;

  const s = 3;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = state.map[y][x];
      if (t === TILE_VOID) continue;
      if (t === TILE_WALL) {
        mmCtx.fillStyle = '#475569';
        mmCtx.fillRect(x * s, y * s, s, s);
        continue;
      }
      const zid = state.zoneMap[y] ? state.zoneMap[y][x] : -1;
      const explored = state.floor === 0 || (zid >= 0 && state.exploredZones.has(zid));
      if (!explored) {
        mmCtx.fillStyle = '#172033';
        mmCtx.fillRect(x * s, y * s, s, s);
        continue;
      }
      if (t === TILE_STAIRS) mmCtx.fillStyle = '#facc15';
      else if (t === TILE_RETURN) mmCtx.fillStyle = '#38bdf8';
      else mmCtx.fillStyle = '#27272a';
      mmCtx.fillRect(x * s, y * s, s, s);
    }
  }

  for (const dr of state.doors) {
    if (dr.open) continue;
    mmCtx.fillStyle = '#f59e0b';
    for (const t of dr.tiles) {
      mmCtx.fillRect(t.tx * s, t.ty * s, s, s);
    }
  }

  for (const e of state.enemies) {
    if (!e.isBoss || !Pathfinding.isTileExplored(e.x, e.y)) continue;
    mmCtx.fillStyle = '#f43f5e';
    mmCtx.fillRect(Math.floor(e.x / TILE) * s - 1, Math.floor(e.y / TILE) * s - 1, 5, 5);
  }
  for (const ch of state.chests) {
    if (ch.opened) continue;
    mmCtx.fillStyle = '#fde047';
    mmCtx.fillRect(Math.floor(ch.x / TILE) * s - 1, Math.floor(ch.y / TILE) * s - 1, 4, 4);
  }

  const px = Math.floor(state.player.x / TILE) * s;
  const py = Math.floor(state.player.y / TILE) * s;
  mmCtx.fillStyle = '#ffffff';
  mmCtx.fillRect(px, py, s, s);
}

export function draw() {
  ctx.fillStyle = '#060608';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!state.player) return;

  const shakeX = state.shake > 0 ? rand(-state.shake, state.shake) : 0;
  const shakeY = state.shake > 0 ? rand(-state.shake, state.shake) : 0;

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-Math.floor(state.camera.x + shakeX), -Math.floor(state.camera.y + shakeY));

  const viewW = canvas.width / zoom;
  const viewH = canvas.height / zoom;
  const minX = Math.max(0, Math.floor(state.camera.x / TILE) - 1);
  const maxX = Math.min(MAP_W - 1, Math.ceil((state.camera.x + viewW) / TILE) + 1);
  const minY = Math.max(0, Math.floor(state.camera.y / TILE) - 1);
  const maxY = Math.min(MAP_H - 1, Math.ceil((state.camera.y + viewH) / TILE) + 1);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t = state.map[y][x];
      if (t === TILE_VOID) continue;
      const wx = x * TILE;
      const wy = y * TILE;

      if (t === TILE_WALL) {
        let nearExplored = state.floor === 0;
        if (!nearExplored) {
          for (let dy = -1; dy <= 1 && !nearExplored; dy++) {
            for (let dx = -1; dx <= 1 && !nearExplored; dx++) {
              const ny = y + dy;
              const nx = x + dx;
              if (ny >= 0 && ny < MAP_H && nx >= 0 && nx < MAP_W) {
                const nz = state.zoneMap[ny][nx];
                if (nz >= 0 && state.exploredZones.has(nz)) nearExplored = true;
              }
            }
          }
        }

        if (nearExplored) {
          ctx.fillStyle = '#3f3f46';
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = '#27272a';
          ctx.fillRect(wx, wy + TILE - 8, TILE, 8);
          ctx.strokeStyle = '#52525b';
          ctx.lineWidth = 1;
          ctx.strokeRect(wx + 0.5, wy + 0.5, TILE - 1, TILE - 9);
          if (y + 1 < MAP_H && state.map[y + 1][x] !== TILE_WALL && state.map[y + 1][x] !== TILE_VOID) {
            ctx.fillStyle = x % 2 === 0 ? '#eab308' : '#18181b';
            ctx.fillRect(wx, wy + TILE - 4, TILE, 4);
          }
        } else {
          ctx.fillStyle = '#283142';
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = '#1c2331';
          ctx.fillRect(wx, wy + TILE - 8, TILE, 8);
          ctx.strokeStyle = '#3b475e';
          ctx.lineWidth = 1;
          ctx.strokeRect(wx + 0.5, wy + 0.5, TILE - 1, TILE - 9);
        }
        continue;
      }

      const zid = state.zoneMap[y] ? state.zoneMap[y][x] : -1;
      const explored = state.floor === 0 || (zid >= 0 && state.exploredZones.has(zid));

      if (!explored) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#151c2c' : '#131928';
        ctx.fillRect(wx, wy, TILE, TILE);
        continue;
      }

      const fStyle = state.floorStyleMap[y] ? state.floorStyleMap[y][x] : 0;
      if (fStyle === 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#20242c' : '#1b1f27';
        ctx.fillRect(wx, wy, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fillRect(wx + 4, wy + 6, TILE - 8, 2);
        ctx.fillRect(wx + 4, wy + 15, TILE - 8, 2);
        ctx.fillRect(wx + 4, wy + 24, TILE - 8, 2);
      } else if (fStyle === 2) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#221e1c' : '#1d1a18';
        ctx.fillRect(wx, wy, TILE, TILE);
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.06)';
        ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#1c1c22' : '#18181d';
        ctx.fillRect(wx, wy, TILE, TILE);
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        ctx.strokeRect(wx, wy, TILE, TILE);
      }

      if (t === TILE_STAIRS) {
        const locked = state.enemies.some(e => e.isBoss);
        ctx.fillStyle = locked ? '#7f1d1d' : '#ca8a04';
        ctx.fillRect(wx + 2, wy + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(wx + 5, wy + 5, TILE - 10, TILE - 10);
        ctx.fillStyle = locked ? '#f43f5e' : '#facc15';
        ctx.font = 'bold 10px DotGothic16, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(locked ? 'LOCK' : 'UP▲', wx + TILE / 2, wy + 20);
      } else if (t === TILE_RETURN) {
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(wx + 2, wy + 2, TILE - 4, TILE - 4);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(wx + 5, wy + 5, TILE - 10, TILE - 10);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 9px DotGothic16, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BASE▼', wx + TILE / 2, wy + 20);
      }
    }
  }

  if (DecalLayer.canvas) ctx.drawImage(DecalLayer.canvas, 0, 0);

  for (const tc of state.torches) {
    if (!Pathfinding.isTileExplored(tc.x, tc.y)) continue;
    const flicker = 0.8 + Math.sin(state.time * 12 + tc.x) * 0.2;
    const grad = ctx.createRadialGradient(tc.x, tc.y, 2, tc.x, tc.y, 42 * flicker);
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.24)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tc.x, tc.y, 42 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tc.x - 2, tc.y - 2, 4, 4);
  }

  for (const f of state.hubFacilities) {
    RenderSystem.drawHubFacility(f);
  }

  for (const pr of state.props) {
    if (!Pathfinding.isTileExplored(pr.x, pr.y)) continue;
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-10, 6, 20, 5);
    if (pr.type === 'barrel') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-9, -11, 18, 20);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-9, -4, 18, 5);
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-9, -11, 18, 20);
    } else {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-10, -10, 20, 19);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -10, 20, 19);
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const ch of state.chests) {
    RenderSystem.drawChest(ch);
  }

  for (const dr of state.doors) {
    if (dr.open) continue;
    const nearExplored = state.exploredZones.has(dr.zoneA) || state.exploredZones.has(dr.zoneB);
    ctx.save();
    ctx.translate(dr.x, dr.y);
    const mainCol = nearExplored ? '#52525b' : '#2f3b52';
    const trimCol = nearExplored ? '#eab308' : '#64748b';
    const darkCol = nearExplored ? '#18181b' : '#1e293b';

    if (dr.horizontal) {
      ctx.fillStyle = darkCol;
      ctx.fillRect(-32, -8, 64, 16);
      ctx.fillStyle = mainCol;
      ctx.fillRect(-30, -6, 60, 12);
      ctx.fillStyle = trimCol;
      for (let sx = -26; sx <= 18; sx += 12) {
        ctx.fillRect(sx, -3, 7, 6);
      }
      ctx.fillStyle = darkCol;
      ctx.fillRect(-2, -6, 4, 12);
    } else {
      ctx.fillStyle = darkCol;
      ctx.fillRect(-8, -32, 16, 64);
      ctx.fillStyle = mainCol;
      ctx.fillRect(-6, -30, 12, 60);
      ctx.fillStyle = trimCol;
      for (let sy = -26; sy <= 18; sy += 12) {
        ctx.fillRect(-3, sy, 6, 7);
      }
      ctx.fillStyle = darkCol;
      ctx.fillRect(-6, -2, 12, 4);
    }
    ctx.restore();
  }

  for (const d of state.drops) {
    if (!Pathfinding.isTileExplored(d.x, d.y)) continue;
    if (d.kind === 'coin') {
      const cy = d.y - d.z - Math.sin(d.bob) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 4, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(d.x, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(d.x - 1, cy - 2, 2, 4);
    } else {
      const it = d.item;
      const itemY = d.y - d.z - Math.sin(d.bob) * 3.5;
      const ringColor = it.rarity === 'legend' ? '#fde047' : it.rarity === 'unique' ? '#f43f5e' : it.rarity === 'rare' ? '#38bdf8' : '#a1a1aa';

      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 7, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      if (it.rarity === 'legend' || it.rarity === 'unique') {
        const beamCol = it.rarity === 'legend' ? 'rgba(253, 224, 71, 0.55)' : 'rgba(244, 63, 94, 0.42)';
        const beam = ctx.createLinearGradient(d.x, itemY, d.x, itemY - 52);
        beam.addColorStop(0, beamCol);
        beam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = beam;
        ctx.fillRect(d.x - 9, itemY - 52, 18, 52);
      }

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.arc(d.x, itemY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = it.rarity === 'legend' ? 2.8 : it.rarity === 'unique' ? 2.4 : 1.8;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.icon, d.x, itemY + 1);
      if (it.shortTag) {
        ctx.font = 'bold 8px DotGothic16, monospace';
        ctx.fillStyle = it.tagColor || '#ffffff';
        ctx.fillText(it.shortTag, d.x, itemY + 11);
      }
      ctx.restore();
    }
  }

  for (const e of state.enemies) {
    if (Pathfinding.isTileExplored(e.x, e.y)) RenderSystem.drawEnemy(e);
  }
  if (state.pet) RenderSystem.drawPet(state.pet);
  RenderSystem.drawPlayer(state.player);

  for (const s of state.slashes) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.ang);
    ctx.globalAlpha = s.life / s.maxLife;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 18, -0.95, 0.95);
    ctx.stroke();
    ctx.restore();
  }
  for (const sz of state.shockZones) {
    ctx.save();
    ctx.globalAlpha = sz.life / sz.maxLife;
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sz.x, sz.y, sz.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  for (const pr of state.projectiles) RenderSystem.drawProjectile(pr);
  for (const db of state.debris) {
    ctx.fillStyle = db.color;
    ctx.fillRect(db.x, db.y, db.size, db.size);
  }

  if (dragState.active && dragState.overCanvas) {
    const p = state.player;
    const ang = Math.atan2(mouse.worldY - p.y, mouse.worldX - p.x);
    const d = clamp(dist(p.x, p.y, mouse.worldX, mouse.worldY), 55, 290);
    const tx = p.x + Math.cos(ang) * d;
    const ty = p.y + Math.sin(ang) * d;

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(tx, ty, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px DotGothic16, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('THROW!', tx, ty - 16);
    ctx.restore();
  }

  // スキルパッドの予測線
  const aw = state.hotbar[state.activeSlot];
  if (state.aimAng !== null && aw?.category === 'weapon') {
    const { x, y } = state.player;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = aw.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(state.aimAng) * aw.range, y + Math.sin(state.aimAng) * aw.range);
    ctx.stroke();
    ctx.restore();
  }

  for (const t of state.texts) {
    ctx.save();
    ctx.globalAlpha = clamp(t.life / t.maxLife, 0, 1);
    ctx.font = `bold ${t.size}px DotGothic16, monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.fillText(t.text, t.x + 1, t.y + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }

  ctx.restore();
  drawMinimap();
}
