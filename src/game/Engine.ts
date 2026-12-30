import { getPetDef } from '../data/pets.ts';
import { useGameStore } from '../store/useGameStore.ts';
import { floorTitle } from '../data/floors.ts';
import { AudioSystem } from './AudioSystem.ts';
import { noteHeldItems } from './Codex.ts';
import { CombatSystem } from './CombatSystem.ts';
import { BAG_SIZE, FLOOR_TEST, TILE, TILE_RETURN, TILE_STAIRS, dist } from './constants.ts';
import { DecalLayer } from './DecalLayer.ts';
import { DungeonGen } from './DungeonGen.ts';
import { updateEnemies, updatePet } from './EntityAI.ts';
import { EntitySystem } from './EntitySystem.ts';
import { attachInput, getMove } from './InputManager.ts';
import { ItemFactory } from './ItemFactory.ts';
import { Pathfinding } from './Pathfinding.ts';
import { draw } from './RenderSystem.ts';
import { loadSave } from './save.ts';
import { dragState, mouse, state } from './state.ts';
import { UISystem } from './UISystem.ts';
import { canvas, centerCamera, refreshMouseWorld, setCanvas, zoom } from './view.ts';

export function startGame() {
  AudioSystem.init();
  Object.assign(state, { floor: 0, maxFloor: 0, kills: 0, totalGold: 0, stairsCd: 0.8, activeSlot: 0 });

  state.hotbar = [
    ItemFactory.createWeapon(1, 'wrench', 'common'),
    ItemFactory.createWeapon(1, 'nailgun', 'common'),
    null,
    null,
  ];
  state.bag = Array(BAG_SIZE).fill(null);
  state.bag[0] = ItemFactory.createFood(1, 'canned');
  state.bag[1] = ItemFactory.createFood(1, 'energy');
  state.bag[2] = ItemFactory.createFood(1, 'ramen');

  const pos = DungeonGen.generateHub();
  state.player = EntitySystem.createPlayer(pos.x, pos.y);
  EntitySystem.spawnEquippedPet();
  centerCamera();

  UISystem.closeAllModals();
  UISystem.setMode('play');
  noteHeldItems();
  UISystem.renderInventory();
  UISystem.toast('上のリフトから1Fへ');
}

export function enterFloor(targetFloor: number) {
  state.floor = targetFloor;
  if (targetFloor > 0) {
    state.maxFloor = Math.max(state.maxFloor, targetFloor);
    state.bestFloor = Math.max(state.bestFloor, targetFloor);
  }
  state.stairsCd = 1.2;
  const pos = targetFloor === 0 ? DungeonGen.generateHub() : targetFloor === FLOOR_TEST ? DungeonGen.generateTestRoom() : DungeonGen.generate(targetFloor);
  state.player.x = pos.x;
  state.player.y = pos.y;
  Pathfinding.revealCurrentZone();

  if (state.pet) Object.assign(state.pet, { x: pos.x + 22, y: pos.y + 12, path: [], pathCd: 0 });
  centerCamera();
  UISystem.renderInventory();

  if (targetFloor === 0) UISystem.toast('0F: WAITING ROOM へ帰還した', 'text-yellow-300 font-bold');
  else if (targetFloor === FLOOR_TEST) UISystem.toast('テストルーム。工具棚で持ち替えて試せる', 'text-cyan-300 font-bold');
  else if (targetFloor % 10 === 0) UISystem.toast(`⚠ ${targetFloor}F: 大ボス専用アリーナ。鉄扉を破って挑め`, 'text-rose-400 font-bold');
  else if (targetFloor % 5 === 0) UISystem.toast(`⚠ ${targetFloor}F: 中ボス専用アリーナ。準備を整えて突入せよ`, 'text-amber-300 font-bold');
  else UISystem.toast(`${floorTitle(targetFloor)} に到達`, 'text-yellow-300 font-bold');
}

export function confirmFloorMove() {
  UISystem.closeAllModals();
  enterFloor(state.floorTarget);
}

export function quitToTitle() {
  UISystem.closeAllModals();
  UISystem.setMode('title');
}

export function toggleSound() {
  AudioSystem.enabled = !AudioSystem.enabled;
  useGameStore.setState({ soundOn: AudioSystem.enabled });
}

export function openPetFromHud() {
  if (state.mode !== 'play' || state.modalOpen) return;
  if (state.floor === 0) UISystem.openModal('pet');
  else UISystem.toast(state.equippedPetId ? `${getPetDef(state.equippedPetId).name}が同行中。変更は0Fでできます` : 'ペットは連れていない。変更は0Fでできます', 'text-fuchsia-300');
}

