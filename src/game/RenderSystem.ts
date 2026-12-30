import { enemyLabel } from '../data/enemies.ts';
import { floorBand, floorBandIndex } from '../data/floors.ts';
import { useGameStore } from '../store/useGameStore.ts';
import type { Chest, Enemy, HubFacility, Pet, Player, Projectile } from '../types/index.ts';
import { FLOOR_TEST, MAP_H, MAP_W, TILE, TILE_RETURN, TILE_STAIRS, TILE_VOID, TILE_WALL, clamp, dist, rand } from './constants.ts';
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

    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-7, -2, 14, 11);
    ctx.fillStyle = p.atkBuff > 0 ? '#fb923c' : '#b91c1c';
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
    const motion = state.skillMotion;
    if (motion) {
      const t = 1 - motion.life / motion.maxLife;
      ctx.save();
      ctx.rotate(motion.ang);
      if (motion.style === 'sweep' || motion.style === 'smash') ctx.rotate(-1.15 + t * 2.3);
      else if (motion.style === 'slash') ctx.rotate((t < 0.5 ? -1 : 1) * 0.7);
      else if (motion.style === 'spin') ctx.rotate(t * Math.PI * 4);
      else if (motion.style === 'thrust') ctx.translate(t * 10, 0);
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(8, -3, motion.style === 'shot' ? 12 : 22, 6);
      ctx.fillStyle = aw && aw.category === 'weapon' ? aw.color : '#facc15';
      ctx.fillRect(8, -2, motion.style === 'shot' ? 10 : 18, 4);
      if (motion.tool === 'hammer' || motion.tool === 'jack') ctx.fillRect(26, -8, 10, 16);
      else if (motion.tool === 'wrench') {
        ctx.fillRect(24, -8, 8, 5);
        ctx.fillRect(24, 3, 8, 5);
      } else if (motion.tool === 'saw' || motion.tool === 'grinder') {
        ctx.beginPath();
        ctx.arc(24, 0, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (aw && aw.category === 'weapon') {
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
    } else if (e.hidden) {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-10, -10, 20, 19);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -10, 20, 19);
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
    } else if (e.kind === 'drone') {
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(9, 6);
      ctx.lineTo(-9, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ecfeff';
      ctx.fillRect(-2, -2, 4, 3);
    } else if (e.kind === 'spitter') {
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#365314';
      ctx.fillRect(-3, -8, 6, 4);
    } else if (e.kind === 'bomber') {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.ellipse(0, 2, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-7, -6, 14, 8);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-2, -12, 4, 6);
    } else if (e.kind === 'sniper') {
      ctx.fillStyle = bodyCol;
      ctx.fillRect(-6, -8, 12, 16);
      ctx.fillStyle = '#fecdd3';
      ctx.fillRect(2, -2, 12, 2);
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
    const ang = Math.atan2(pr.vy, pr.vx);
    ctx.save();
    if (pr.kind === 'thrown') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.rot);
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pr.item!.icon, 0, 0);
    } else if (pr.kind === 'saw') {
      for (let i = 3; i >= 1; i--) {
        ctx.globalAlpha = 0.18 * i;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(pr.x - pr.vx * i * 0.012, pr.y - pr.vy * i * 0.012, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.rot);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pr.color || '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
        ctx.stroke();
      }
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'burner') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      for (let i = 4; i >= 1; i--) {
        ctx.globalAlpha = 0.16 * i;
        ctx.fillStyle = i > 2 ? '#fb923c' : '#fde047';
        ctx.beginPath();
        ctx.ellipse(-i * 7, 0, 7, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.quadraticCurveTo(2, 8, -10, 5);
      ctx.quadraticCurveTo(-4, 0, -10, -5);
      ctx.quadraticCurveTo(2, -8, 12, 0);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(2, 0, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'wrench') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      for (let i = 3; i >= 1; i--) {
        ctx.globalAlpha = 0.2 * i;
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-i * 8, 0, 11 + i, -1.05, 1.05);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 14, -1.15, 1.15);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pr.color || '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 13, -1.05, 1.05);
      ctx.stroke();
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(2, 0, 9, -0.8, 0.8);
      ctx.stroke();
    } else if (pr.kind === 'welder') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(3, -1, 7, 2);
      ctx.fillRect(-2, -4, 2, 2);
      ctx.fillRect(-1, 3, 2, 2);
    } else if (pr.kind === 'riveter') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-9, -2.5, 16, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-11, -3.5, 5, 7);
    } else if (pr.kind === 'stunner') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(2, 3);
      ctx.lineTo(10, -2);
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(8, -1, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'nailgun') {
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      ctx.strokeStyle = pr.color || '#e4e4e7';
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(2, 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-8, -1.5, 16, 3);
      ctx.fillStyle = pr.color || '#e4e4e7';
      ctx.fillRect(-10, -1, 6, 2);
    } else {
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = pr.color || '#fb923c';
      ctx.beginPath();
      ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  drawSkillFx() {
    for (const fx of state.skillFx) {
      const t = fx.life / fx.maxLife;
      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.ang);
      ctx.globalAlpha = t;
      if (fx.kind === 'ring') {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * (1.35 - t * 0.5), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'flash') {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.moveTo(fx.radius * 1.4, 0);
        ctx.lineTo(0, fx.radius * 0.45);
        ctx.lineTo(-fx.radius * 0.3, 0);
        ctx.lineTo(0, -fx.radius * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (fx.kind === 'flame') {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * (1.2 - t * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, -fx.radius * 0.15, fx.radius * 0.35 * t, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'sweep') {
        const swing = fx.tool === 'jack' ? 0 : -1.2 + (1 - t) * 2.4;
        ctx.globalAlpha = 0.28 + 0.55 * t;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.tool === 'hammer' || fx.tool === 'jack' ? 14 : 12;
        ctx.beginPath();
        if (fx.tool === 'jack') {
          ctx.moveTo(14, 0);
          ctx.lineTo(fx.radius * (0.45 + (1 - t) * 0.5), 0);
        } else {
          ctx.arc(0, 0, fx.radius * 0.72, -1.2, swing);
        }
        ctx.stroke();
        ctx.globalAlpha = 0.45 + 0.55 * t;
        ctx.rotate(swing);
        const len = fx.radius * 0.94;
        ctx.fillStyle = '#a1a1aa';
        ctx.fillRect(12, -5, len - 30, 10);
        ctx.fillStyle = fx.color;
        ctx.fillRect(12, -3, len - 30, 5);
        if (fx.tool === 'hammer') {
          ctx.fillStyle = '#78716c';
          ctx.fillRect(len - 30, -18, 24, 36);
          ctx.fillStyle = fx.color;
          ctx.fillRect(len - 28, -16, 20, 32);
          ctx.fillStyle = '#fafafa';
          ctx.fillRect(len - 26, -13, 6, 8);
        } else if (fx.tool === 'jack') {
          ctx.fillStyle = '#9f1239';
          ctx.fillRect(len - 34, -8, 28, 16);
          ctx.fillStyle = fx.color;
          ctx.fillRect(len - 18, -14, 12, 28);
          ctx.fillStyle = '#ffe4e6';
          ctx.fillRect(len - 14, -10, 4, 8);
        } else {
          ctx.fillStyle = '#e4e4e7';
          ctx.fillRect(len - 26, -18, 20, 10);
          ctx.fillRect(len - 26, 8, 20, 10);
          ctx.fillRect(len - 12, -18, 10, 36);
          ctx.fillStyle = '#3f3f46';
          ctx.fillRect(len - 22, -8, 12, 16);
          ctx.fillStyle = '#fafafa';
          ctx.fillRect(len - 24, -16, 8, 3);
        }
      } else if (fx.kind === 'thrust') {
        ctx.strokeStyle = '#a1a1aa';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(fx.radius * (0.72 + (1 - t) * 0.28), 0);
        ctx.stroke();
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(fx.radius * (1.05 - t * 0.12), 0);
        ctx.stroke();
        ctx.save();
        ctx.translate(fx.radius * 0.82, 0);
        ctx.rotate((1 - t) * 14);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-4, 6);
        ctx.lineTo(-4, -6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (fx.kind === 'grind') {
        const wide = fx.tool === 'sander' ? 9 : 5;
        ctx.fillStyle = '#44403c';
        ctx.fillRect(14, -wide - 2, fx.radius * 0.78, wide * 2 + 4);
        ctx.fillStyle = fx.color;
        ctx.fillRect(16, -wide, fx.radius * 0.74, wide * 2);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        for (let i = 0; i < (fx.tool === 'sander' ? 7 : 5); i++) {
          const x = 20 + i * 9 + (1 - t) * 8;
          ctx.beginPath();
          ctx.moveTo(x, -wide - 2);
          ctx.lineTo(x + 5, wide + 2);
          ctx.stroke();
        }
      } else if (fx.kind === 'cone') {
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = 0.22 * t;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.arc(0, 0, fx.radius, -0.72, 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = t;
        ctx.fillStyle = fx.tool === 'sprayer' ? '#e0f2fe' : '#fef08a';
        for (let i = 0; i < 9; i++) {
          const a = -0.62 + i * 0.155;
          const r = fx.radius * (0.28 + ((i + (1 - t) * 4) % 3) * 0.2);
          ctx.fillRect(Math.cos(a) * r, Math.sin(a) * r, fx.tool === 'sprayer' ? 4 : 3, fx.tool === 'sprayer' ? 4 : 3);
        }
      } else if (fx.kind === 'spin') {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.tool === 'magnet' ? 4 : 6;
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * 0.88, (1 - t) * 8, (1 - t) * 8 + Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, fx.radius * 0.55, (1 - t) * -10, (1 - t) * -10 + Math.PI);
        ctx.stroke();
        ctx.save();
        ctx.rotate((1 - t) * 10);
        ctx.fillStyle = fx.color;
        if (fx.tool === 'magnet') {
          ctx.fillRect(fx.radius * 0.45, -8, 10, 16);
          ctx.fillRect(fx.radius * 0.45, -8, 16, 5);
          ctx.fillRect(fx.radius * 0.45, 3, 16, 5);
        } else {
          ctx.beginPath();
          ctx.arc(fx.radius * 0.62, 0, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.kind === 'cleave') {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.tool === 'cutter' ? 7 : 5;
        ctx.beginPath();
        ctx.arc(18, 0, fx.radius * 0.54, -0.95, 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(18, 0, fx.radius * 0.4, -0.7, 0.7);
        ctx.stroke();
        ctx.translate(fx.radius * 0.46, 0);
        if (fx.tool === 'cutter') {
          ctx.rotate((1 - t) * 1.4 - 0.7);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(-4, -16, 8, 32);
          ctx.fillStyle = fx.color;
          ctx.fillRect(-2, -14, 4, 28);
        } else {
          ctx.rotate((1 - t) * 10);
          ctx.fillStyle = fx.color;
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2;
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
            ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
            ctx.stroke();
          }
        }
      } else {
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
          ctx.lineTo(Math.cos(a) * fx.radius * (1.2 - t), Math.sin(a) * fx.radius * (1.2 - t));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  },

  drawChest(ch: Chest) {
    ctx.save();
    ctx.translate(ch.x, ch.y);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-13, 8, 26, 5);
    if (ch.scrap) {
      ctx.fillStyle = ch.opened ? '#3f3f46' : '#3f4a3a';
      ctx.fillRect(-11, -14, 22, 26);
      ctx.strokeStyle = ch.opened ? '#71717a' : '#a3e635';
      ctx.lineWidth = 2;
      ctx.strokeRect(-11, -14, 22, 26);
      ctx.fillStyle = ch.opened ? '#52525b' : '#84cc16';
      ctx.fillRect(-8, -10, 16, 2);
      ctx.fillRect(-8, -4, 16, 2);
      ctx.fillRect(-8, 2, 16, 2);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(5, -2, 3, 4);
    } else {
      ctx.fillStyle = ch.opened ? '#3f3f46' : ch.isMajor ? '#dc2626' : '#ca8a04';
      ctx.fillRect(-12, -10, 24, 18);
      ctx.strokeStyle = ch.opened ? '#71717a' : '#fde047';
      ctx.lineWidth = 2;
      ctx.strokeRect(-12, -10, 24, 18);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-3, -3, 6, 5);
    }
    if (!ch.opened) {
      ctx.font = 'bold 10px DotGothic16, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = ch.scrap ? '#bef264' : '#fde047';
      ctx.fillText((ch.scrap ? 'LOCKER' : 'CHEST') + keyHint(), 0, ch.scrap ? -20 : -15);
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
    } else if (f.type === 'testGate') {
      ctx.fillStyle = '#164e63';
      ctx.fillRect(-14, -16, 28, 30);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -16, 28, 30);
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(-6, -8, 12, 16);
    } else if (f.type === 'rack') {
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(-16, -14, 32, 26);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -14, 32, 26);
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(-12, -8, 8, 4);
      ctx.fillRect(-2, -8, 8, 4);
      ctx.fillRect(8, -8, 6, 4);
      ctx.fillRect(-12, 2, 8, 4);
      ctx.fillRect(-2, 2, 8, 4);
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
    ctx.fillText(f.type === 'vending' || f.type === 'petStation' || f.type === 'testGate' || f.type === 'rack' ? f.label + keyHint() : f.label, 0, 26);
    ctx.restore();
  },
};

let revealMask: boolean[][] = [];

function floodFloorDistance(wantExplored: boolean) {
  const dist = Array.from({ length: MAP_H }, () => Array<number>(MAP_W).fill(Infinity));
  const qx: number[] = [];
  const qy: number[] = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const zid = state.zoneMap[y][x];
      if (zid < 0) continue;
      if (state.exploredZones.has(zid) !== wantExplored) continue;
      dist[y][x] = 0;
      qx.push(x);
      qy.push(y);
    }
  }
  for (let i = 0; i < qx.length; i++) {
    const x = qx[i];
    const y = qy[i];
    const next = dist[y][x] + 1;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (ny < 0 || ny >= MAP_H || nx < 0 || nx >= MAP_W) continue;
        if (next >= dist[ny][nx]) continue;
        dist[ny][nx] = next;
        qx.push(nx);
        qy.push(ny);
      }
    }
  }
  return dist;
}

