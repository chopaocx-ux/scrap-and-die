import { petIcon } from '../data/petArt.ts';
import { getPetDef } from '../data/pets.ts';
import type { Pet } from '../types/index.ts';
import { drawHeld, drawTool } from './SkillRender.ts';
import { state } from './state.ts';
import { ctx } from './view.ts';

/** 1体ぶんの絵。left なら左を向く */
export function drawPetBody(id: string, x: number, y: number, size: number, left = false, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (left) ctx.scale(-1, 1);
  drawTool(petIcon(id), 0, 0, size, tilt);
  ctx.restore();
}

export function drawPet(pet: Pet) {
  const def = getPetDef(pet.id);
  const t = state.time;
  const walking = !!pet.moving;
  let lift = 0;
  let tilt = 0;
  if (def.float) lift = 7 + Math.sin(t * 4) * 2.5;
  else if (walking && pet.id !== 'vacbot' && pet.id !== 'minitrain') {
    lift = Math.abs(Math.sin(t * 14)) * (pet.id === 'frogbot' || pet.id === 'boltbunny' ? 5 : 2.5);
    tilt = Math.sin(t * 14) * 0.08;
  } else lift = Math.max(0, Math.sin(t * 3)) * 0.8;
  if (pet.id === 'goldgear') tilt = Math.sin(t * 2.5) * 0.15;

  const m = pet.motion;
  const ang = m ? m.ang : pet.facing;
  const held = state.petSlot[0];

  ctx.save();
  ctx.translate(pet.x, pet.y);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 10, def.float ? 7 : 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (pet.id === 'goldgear' || pet.id === 'bulbghost') {
    const g = ctx.createRadialGradient(0, -lift, 2, 0, -lift, 22);
    g.addColorStop(0, pet.id === 'goldgear' ? 'rgba(251,191,36,0.55)' : 'rgba(254,249,195,0.4)');
    g.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-22, -lift - 22, 44, 44);
  }

  ctx.translate(0, -lift);
  const drawToolHeld = () => {
    const type = m?.tool ?? (held?.category === 'weapon' ? held.type : null);
    if (!type) return;
    ctx.save();
    if (!m) ctx.scale(0.8, 0.8);
    drawHeld(type, ang, m, true);
    ctx.restore();
  };
  // 上を向いているときは工具を体の後ろに回す
  const behind = !m && Math.sin(ang) < -0.5;
  if (behind) drawToolHeld();
  drawPetBody(pet.id, 0, 0, 24, Math.cos(ang) < -0.05, tilt);
  if (!behind) drawToolHeld();
  ctx.restore();
}