export function update(dt: number) {
  if (state.mode !== 'play' || state.modalOpen || state.paused || useGameStore.getState().bagOpen) return;
  const p = state.player;
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 28);
  state.hurtFlash = Math.max(0, state.hurtFlash - dt);
  state.stairsCd = Math.max(0, state.stairsCd - dt);

  p.autoAtkCd = Math.max(0, p.autoAtkCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.speedBuff = Math.max(0, p.speedBuff - dt);
  p.atkBuff = Math.max(0, p.atkBuff - dt);
  p.slowTimer = Math.max(0, p.slowTimer - dt);
  p.stunTimer = Math.max(0, p.stunTimer - dt);
  p.burnTimer = Math.max(0, p.burnTimer - dt);
  p.poisonTimer = Math.max(0, p.poisonTimer - dt);
  p.resistTimer = Math.max(0, p.resistTimer - dt);
  p.statusCd = Math.max(0, p.statusCd - dt);
  if (p.statusCd <= 0 && (p.burnTimer > 0 || (p.poisonTimer > 0 && p.resistTimer <= 0))) {
    p.statusCd = 0.5;
    CombatSystem.damagePlayer(Math.max(1, Math.round(p.maxHp * 0.03)));
    if (state.mode !== 'play') return;
  }

  for (const tr of state.traps) {
    tr.cd = Math.max(0, tr.cd - dt);
    if (tr.armed && dist(p.x, p.y, tr.x, tr.y) < 16) CombatSystem.triggerTrap(tr);
  }

  const mpRegen = p.speedBuff > 0 ? 46 : 25;
  p.mp = Math.min(p.maxMp, p.mp + mpRegen * dt);

  for (const w of state.hotbar) {
    if (w && w.category === 'weapon' && w.cdLeft > 0) w.cdLeft = Math.max(0, w.cdLeft - dt);
  }

  const { x: mx, y: my } = getMove();
  state.moving = p.stunTimer <= 0 && (mx !== 0 || my !== 0);
  if (state.moving) {
    if (state.touch) p.facing = Math.atan2(my, mx);
    const len = Math.hypot(mx, my);
    const slowed = p.slowTimer > 0 ? 0.55 : 1;
    const curSpeed = (p.speedBuff > 0 ? p.speed * 1.32 : p.speed) * slowed;
    Pathfinding.moveWithCollision(p, (mx / len) * curSpeed * dt, (my / len) * curSpeed * dt, true);
    if (state.floor > 0) Pathfinding.revealCurrentZone();
  }

  if (state.floor <= 0) {
    for (const f of state.hubFacilities) {
      if (f.type === 'campfire') {
        f.healCd = Math.max(0, (f.healCd || 0) - dt);
        if (dist(p.x, p.y, f.x, f.y) < 64 && f.healCd <= 0 && (p.hp < p.maxHp || p.mp < p.maxMp)) {
          p.hp = p.maxHp;
          p.mp = p.maxMp;
          f.healCd = 1.5;
          AudioSystem.pickup();
          EntitySystem.addText(p.x, p.y - 20, 'FULL RECOVER!', '#34d399', 13);
        }
      }
    }
  }

  CombatSystem.tryAutoAttack();
  if (mouse.down && !dragState.active) CombatSystem.castWeaponSkill(true);
  for (let i = state.burstQueue.length - 1; i >= 0; i--) {
    const bq = state.burstQueue[i];
    bq.delay -= dt;
    if (bq.delay <= 0) {
      if (bq.slash) CombatSystem.resolveSlash(bq.weapon, bq.ang, bq.slash.index, bq.slash.total, bq.slash.dmg);
      else if (bq.tick) CombatSystem.resolveTick(bq.weapon, bq.ang, bq.tick.kind, bq.tick.index, bq.tick.total, bq.tick.dmg);
      else if (bq.smash) CombatSystem.resolveSmash(bq.weapon, bq.ang, bq.smash.dmg);
      else CombatSystem.fireWeaponVolley(bq.weapon, bq.ang);
      state.burstQueue.splice(i, 1);
    }
  }

  if (state.stairsCd <= 0) {
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor(p.y / TILE);
    const tile = state.map[ty] && state.map[ty][tx];
    if (tile === TILE_STAIRS) {
      if (state.enemies.some(e => e.isBoss)) {
        UISystem.toast('ボスを倒すまでリフトは動きません', 'text-rose-400');
        state.stairsCd = 1.2;
      } else {
        UISystem.openFloorModal(state.floor + 1);
      }
    } else if (tile === TILE_RETURN) {
      UISystem.openFloorModal(0);
    }
  }

  if (state.floor === FLOOR_TEST) {
    if (state.enemies.length === 0) {
      state.waveCd -= dt;
      if (state.waveCd <= 0) {
        DungeonGen.spawnTestEnemies();
        state.waveCd = 2.2;
      }
    } else state.waveCd = 2.2;
  }

  updatePet(dt);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateDrops(dt);
  updateEffects(dt);

  const targetCamX = p.x - canvas.width / (2 * zoom);
  const targetCamY = p.y - canvas.height / (2 * zoom);
  state.camera.x += (targetCamX - state.camera.x) * Math.min(1, dt * 11);
  state.camera.y += (targetCamY - state.camera.y) * Math.min(1, dt * 11);
  refreshMouseWorld();
  UISystem.updateHud();
}