/** 壁と埋めは床から離れるので、いちばん近い床が探索済みなら見せる */
function rebuildRevealMask() {
  revealMask = Array.from({ length: MAP_H }, () => Array<boolean>(MAP_W).fill(state.floor <= 0));
  if (state.floor <= 0) return;
  const exploredDist = floodFloorDistance(true);
  const hiddenDist = floodFloorDistance(false);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      revealMask[y][x] = exploredDist[y][x] < Infinity && exploredDist[y][x] <= hiddenDist[y][x];
    }
  }
}

function tileNearExplored(x: number, y: number) {
  if (state.floor <= 0) return true;
  return !!revealMask[y]?.[x];
}

function tileHash(x: number, y: number) {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 3, 668265263) ^ Math.imul(state.floor + 17, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

type FillTheme = 'hub' | 'test' | 'dungeon' | 'mid' | 'major';

function fillTheme(): FillTheme {
  if (state.floor === 0) return 'hub';
  if (state.floor === FLOOR_TEST) return 'test';
  if (state.floor > 0 && state.floor % 10 === 0) return 'major';
  if (state.floor > 0 && state.floor % 5 === 0) return 'mid';
  return 'dungeon';
}

function drawFillDecor(theme: FillTheme, h: number, wx: number, wy: number) {
  const kind = h % 13;
  if (kind > 5) return;

  if (theme === 'hub' || theme === 'test') {
    if (kind === 0) {
      ctx.fillStyle = '#52525b';
      ctx.fillRect(wx, wy + 12, TILE, 7);
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(wx, wy + 13, TILE, 2);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(wx + 6, wy + 11, 4, 9);
      ctx.fillRect(wx + 22, wy + 11, 4, 9);
    } else if (kind === 1) {
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(wx + 6, wy + 6, 20, 20);
      ctx.fillStyle = '#ca8a04';
      for (let i = 0; i < 4; i++) ctx.fillRect(wx + 8, wy + 8 + i * 4, 16, 2);
    } else if (kind === 2) {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(wx + 8, wy + 8, 16, 16);
      ctx.fillStyle = '#52525b';
      for (let i = 0; i < 3; i++) ctx.fillRect(wx + 10, wy + 10 + i * 4, 12, 2);
    } else if (kind === 3) {
      ctx.fillStyle = '#71717a';
      ctx.fillRect(wx + 6, wy + 6, 3, 3);
      ctx.fillRect(wx + 23, wy + 6, 3, 3);
      ctx.fillRect(wx + 6, wy + 23, 3, 3);
      ctx.fillRect(wx + 23, wy + 23, 3, 3);
    } else if (kind === 4) {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(wx + 9, wy + 10, 14, 12);
      ctx.strokeStyle = '#b45309';
      ctx.strokeRect(wx + 9.5, wy + 10.5, 13, 11);
    } else {
      ctx.fillStyle = 'rgba(234, 179, 8, 0.2)';
      ctx.fillRect(wx + 4, wy + 26, TILE - 8, 3);
    }
    return;
  }

  if (theme === 'mid') {
    if (kind === 0) {
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(wx + 4, wy + 4, 24, 24);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx + 16, wy + 16, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#71717a';
      ctx.fillRect(wx + 14, wy + 14, 4, 4);
    } else if (kind === 1) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(wx, wy + 10, TILE, 12);
      ctx.fillStyle = '#eab308';
      for (let i = 0; i < 4; i++) ctx.fillRect(wx + i * 8, wy + 12, 4, 8);
    } else if (kind === 2) {
      ctx.fillStyle = '#52525b';
      ctx.fillRect(wx + 12, wy + 4, 8, 24);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(wx + 8, wy + 6, 16, 6);
      ctx.fillRect(wx + 8, wy + 20, 16, 6);
    } else if (kind === 3) {
      ctx.fillStyle = '#71717a';
      ctx.fillRect(wx + 5, wy + 5, 3, 3);
      ctx.fillRect(wx + 24, wy + 5, 3, 3);
      ctx.fillRect(wx + 5, wy + 24, 3, 3);
      ctx.fillRect(wx + 24, wy + 24, 3, 3);
    } else if (kind === 4) {
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(wx + 7, wy + 7, 18, 18);
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(wx + 10, wy + 14, 12, 3);
    } else {
      ctx.fillStyle = 'rgba(234, 179, 8, 0.16)';
      ctx.fillRect(wx + 3, wy + 3, TILE - 6, 3);
    }
    return;
  }

  if (theme === 'major') {
    if (kind === 0) {
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + 6, wy + 4);
      ctx.lineTo(wx + 10, wy + 14);
      ctx.lineTo(wx + 6, wy + 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx + 22, wy + 6);
      ctx.lineTo(wx + 26, wy + 16);
      ctx.lineTo(wx + 22, wy + 26);
      ctx.stroke();
    } else if (kind === 1) {
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(wx + 8, wy + 6, 16, 20);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(wx + 12, wy + 12, 8, 8);
    } else if (kind === 2) {
      ctx.fillStyle = '#3f1d1d';
      ctx.fillRect(wx + 4, wy + 4, 24, 24);
      ctx.strokeStyle = '#991b1b';
      ctx.strokeRect(wx + 4.5, wy + 4.5, 23, 23);
    } else if (kind === 3) {
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(wx + 6, wy + 6, 3, 3);
      ctx.fillRect(wx + 23, wy + 6, 3, 3);
      ctx.fillRect(wx + 6, wy + 23, 3, 3);
      ctx.fillRect(wx + 23, wy + 23, 3, 3);
    } else if (kind === 4) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(wx, wy + 13, TILE, 6);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(wx, wy + 14, TILE, 2);
    } else {
      ctx.fillStyle = 'rgba(248, 113, 113, 0.16)';
      ctx.fillRect(wx + 4, wy + 26, TILE - 8, 3);
    }
    return;
  }

  const band = floorBandIndex(state.floor);
  if (band === 1) {
    if (kind === 0) {
      ctx.fillStyle = '#1e3a4a';
      ctx.fillRect(wx + 4, wy + 12, TILE - 8, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(wx + 4, wy + 14, TILE - 8, 2);
    } else if (kind === 1) {
      ctx.fillStyle = '#164e63';
      ctx.beginPath();
      ctx.arc(wx + 16, wy + 16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(wx + 14, wy + 14, 4, 4);
    } else if (kind === 2) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx + 13, wy + 3, 6, 26);
      ctx.fillStyle = '#155e75';
      ctx.fillRect(wx + 11, wy + 6, 10, 4);
      ctx.fillRect(wx + 11, wy + 22, 10, 4);
    } else if (kind === 3) {
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(wx + 6, wy + 6, 3, 3);
      ctx.fillRect(wx + 23, wy + 23, 3, 3);
    } else if (kind === 4) {
      ctx.fillStyle = '#155e75';
      ctx.fillRect(wx + 8, wy + 8, 16, 16);
      ctx.strokeStyle = '#22d3ee';
      ctx.strokeRect(wx + 8.5, wy + 8.5, 15, 15);
    } else {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(wx + 4, wy + 26, TILE - 8, 3);
    }
    return;
  }

  if (band === 2) {
    if (kind === 0) {
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(wx + 6, wy + 10, 20, 12);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(wx + 10, wy + 13, 12, 6);
    } else if (kind === 1) {
      ctx.fillStyle = '#431407';
      ctx.fillRect(wx, wy + 12, TILE, 8);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(wx, wy + 14, TILE, 2);
    } else if (kind === 2) {
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(wx + 8, wy + 6, 16, 20);
      ctx.fillStyle = '#fdba74';
      ctx.fillRect(wx + 12, wy + 12, 8, 8);
    } else if (kind === 3) {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(wx + 6, wy + 6, 3, 3);
      ctx.fillRect(wx + 23, wy + 6, 3, 3);
      ctx.fillRect(wx + 6, wy + 23, 3, 3);
      ctx.fillRect(wx + 23, wy + 23, 3, 3);
    } else if (kind === 4) {
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(wx + 11, wy + 4, 10, 24);
    } else {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
      ctx.fillRect(wx + 3, wy + 3, TILE - 6, 3);
    }
    return;
  }

  if (band === 3) {
    if (kind === 0) {
      ctx.fillStyle = '#3f3f2a';
      ctx.fillRect(wx + 3, wy + 14, TILE - 6, 5);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(wx + 3, wy + 15, TILE - 6, 1);
    } else if (kind === 1) {
      ctx.fillStyle = '#27271f';
      ctx.fillRect(wx + 7, wy + 7, 18, 18);
      ctx.strokeStyle = '#a3a36a';
      ctx.strokeRect(wx + 7.5, wy + 7.5, 17, 17);
    } else if (kind === 2) {
      ctx.fillStyle = '#eab308';
      for (let i = 0; i < 4; i++) ctx.fillRect(wx + i * 8, wy + 4, 4, TILE - 8);
    } else if (kind === 3) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(wx + 6, wy + 6, 3, 3);
      ctx.fillRect(wx + 23, wy + 23, 3, 3);
    } else if (kind === 4) {
      ctx.fillStyle = '#3f3f2a';
      ctx.fillRect(wx + 10, wy + 4, 12, 24);
      ctx.fillStyle = '#a3a36a';
      ctx.fillRect(wx + 13, wy + 8, 6, 16);
    } else {
      ctx.fillStyle = 'rgba(234, 179, 8, 0.18)';
      ctx.fillRect(wx + 4, wy + 26, TILE - 8, 3);
    }
    return;
  }

  if (kind === 0) {
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(wx + 3, wy + 14, TILE - 6, 5);
    ctx.fillStyle = '#71717a';
    ctx.fillRect(wx + 3, wy + 15, TILE - 6, 1);
  } else if (kind === 1) {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(wx + 8, wy + 8, 16, 16);
    ctx.fillStyle = '#52525b';
    for (let i = 0; i < 3; i++) ctx.fillRect(wx + 10, wy + 10 + i * 4, 12, 2);
  } else if (kind === 2) {
    ctx.fillStyle = 'rgba(120, 53, 15, 0.45)';
    ctx.fillRect(wx + 5, wy + 7, 10, 6);
    ctx.fillRect(wx + 16, wy + 18, 9, 5);
  } else if (kind === 3) {
    ctx.fillStyle = '#71717a';
    ctx.fillRect(wx + 6, wy + 6, 3, 3);
    ctx.fillRect(wx + 23, wy + 6, 3, 3);
    ctx.fillRect(wx + 6, wy + 23, 3, 3);
    ctx.fillRect(wx + 23, wy + 23, 3, 3);
  } else if (kind === 4) {
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(wx + 10, wy + 4, 4, 24);
    ctx.fillStyle = '#52525b';
    ctx.fillRect(wx + 11, wy + 4, 1, 24);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(wx + 4, wy + 4, TILE - 8, 2);
  }
}