function updateProjectiles(dt: number) {
  const p = state.player;
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    pr.rot += dt * 18;

    if (pr.boomerang && pr.life < pr.maxLife * 0.45) {
      const ang = Math.atan2(p.y - pr.y, p.x - pr.x);
      pr.vx = Math.cos(ang) * 360;
      pr.vy = Math.sin(ang) * 360;
    }

    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    let remove = pr.life <= 0;
    let landed = false; // 壁に当たった瞬間に寿命も尽きたとき、投げた物が2個に増えるのを防ぐ
    if (Pathfinding.isSolid(pr.x, pr.y)) {
      const hitDoor = Pathfinding.getClosedDoorAtTile(Math.floor(pr.x / TILE), Math.floor(pr.y / TILE));
      if (hitDoor) {
        AudioSystem.doorClank();
        EntitySystem.spawnDebris(pr.x, pr.y, 4, ['#facc15', '#ffffff'], false);
      }
      if (pr.explosive) CombatSystem.explode(pr.x, pr.y, 58, pr.atk, pr.from === 'player');
      if (pr.kind === 'thrown') {
        landed = true;
        pr.x -= pr.vx * dt * 2;
        pr.y -= pr.vy * dt * 2;
        CombatSystem.resolveThrownImpact(pr, null);
      }
      remove = true;
    }

    if (!remove && pr.from === 'player') {
      for (const e of [...state.enemies]) {
        if (pr.hitIds.has(e.id)) continue;
        if (dist(pr.x, pr.y, e.x, e.y) < pr.r + e.r) {
          pr.hitIds.add(e.id);
          if (pr.explosive) {
            CombatSystem.explode(pr.x, pr.y, 64, pr.atk, true);
            remove = true;
            break;
          }
          if (pr.kind === 'thrown') {
            CombatSystem.resolveThrownImpact(pr, e);
            remove = true;
            break;
          }
          CombatSystem.hitWeapon = pr.weapon ?? null;
          CombatSystem.damageEnemy(e, pr.atk, Math.atan2(pr.vy, pr.vx), 80);
          CombatSystem.hitWeapon = null;
          if (pr.pierce > 0) pr.pierce -= 1;
          else { remove = true; break; }
        }
      }
      if (!remove) {
        for (const prop of [...state.props]) {
          if (dist(pr.x, pr.y, prop.x, prop.y) < pr.r + 12) {
            CombatSystem.damageProp(prop, pr.atk);
            if (pr.kind === 'thrown') {
              CombatSystem.resolveThrownImpact(pr, null);
              remove = true;
            } else if (pr.explosive) {
              CombatSystem.explode(pr.x, pr.y, 64, pr.atk, true);
              remove = true;
            }
            break;
          }
        }
      }
    } else if (!remove && pr.from === 'enemy') {
      if (dist(pr.x, pr.y, p.x, p.y) < pr.r + p.r) {
        if (pr.poison && p.resistTimer <= 0) p.poisonTimer = Math.max(p.poisonTimer, 3.2);
        CombatSystem.damagePlayer(pr.atk);
        remove = true;
      }
    }

    if (remove) {
      if (pr.kind === 'thrown' && pr.life <= 0 && !landed) CombatSystem.resolveThrownImpact(pr, null);
      else if (pr.from === 'player' && pr.kind !== 'thrown' && !pr.explosive) {
        const ang = Math.atan2(pr.vy, pr.vx);
        EntitySystem.addFx(pr.kind === 'wrench' ? 'ring' : 'spark', pr.x, pr.y, ang, pr.color, pr.kind === 'saw' ? 16 : 11, 0.16);
      }
      state.projectiles.splice(i, 1);
    }
  }
}