function isRoomTile(x: number, y: number) {
  if (y < 0 || y >= MAP_H || x < 0 || x >= MAP_W) return false;
  const t = state.map[y][x];
  return t !== TILE_VOID && t !== TILE_WALL;
}

function drawMass(wx: number, wy: number, revealed: boolean, shade: number) {
  if (!revealed) {
    ctx.fillStyle = shade % 2 === 0 ? '#283142' : '#26303e';
    ctx.fillRect(wx, wy, TILE, TILE);
    return;
  }
  const band = floorBand(state.floor);
  ctx.fillStyle = shade % 3 === 0 ? band.massA : shade % 3 === 1 ? band.massB : band.massC;
  ctx.fillRect(wx, wy, TILE, TILE);
}

function drawVoidFill(x: number, y: number, wx: number, wy: number) {
  const revealed = tileNearExplored(x, y);
  drawMass(wx, wy, revealed, tileHash(x, y));
  if (revealed) drawFillDecor(fillTheme(), tileHash(x, y), wx, wy);
}

/** 部屋に接する外壁だけ、床との境に面と枠を付ける */
function drawOuterWall(x: number, y: number, wx: number, wy: number) {
  const revealed = tileNearExplored(x, y);
  drawMass(wx, wy, revealed, x + y * 2);
  const n = isRoomTile(x, y - 1);
  const s = isRoomTile(x, y + 1);
  const w = isRoomTile(x - 1, y);
  const e = isRoomTile(x + 1, y);
  const face = revealed ? '#18181b' : '#121826';
  const rim = revealed ? '#d4d4d8' : '#64748b';
  const cap = revealed ? '#52525b' : '#334155';

  ctx.fillStyle = cap;
  ctx.fillRect(wx + 3, wy + 3, TILE - 6, TILE - 6);
  ctx.strokeStyle = revealed ? '#71717a' : '#3b475e';
  ctx.lineWidth = 1;
  ctx.strokeRect(wx + 3.5, wy + 3.5, TILE - 7, TILE - 7);

  if (n) {
    ctx.fillStyle = face;
    ctx.fillRect(wx, wy, TILE, 6);
    ctx.fillStyle = rim;
    ctx.fillRect(wx, wy + 4, TILE, 2);
  }
  if (s) {
    ctx.fillStyle = face;
    ctx.fillRect(wx, wy + TILE - 8, TILE, 8);
    ctx.fillStyle = rim;
    ctx.fillRect(wx, wy + TILE - 8, TILE, 2);
    if (revealed) {
      const band = floorBand(state.floor);
      ctx.fillStyle = x % 2 === 0 ? band.hazard : '#09090b';
      ctx.fillRect(wx, wy + TILE - 4, TILE, 4);
    }
  }
  if (w) {
    ctx.fillStyle = face;
    ctx.fillRect(wx, wy, 6, TILE);
    ctx.fillStyle = rim;
    ctx.fillRect(wx + 4, wy, 2, TILE);
  }
  if (e) {
    ctx.fillStyle = face;
    ctx.fillRect(wx + TILE - 6, wy, 6, TILE);
    ctx.fillStyle = rim;
    ctx.fillRect(wx + TILE - 6, wy, 2, TILE);
  }

  if (revealed) {
    ctx.fillStyle = '#e4e4e7';
    ctx.fillRect(wx + 5, wy + 5, 2, 2);
    ctx.fillRect(wx + TILE - 7, wy + 5, 2, 2);
    ctx.fillRect(wx + 5, wy + TILE - 7, 2, 2);
    ctx.fillRect(wx + TILE - 7, wy + TILE - 7, 2, 2);
  }
}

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
      const explored = state.floor <= 0 || (zid >= 0 && state.exploredZones.has(zid));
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

  rebuildRevealMask();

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
      const wx = x * TILE;
      const wy = y * TILE;

      if (t === TILE_VOID) {
        drawVoidFill(x, y, wx, wy);
        continue;
      }

      if (t === TILE_WALL) {
        drawOuterWall(x, y, wx, wy);
        continue;
      }

      const zid = state.zoneMap[y] ? state.zoneMap[y][x] : -1;
      const explored = state.floor <= 0 || (zid >= 0 && state.exploredZones.has(zid));

      if (!explored) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#151c2c' : '#131928';
        ctx.fillRect(wx, wy, TILE, TILE);
        continue;
      }

      const fStyle = state.floorStyleMap[y] ? state.floorStyleMap[y][x] : 0;
      const band = floorBand(state.floor);
      if (fStyle === 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? band.plateA : band.plateB;
        ctx.fillRect(wx, wy, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fillRect(wx + 4, wy + 6, TILE - 8, 2);
        ctx.fillRect(wx + 4, wy + 15, TILE - 8, 2);
        ctx.fillRect(wx + 4, wy + 24, TILE - 8, 2);
      } else if (fStyle === 2) {
        ctx.fillStyle = (x + y) % 2 === 0 ? band.grateA : band.grateB;
        ctx.fillRect(wx, wy, TILE, TILE);
        ctx.strokeStyle = band.accent;
        ctx.globalAlpha = 0.12;
        ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? band.floorA : band.floorB;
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
    const band = floorBand(state.floor);
    const grad = ctx.createRadialGradient(tc.x, tc.y, 2, tc.x, tc.y, 42 * flicker);
    grad.addColorStop(0, band.glow);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tc.x, tc.y, 42 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = band.lamp;
    ctx.fillRect(tc.x - 2, tc.y - 2, 4, 4);
  }

  for (const f of state.hubFacilities) {
    RenderSystem.drawHubFacility(f);
  }

  for (const tr of state.traps) {
    if (!tr.armed || !Pathfinding.isTileExplored(tr.x, tr.y)) continue;
    ctx.save();
    ctx.translate(tr.x, tr.y);
    if (tr.type === 'spike') {
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(-10, 4, 20, 3);
      ctx.fillStyle = '#e4e4e7';
      for (let i = -8; i <= 8; i += 4) {
        ctx.beginPath();
        ctx.moveTo(i, 4);
        ctx.lineTo(i + 2, -6);
        ctx.lineTo(i + 4, 4);
        ctx.fill();
      }
    } else if (tr.type === 'oil') {
      ctx.fillStyle = 'rgba(24, 24, 27, 0.92)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (tr.type === 'shock') {
      ctx.strokeStyle = tr.cd > 0 ? '#52525b' : '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, 5);
      ctx.lineTo(0, -7);
      ctx.lineTo(2, 1);
      ctx.lineTo(7, -5);
      ctx.stroke();
    }
    ctx.restore();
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
    } else if (d.kind === 'orb') {
      const cy = d.y - d.z - Math.sin(d.bob) * 2.5;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 4, 5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
      ctx.beginPath();
      ctx.arc(d.x, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(d.x, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d1fae5';
      ctx.beginPath();
      ctx.arc(d.x - 1.4, cy - 1.6, 1.8, 0, Math.PI * 2);
      ctx.fill();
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
    if (!Pathfinding.isTileExplored(e.x, e.y)) continue;
    RenderSystem.drawEnemy(e);
    if (e.id === state.hoverEnemyId) {
      ctx.font = 'bold 11px DotGothic16, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      const label = e.hidden ? '木箱' : enemyLabel(e.kind);
      ctx.fillText(label, e.x + 1, e.y - e.r - 11);
      ctx.fillStyle = e.isBoss ? '#fca5a5' : '#fde68a';
      ctx.fillText(label, e.x, e.y - e.r - 12);
    }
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

  RenderSystem.drawSkillFx();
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
    if (aw.style === 'spin') {
      ctx.arc(x, y, aw.range, 0, Math.PI * 2);
    } else if (aw.style === 'shot' || aw.style === 'thrust') {
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(state.aimAng) * aw.range, y + Math.sin(state.aimAng) * aw.range);
    } else {
      const half = aw.style === 'smash' ? 1.45 : aw.style === 'cone' ? 0.72 : aw.style === 'grind' ? 0.62 : 1.15;
      ctx.arc(x, y, aw.range, state.aimAng - half, state.aimAng + half);
    }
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

  const p = state.player;
  const low = p.hp / p.maxHp < 0.3;
  if (state.hurtFlash > 0 || low) {
    const a = Math.max(state.hurtFlash / 0.38, low ? 0.22 + Math.sin(state.time * 6) * 0.06 : 0);
    const vg = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.28, canvas.width / 2, canvas.height / 2, canvas.height * 0.72);
    vg.addColorStop(0, 'rgba(127, 29, 29, 0)');
    vg.addColorStop(1, `rgba(127, 29, 29, ${Math.min(0.55, a)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  drawMinimap();
}