/** ドロップ品のバウンドとコインの吸引 */
function updateDrops(dt: number) {
  const p = state.player;
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const d = state.drops[i];
    d.bob += dt * 4.5;
    if (d.z > 0 || d.vz > 0) {
      d.vz -= 360 * dt;
      d.z += d.vz * dt;
      if (d.z <= 0) {
        d.z = 0;
        d.vz = Math.abs(d.vz) > 45 ? -d.vz * 0.42 : 0;
        d.vx *= 0.6;
        d.vy *= 0.6;
      }
    } else {
      d.vx *= Math.pow(0.02, dt);
      d.vy *= Math.pow(0.02, dt);
    }

    if (!Pathfinding.isSolid(d.x + d.vx * dt, d.y)) d.x += d.vx * dt;
    if (!Pathfinding.isSolid(d.x, d.y + d.vy * dt)) d.y += d.vy * dt;

    if (d.kind === 'coin' || d.kind === 'orb') {
      const dp = dist(d.x, d.y, p.x, p.y);
      const dm = dist(d.x, d.y, mouse.worldX, mouse.worldY);
      if (dp < 85 || dm < 75) {
        const ang = Math.atan2(p.y - d.y, p.x - d.x);
        d.x += Math.cos(ang) * 320 * dt;
        d.y += Math.sin(ang) * 320 * dt;
      }
      if (dp < 18) {
        if (d.kind === 'coin') {
          const val = d.item.value;
          p.gold += val;
          state.totalGold += val;
          AudioSystem.coin();
          EntitySystem.addText(p.x, p.y - 16, `+${val} SC`, '#fcd34d', 11);
          state.drops.splice(i, 1);
        } else if (p.hp < p.maxHp) {
          const heal = d.item.heal;
          p.hp = Math.min(p.maxHp, p.hp + heal);
          AudioSystem.pickup();
          EntitySystem.addText(p.x, p.y - 16, `+${heal} HP`, '#34d399', 11);
          state.drops.splice(i, 1);
        }
      }
    }
  }
}

function updateEffects(dt: number) {
  for (let i = state.debris.length - 1; i >= 0; i--) {
    const db = state.debris[i];
    db.life -= dt;
    db.vx *= Math.pow(0.06, dt);
    db.vy *= Math.pow(0.06, dt);
    db.x += db.vx * dt;
    db.y += db.vy * dt;
    if (db.life <= 0) {
      if (db.stain && !Pathfinding.isSolid(db.x, db.y, true)) {
        DecalLayer.stampRect(db.x, db.y, db.size, db.color, 0.68);
      }
      state.debris.splice(i, 1);
    }
  }

  for (let i = state.slashes.length - 1; i >= 0; i--) {
    state.slashes[i].life -= dt;
    if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
  }
  for (let i = state.shockZones.length - 1; i >= 0; i--) {
    state.shockZones[i].life -= dt;
    if (state.shockZones[i].life <= 0) state.shockZones.splice(i, 1);
  }
  for (let i = state.skillFx.length - 1; i >= 0; i--) {
    state.skillFx[i].life -= dt;
    if (state.skillFx[i].life <= 0) state.skillFx.splice(i, 1);
  }
  if (state.skillMotion) {
    state.skillMotion.life -= dt;
    if (state.skillMotion.life <= 0) state.skillMotion = null;
  }
  for (let i = state.texts.length - 1; i >= 0; i--) {
    state.texts[i].life -= dt;
    state.texts[i].y -= 26 * dt;
    if (state.texts[i].life <= 0) state.texts.splice(i, 1);
  }
}

/** Canvas にゲームをつなぐ。戻り値で停止する */
export function mountEngine(el: HTMLCanvasElement) {
  if (!DecalLayer.canvas) DecalLayer.init();
  setCanvas(el);
  if (state.mode === 'title') {
    loadSave();
    useGameStore.setState({
      bestFloor: state.bestFloor,
      seenEnemies: [...state.seenEnemies],
      seenWeapons: [...state.seenWeapons],
      seenCans: [...state.seenCans],
      ownedPets: [...state.ownedPets],
    });
  }
  const detach = attachInput();
  let raf = 0;
  let last = performance.now();
  const loop = (ts: number) => {
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    update(dt);
    draw();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    detach();
  };
}
