import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { beforeEach, test } from 'node:test';

// ブラウザの代わりになる最小限の部品
const saved = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) },
});
const fakeCanvas = { clientWidth: 1280, clientHeight: 720, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
Object.assign(globalThis, { document: { createElement: () => ({ ...fakeCanvas }) } });

const { BOSSES, bossDamage, bossForFloor } = await import('../src/data/bosses.ts');
const { inBossZone, startBossMove } = await import('../src/game/BossSystem.ts');
const { Pathfinding } = await import('../src/game/Pathfinding.ts');
const { floorBand, floorTitle, isAquarium, isArcade, isPark, isStation, startFloors } = await import('../src/data/floors.ts');
const { AudioSystem } = await import('../src/game/AudioSystem.ts');
const { CombatSystem } = await import('../src/game/CombatSystem.ts');
const { InventoryDnD } = await import('../src/game/InventoryDnD.ts');
const { CELL_PAD, FLOOR_TEST, MAP_H, MAP_W, TILE, TILE_FLOOR, TILE_RETURN, TILE_STAIRS, TILE_VOID, TILE_WALL, STORAGE_SIZE } = await import('../src/game/constants.ts');
const { WEAPON_TEMPLATES } = await import('../src/data/weapons.ts');
const { AFFIXES, AFFIX_POOL, affixFits, affixWeight, applyAffix, modCount, modLabels, slotRates } = await import('../src/data/affixes.ts');
const { DROPS, DROP_RATES, dropSources, floorDrops, legendRate } = await import('../src/data/drops.ts');
const { CANS, canDrops } = await import('../src/data/cans.ts');
const { AQUARIUM_ENEMIES, ARCADE_ENEMIES, ENEMIES, PARK_ENEMIES, FAMILIES, enemyPool, enemyWeights, pickEnemy } = await import('../src/data/enemies.ts');
const { TOOL_ART, itemArt } = await import('../src/data/toolArt.ts');
const { SKILLS, fireSkill } = await import('../src/game/SkillSystem.ts');
const { PET_CATALOG, PET_COOLDOWN, PET_GACHA_COST } = await import('../src/data/pets.ts');
type WeaponType = keyof typeof WEAPON_TEMPLATES;
const { DungeonGen } = await import('../src/game/DungeonGen.ts');
const { confirmFloorMove, enterFloor, quitToTitle, resetSaveData, selectStartFloor, setVolume, startGame, update } = await import('../src/game/Engine.ts');
const { EntitySystem } = await import('../src/game/EntitySystem.ts');
const { getInteraction, openChestGacha, claimChestReward, equipPet, sellItem, givePetWeapon, takePetWeapon, rollPetGacha, transferStorage, storeAllFromBag, sortStorage } = await import('../src/game/HubActions.ts');
const { useGameStore } = await import('../src/store/useGameStore.ts');
const { UISystem } = await import('../src/game/UISystem.ts');
const { ItemFactory } = await import('../src/game/ItemFactory.ts');
const { loadSave, loadVolume, writeSave } = await import('../src/game/save.ts');
const { state } = await import('../src/game/state.ts');
const { frameScale, setCanvas, updateMouse } = await import('../src/game/view.ts');
const { mouse } = await import('../src/game/state.ts');
const { applyUpdate, buildId, watchUpdate } = await import('../src/game/AppUpdate.ts');

setCanvas(fakeCanvas as unknown as HTMLCanvasElement);
AudioSystem.init = () => {};
AudioSystem.enabled = false;

beforeEach(() => {
  useGameStore.setState({ bagOpen: false });
  startGame();
});

/** 開始位置から歩いて（鉄扉は壊せる前提で）届くタイル */
function reachable(x: number, y: number) {
  const seen = new Set<string>();
  const queue = [[Math.floor(x / TILE), Math.floor(y / TILE)]];
  while (queue.length) {
    const [tx, ty] = queue.pop()!;
    const t = state.map[ty]?.[tx];
    const key = `${tx},${ty}`;
    if (t === undefined || t === TILE_VOID || t === TILE_WALL || seen.has(key)) continue;
    seen.add(key);
    queue.push([tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]);
  }
  return seen;
}

test('どの階でも開始位置から昇りリフトと敵に届く', () => {
  for (let i = 0; i < 40; i++) {
    for (let floor = 1; floor <= 20; floor++) {
      const pos = DungeonGen.generate(floor);
      const seen = reachable(pos.x, pos.y);
      const y = state.map.findIndex(row => row.includes(TILE_STAIRS));
      assert.ok(seen.has(`${state.map[y].indexOf(TILE_STAIRS)},${y}`), `${floor}F: リフトに届かない`);
      for (const e of state.enemies) assert.ok(seen.has(`${Math.floor(e.x / TILE)},${Math.floor(e.y / TILE)}`), `${floor}F: 敵に届かない`);
      assert.equal(state.enemies.filter(e => e.isBoss).length, floor % 5 === 0 ? 1 : 0);
      assert.equal(state.enemies.some(e => e.isMajor), floor % 10 === 0);
    }
  }
});

test('床はマップの端に届かず、必ず外壁で囲まれる', () => {
  const isOpen = (x: number, y: number) => {
    const t = state.map[y]?.[x];
    return t !== undefined && t !== TILE_VOID && t !== TILE_WALL;
  };
  const checkEnclosed = (label: string) => {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (!isOpen(x, y)) continue;
        assert.ok(x >= CELL_PAD && y >= CELL_PAD && x < MAP_W - CELL_PAD && y < MAP_H - CELL_PAD, `${label}: 床が端に近すぎる`);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) assert.notEqual(state.map[y + dy][x + dx], TILE_VOID, `${label}: 外壁が欠けている`);
        }
      }
    }
  };
  DungeonGen.generateHub();
  checkEnclosed('ロビー');
  DungeonGen.generateTestRoom();
  checkEnclosed('テストルーム');

  for (let i = 0; i < 15; i++) {
    for (let floor = 1; floor <= 40; floor++) {
      const pos = DungeonGen.generate(floor);
      const label = `${floor}F`;
      checkEnclosed(label);
      const seen = reachable(pos.x, pos.y);
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) if (isOpen(x, y)) assert.ok(seen.has(`${x},${y}`), `${label}: 届かない床がある`);
      }
      for (const a of state.rooms) {
        for (const b of state.rooms) {
          if (a === b) continue;
          const gap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));
          assert.ok(gap >= CELL_PAD * 2, `${label}: 部屋どうしが近すぎる`);
        }
      }
      const doorTiles = new Set<string>();
      for (const dr of state.doors) {
        for (const { tx, ty } of dr.tiles) {
          assert.equal(state.map[ty][tx], TILE_FLOOR, `${label}: 鉄扉が床の上にない`);
          assert.ok(!doorTiles.has(`${tx},${ty}`), `${label}: 鉄扉が重なっている`);
          doorTiles.add(`${tx},${ty}`);
        }
        const [p, q] = dr.tiles;
        const sides = dr.horizontal ? [[p.tx - 1, p.ty], [q.tx + 1, q.ty]] : [[p.tx, p.ty - 1], [q.tx, q.ty + 1]];
        for (const [x, y] of sides) assert.equal(state.map[y][x], TILE_WALL, `${label}: 鉄扉の横が開いている`);
      }
    }
  }
});

test('投げた工具は必ず1個だけ床に落ちる', () => {
  for (let i = 0; i < 400; i++) {
    enterFloor(1);
    state.enemies = [];
    state.props = [];
    const wrench = ItemFactory.createWeapon(1, 'wrench', 'common');
    const ang = Math.random() * Math.PI * 2;
    const d = 55 + Math.random() * 300;
    CombatSystem.throwItem(wrench, state.player.x + Math.cos(ang) * d, state.player.y + Math.sin(ang) * d);
    for (let f = 0; f < 60; f++) {
      state.stairsCd = 1;
      update(1 / 60);
    }
    assert.equal(state.drops.filter(dr => dr.item === wrench).length, 1);
  }
});

test('接触オートは敵を傷つけず、木箱だけ壊す', () => {
  enterFloor(1);
  state.pet = null;
  state.enemies = [];
  state.props = [];
  const p = state.player;
  EntitySystem.spawnEnemy(p.x + 30, p.y, 1);
  const enemy = state.enemies[0];
  const hp = enemy.hp;
  p.autoAtkCd = 0;
  CombatSystem.tryAutoAttack();
  assert.equal(enemy.hp, hp);

  state.props = [{ x: p.x + 28, y: p.y, hp: 20, type: 'crate' }];
  p.autoAtkCd = 0;
  CombatSystem.tryAutoAttack();
  assert.ok(state.props.length === 0 || state.props[0].hp < 20);
});

test('レンチの薙ぎは前方だけ当たり、斬撃の合計は単発と同じ', () => {
  state.enemies = [];
  state.props = [];
  state.pet = null;
  const p = state.player;
  p.autoAtkCd = 99;
  EntitySystem.spawnEnemy(p.x + 46, p.y, 1);
  EntitySystem.spawnEnemy(p.x - 46, p.y, 1);
  const front = state.enemies[0];
  const back = state.enemies[1];
  const frontHp = front.hp;
  const backHp = back.hp;
  CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, 'wrench', 'common'), 0);
  assert.ok(front.hp < frontHp);
  assert.equal(back.hp, backHp);

  state.enemies = [];
  EntitySystem.spawnEnemy(p.x + 70, p.y, 1);
  const target = state.enemies[0];
  const hp = target.hp;
  const saw = ItemFactory.createWeapon(1, 'saw', 'common');
  const dmg = Math.round((saw.atk + p.level * 2) * CombatSystem.getPlayerAtkMult());
  CombatSystem.fireWeaponVolley(saw, 0);
  for (let f = 0; f < 20; f++) {
    p.autoAtkCd = 99;
    state.stairsCd = 1;
    update(1 / 60);
  }
  assert.equal(hp - target.hp, dmg);
  assert.equal(state.projectiles.length, 0);
});

test('飛び道具では鉄扉が壊れない', () => {
  enterFloor(5);
  state.enemies = [];
  const door = state.doors[0];
  Object.assign(state.player, { x: door.x, y: door.y + 60 });
  CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, 'burner', 'common'), -Math.PI / 2);
  for (let f = 0; f < 60; f++) update(1 / 60);
  assert.equal(state.projectiles.length, 0);
  assert.equal(door.open, false);

  Object.assign(state.player, { x: door.x, y: door.y + 60 });
  CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, 'wrench', 'common'), -Math.PI / 2);
  assert.equal(door.open, false);
});

test('ボスを倒すとチェストが出て、報酬が工具箱に入る', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  enterFloor(10);
  CombatSystem.damageEnemy(state.enemies.find(e => e.isBoss)!, 1e6);
  assert.equal(state.chests.length, 1);
  openChestGacha(state.chests[0]);
  claimChestReward(); // 抽選中は受け取れない
  assert.equal(state.modalOpen, 'chest');
  for (let i = 0; i < 20; i++) t.mock.timers.tick(400);
  const reward = state.chestReward;
  claimChestReward();
  assert.ok(reward && state.bag.includes(reward));
  assert.equal(state.modalOpen, null);
});

test('ペットを連れていかない選択はセーブ後も残る', () => {
  equipPet('');
  assert.equal(state.equippedPetId, '');
  assert.equal(state.pet, null);
  writeSave();
  state.equippedPetId = 'hound';
  EntitySystem.spawnEquippedPet();
  loadSave();
  EntitySystem.spawnEquippedPet();
  assert.equal(state.equippedPetId, '');
  assert.equal(state.pet, null);
  equipPet('hound');
});

test('ロッカーとペットは死亡・再起動後も残り、壊れたセーブでも起動する', () => {
  state.storage[4] = ItemFactory.createLegendary(5);
  state.ownedPets = ['hound', 'drone'];
  state.equippedPetId = 'drone';
  const { name } = state.storage[4];
  CombatSystem.damagePlayer(9999);
  assert.equal(state.mode, 'gameover');
  startGame();
  assert.equal(state.storage[4]?.name, name);

  writeSave();
  Object.assign(state, { storage: Array(9).fill(null), ownedPets: ['hound'], equippedPetId: 'hound' });
  loadSave();
  assert.equal(state.storage[4]?.name, name);
  assert.ok(state.ownedPets.includes('drone'));
  assert.equal(state.equippedPetId, 'drone');

  for (const bad of ['{', '{"storage":[{"category":"weapon"}],"ownedPets":5,"petLevels":null}']) {
    saved.set('scrap-and-die:save:v1', bad);
    loadSave();
  }
  assert.ok(state.storage.every(s => s === null || typeof s.name === 'string'));
  assert.ok(state.ownedPets.includes('hound'));
});

test('新しい工具スキルは合計威力が単発と同じで、溶接は怯ませる', () => {
  state.enemies = [];
  state.props = [];
  state.pet = null;
  const p = state.player;
  p.autoAtkCd = 99;
  const check = (type: 'drill' | 'chainsaw' | 'grinder', distAhead: number) => {
    state.enemies = [];
    state.burstQueue = [];
    EntitySystem.spawnEnemy(p.x + distAhead, p.y, 1);
    const target = state.enemies[0];
    const hp = target.hp;
    const w = ItemFactory.createWeapon(1, type, 'common');
    const dmg = Math.round((w.atk + p.level * 2) * CombatSystem.getPlayerAtkMult());
    CombatSystem.fireWeaponVolley(w, 0);
    for (let f = 0; f < 30; f++) {
      p.autoAtkCd = 99;
      state.stairsCd = 1;
      update(1 / 60);
    }
    assert.equal(hp - target.hp, dmg, type);
  };
  check('drill', 50);
  check('chainsaw', 55);
  check('grinder', 40);

  state.enemies = [];
  EntitySystem.spawnEnemy(p.x + 80, p.y, 1);
  const welded = state.enemies[0];
  CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, 'welder', 'common'), 0);
  assert.ok(welded.stunTimer > 0);
});

test('テストルームは進行度を変えず、拠点へ戻れる', () => {
  const best = state.bestFloor;
  enterFloor(FLOOR_TEST);
  assert.equal(state.floor, FLOOR_TEST);
  assert.equal(state.bestFloor, best);
  assert.ok(state.enemies.length > 0);
  assert.ok(state.hubFacilities.some(f => f.type === 'rack'));
  const seen = reachable(state.player.x, state.player.y);
  const y = state.map.findIndex(row => row.includes(TILE_RETURN));
  assert.ok(seen.has(`${state.map[y].indexOf(TILE_RETURN)},${y}`));
  for (const type of Object.keys(WEAPON_TEMPLATES) as (keyof typeof WEAPON_TEMPLATES)[]) {
    CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, type, 'common'), 0);
  }
  enterFloor(0);
  assert.equal(state.floor, 0);
  assert.equal(state.bestFloor, best);
});

test('テストルームではドロップせず、敵はその場に留まる', () => {
  enterFloor(FLOOR_TEST);
  state.pet = null;
  state.drops = [];
  const enemy = state.enemies[0];
  CombatSystem.damageEnemy(enemy, 1e6);
  assert.equal(state.drops.length, 0);
  const spots = state.enemies.map(e => ({ e, x: e.x, y: e.y }));
  for (let f = 0; f < 45; f++) {
    state.player.autoAtkCd = 99;
    state.stairsCd = 1;
    update(1 / 60);
  }
  for (const spot of spots) {
    assert.equal(spot.e.x, spot.x);
    assert.equal(spot.e.y, spot.y);
  }
});

test('レベルアップしてもHPとSTは全回復しない', () => {
  const p = state.player;
  p.hp = 40;
  p.mp = 10;
  const maxHp = p.maxHp;
  const maxMp = p.maxMp;
  EntitySystem.grantExp(p.nextExp);
  assert.equal(p.level, 2);
  assert.equal(p.maxHp, maxHp + 16);
  assert.equal(p.maxMp, maxMp + 8);
  assert.equal(p.hp, 40);
  assert.equal(p.mp, 10);
});

test('敵は缶詰より工具を落としやすく、木箱の缶詰とコインは控えめ', () => {
  enterFloor(1);
  state.pet = null;
  const real = Math.random;
  const { weapon, can } = DROP_RATES.enemy;
  assert.ok(weapon > can);
  const items = () => state.drops.flatMap(d => (d.kind === 'item' ? [d.item.category] : []));
  const kill = (roll: number) => {
    Math.random = () => roll;
    state.drops = [];
    state.enemies = [];
    EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1, 'scrapper');
    CombatSystem.damageEnemy(state.enemies[0], 1e6);
    return items();
  };
  const smash = (roll: number) => {
    Math.random = () => roll;
    state.drops = [];
    state.props = [{ x: state.player.x + 40, y: state.player.y, hp: 5, type: 'crate' }];
    CombatSystem.damageProp(state.props[0], 10);
    return items();
  };
  try {
    assert.deepEqual(kill(weapon - 0.005), ['weapon']);
    assert.deepEqual(kill(weapon + 0.005), ['consumable']);
    assert.deepEqual(kill(weapon + can + 0.005), []);
    assert.deepEqual(smash(DROP_RATES.crate.can - 0.005), ['consumable']);
    assert.deepEqual(smash(DROP_RATES.crate.can + 0.005), []);

    Math.random = () => 0.5;
    state.drops = [];
    state.enemies = [];
    EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1);
    CombatSystem.damageEnemy(state.enemies[0], 1e6);
    assert.equal(state.drops.filter(d => d.kind === 'coin').length, 0);
  } finally {
    Math.random = real;
  }
});

test('各階を適当に戦っても例外や座標の破綻が起きない', () => {
  const pets = ['hound', 'drone', 'vacbot', 'sawcat'];
  for (let floor = 1; floor <= 12; floor++) {
    state.equippedPetId = pets[floor % 4];
    EntitySystem.spawnEquippedPet();
    state.petSlot[0] = ItemFactory.createWeapon(floor, null, 'unique');
    enterFloor(floor);
    for (const dr of state.doors) CombatSystem.smashDoor(dr);
    for (let f = 0; f < 900; f++) {
      Object.assign(state.player, { hp: 100, mp: 80 });
      state.stairsCd = 1;
      if (f % 20 === 0) CombatSystem.castWeaponSkill(false, CombatSystem.autoAim());
      if (f % 90 === 0) CombatSystem.throwItem(ItemFactory.createFood(floor), state.player.x + 100, state.player.y);
      update(1 / 60);
    }
    for (const o of [state.player, state.pet!, ...state.enemies, ...state.drops]) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y));
  }
});

test('階層名は10階ごとに帯が変わる', () => {
  assert.equal(floorTitle(1), '1F: 廃駅');
  assert.equal(floorTitle(5), '5F: MID-BOSS');
  assert.equal(floorTitle(11), '11F: 廃ゲームセンター');
  assert.equal(floorTitle(10), '10F: BOSS ARENA');
});

test('倒した敵と手にした工具は図鑑に残る', () => {
  assert.ok(state.seenWeapons.includes('pipe'));
  assert.ok(state.seenCans.includes('canned'));
  enterFloor(1);
  state.enemies = [];
  EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1);
  const kind = state.enemies[0].kind;
  CombatSystem.damageEnemy(state.enemies[0], 1e6);
  assert.ok(state.seenEnemies.includes(kind));

  writeSave();
  state.seenEnemies = [];
  state.seenWeapons = [];
  loadSave();
  assert.ok(state.seenEnemies.includes(kind));
  assert.ok(state.seenWeapons.includes('pipe'));
});

test('古いセーブに図鑑がなくても読める', () => {
  saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [], ownedPets: ['hound'], petLevels: { hound: 1 }, equippedPetId: 'hound', bestFloor: 3 }));
  state.seenEnemies = ['scrapper'];
  loadSave();
  assert.equal(state.bestFloor, 3);
  assert.deepEqual(state.seenEnemies, ['scrapper']);
});

test('同じモディファイアは効果が重なり、+2 のように表示される', () => {
  const w = ItemFactory.createWeapon(1, 'wrench', 'common');
  applyAffix(w, 'count', 2);
  applyAffix(w, 'stun');
  applyAffix(w, 'chill');
  assert.equal(w.count, 3);
  assert.ok(w.stun > 0 && w.chill > 0);
  assert.equal(w.element, 'ice');
  assert.deepEqual(modLabels(w.mods!), ['かず+2', 'スタン+1', '冷気+1']);
  let stacked = false;
  for (let i = 0; i < 300 && !stacked; i++) {
    const r = ItemFactory.rollAffixes(ItemFactory.createWeapon(1, 'wrench', 'common'), 5);
    stacked = r.affixes.some(a => /\+[2-5]$/.test(a));
  }
  assert.ok(stacked, '抽選で重複が起きる');
});

test('3枠以上の工具は階層に関係なく出にくく、枠が多いほど珍しい', () => {
  for (const f of [1, 10, 40, 99]) {
    const r = slotRates(f);
    assert.ok(Math.abs(r.reduce((a, b) => a + b) - 1) < 1e-9);
    assert.deepEqual(r.slice(3), slotRates(1).slice(3));
    assert.ok(r[2] > r[3] && r[3] > r[4] && r[4] > r[5]);
    const legend = legendRate(f);
    assert.ok(legend + (1 - legend) * (1 - r[0] - r[1]) < 0.2, `${f}Fのユニークが多すぎる`);
    assert.ok(legend < r[3] + r[4] + r[5], `${f}Fの固有ユニークが3枠以上の工具より出やすい`);
  }
  const seen = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 20000; i++) {
    const w = ItemFactory.createWeapon(1, 'wrench');
    if (w.rarity === 'legend') continue;
    const n = modCount(w.mods!);
    seen[n]++;
    assert.equal(w.rarity, n >= 2 ? 'unique' : n === 1 ? 'rare' : 'common');
  }
  assert.ok(seen[2] > seen[3] && seen[3] > seen[4] && seen[4] > seen[5] && seen[5] > 0, seen.join());
  assert.ok((seen[3] + seen[4] + seen[5]) / 20000 < 0.04);
});

test('価値の高いモディファイアほど出にくく、重なりにくい', () => {
  const sorted = [...AFFIX_POOL].sort((a, b) => a.value - b.value);
  for (let i = 1; i < sorted.length; i++) assert.ok(affixWeight(sorted[i], {}) <= affixWeight(sorted[i - 1], {}));
  const keep = (id: keyof typeof AFFIXES) => affixWeight(AFFIXES[id], { [id]: 1 }) / affixWeight(AFFIXES[id], {});
  assert.ok(keep('count') < keep('knock') / 4);
  assert.equal(affixWeight(AFFIXES.count, { count: 3 }), 0);
  assert.ok(affixWeight(AFFIXES.burst, { count: 1 }) < affixWeight(AFFIXES.burst, {}));
  for (let i = 0; i < 300; i++) {
    const w = ItemFactory.rollAffixes(ItemFactory.createWeapon(1, 'wrench', 'common'), 5);
    for (const id of Object.keys(w.mods!) as (keyof typeof AFFIXES)[]) assert.ok(affixFits(AFFIXES[id], WEAPON_TEMPLATES.wrench), id);
  }
});

test('敵ごとに落とす工具が決まっていて、どの工具にも入手先がある', () => {
  for (const t of Object.keys(WEAPON_TEMPLATES) as WeaponType[]) {
    assert.ok(dropSources(t).length > 0, t);
    assert.ok(TOOL_ART[t].parts.length > 0 && SKILLS[t], t);
  }
  for (const k of [...Object.keys(ENEMIES), ...Object.keys(BOSSES)] as (keyof typeof DROPS)[]) assert.ok(DROPS[k].length > 0 && FAMILIES[k], k);
  assert.ok(!floorDrops(1).some(([t]) => t === 'laser'));
  assert.ok(floorDrops(31).some(([t]) => t === 'laser'));
  enterFloor(31);
  state.pet = null;
  for (let i = 0; i < 200; i++) {
    state.enemies = [];
    EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 31, 'walker');
    CombatSystem.damageEnemy(state.enemies[0], 1e9);
  }
  const got = state.drops.flatMap(d => (d.kind === 'item' && d.item.category === 'weapon' ? [d.item.type] : []));
  assert.ok(got.length > 0);
  assert.ok(got.every(t => DROPS.walker.some(([w]) => w === t)));
});

test('古いセーブの工具も今の表示とアイコンで読める', () => {
  const old = { ...ItemFactory.createWeapon(1, 'wrench', 'unique'), icon: '🔧', affixes: ['かず+1', '射程+'], mods: undefined, count: 2 };
  saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [old] }));
  loadSave();
  const w = state.storage[0]!;
  assert.ok(w.category === 'weapon');
  assert.equal(w.icon, 'wrench');
  assert.equal(w.count, 2);
  assert.deepEqual(w.affixes, ['かず+1', '射程+1']);
  state.storage[0] = null;
  writeSave();
});

function arena() {
  enterFloor(FLOOR_TEST);
  state.pet = null;
  state.enemies = [];
  state.props = [];
  state.burstQueue = [];
  state.fields = [];
  state.projectiles = [];
  state.waveCd = 99;
  const p = state.player;
  p.x -= 100;
  p.autoAtkCd = 99;
  return p;
}
function dummy(x: number, y: number, kind: keyof typeof ENEMIES = 'heavy') {
  EntitySystem.spawnEnemy(x, y, 1, kind);
  const e = state.enemies[state.enemies.length - 1];
  e.hp = e.maxHp = 10000;
  return e;
}

test('どの工具の技も前方の敵に当たり、終わると片付く', () => {
  for (const t of Object.keys(WEAPON_TEMPLATES) as WeaponType[]) {
    const p = arena();
    const e = dummy(p.x + 70, p.y);
    CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, t, 'common'), 0);
    step(1.2);
    assert.ok(e.hp < e.maxHp, `${t} が当たらない`);
    step(6);
    assert.equal(state.fields.length + state.projectiles.length + state.burstQueue.length, 0, `${t} が残っている`);
  }
});

test('どのモディファイアを付けても技が動き、多段ヒットや爆発にも乗る', () => {
  const types = Object.keys(WEAPON_TEMPLATES) as WeaponType[];
  for (const t of types) {
    const p = arena();
    dummy(p.x + 70, p.y);
    dummy(p.x + 110, p.y + 30, 'scrapper');
    const w = ItemFactory.createWeapon(1, t, 'common');
    for (const a of AFFIX_POOL) if (affixFits(a, WEAPON_TEMPLATES[t]) && a.id !== 'execute') applyAffix(w, a.id);
    state.hotbar[0] = w;
    CombatSystem.fireWeaponVolley(w, 0);
    step(1);
    assert.ok(Number.isFinite(p.hp) && Number.isFinite(p.x), t);
  }
  for (const t of ['chainsaw', 'burner', 'hammer'] as const) {
    const p = arena();
    p.hp = 10;
    const e = dummy(p.x + 60, p.y);
    const w = ItemFactory.createWeapon(10, t, 'common');
    applyAffix(w, 'leech');
    applyAffix(w, 'sunder');
    CombatSystem.fireWeaponVolley(w, 0);
    step(0.8);
    assert.ok(p.hp > 10 && e.sunderTimer! > 0, t);
  }
});

test('装備中の強化はホットバーにある間だけ効く', () => {
  const p = arena();
  const w = ItemFactory.createWeapon(1, 'wrench', 'common');
  applyAffix(w, 'vitality', 2);
  applyAffix(w, 'guard');
  state.hotbar[1] = w;
  step(0.05);
  assert.equal(p.maxHp, 124);
  p.hp = 100;
  CombatSystem.damagePlayer(50);
  assert.equal(p.hp, 54);
  state.hotbar[1] = null;
  step(0.05);
  assert.equal(p.maxHp, 100);
});

test('ウインチは敵を引き寄せ、深い階の敵も襲ってくる', () => {
  enterFloor(5);
  for (const dr of state.doors) CombatSystem.smashDoor(dr);
  state.pet = null;
  state.enemies = [];
  state.props = [];
  const p = state.player;
  const a = state.bossArena!;
  Object.assign(p, { x: a.x + a.w / 2, y: a.y + a.h / 2 + 100, hp: 1e6, maxHp: 1e6 });
  const e = dummy(p.x, p.y - 180, 'scrapper');
  CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, 'winch', 'common'), -Math.PI / 2);
  step(0.7);
  assert.ok(Math.hypot(e.x - p.x, e.y - p.y) < 80);
  for (const k of Object.keys(ENEMIES) as (keyof typeof ENEMIES)[]) {
    state.enemies = [];
    state.projectiles = [];
    Object.assign(p, { hp: 1e6, invuln: 0 });
    dummy(p.x, p.y - 150, k);
    step(6);
    assert.ok(p.hp < 1e6, k);
  }
});

test('ドラム缶を壊しても小さな回復オーブが落ちる', () => {
  enterFloor(1);
  state.pet = null;
  state.drops = [];
  state.props = [{ x: state.player.x + 24, y: state.player.y, hp: 1, type: 'barrel' }];
  CombatSystem.damageProp(state.props[0], 4);
  assert.ok(state.drops.some(d => d.kind === 'orb'));
});

test('通常階の廃ロッカーは開けると中身が落ち、ボス階とテストルームには出ない', () => {
  let locker = null as (typeof state.chests)[number] | null;
  for (let i = 0; i < 24 && !locker; i++) {
    enterFloor(2);
    locker = state.chests.find(c => c.scrap) ?? null;
  }
  assert.ok(locker);
  state.drops = [];
  openChestGacha(locker);
  assert.equal(locker.opened, true);
  assert.equal(state.modalOpen, null);
  assert.ok(state.drops.some(d => d.kind === 'coin' || d.kind === 'orb' || d.kind === 'item'));

  enterFloor(5);
  assert.equal(state.chests.some(c => c.scrap), false);
  enterFloor(FLOOR_TEST);
  assert.equal(state.chests.some(c => c.scrap), false);
});

test('序盤の階は部屋が少なく、深い階ほど部屋と規模が増える', () => {
  const sample = (floor: number) => {
    let rooms = 0;
    let area = 0;
    for (let i = 0; i < 12; i++) {
      DungeonGen.generate(floor);
      rooms += state.rooms.length;
      area += state.rooms.reduce((sum, r) => sum + r.w * r.h, 0);
      const start = state.rooms.find(r => r.arch === 'standard' && r.w >= 8);
      assert.ok(state.rooms.every(r => r.isMega || (r.w >= 7 && r.h >= 7)), `${floor}F: 部屋が狭すぎる`);
      assert.ok(start || state.rooms[0].w >= 7);
    }
    return { rooms: rooms / 12, area: area / 12 };
  };
  const early = sample(1);
  const mid = sample(8);
  const deep = sample(21);
  assert.ok(early.rooms < mid.rooms, '序盤より中盤の部屋が多い');
  assert.ok(mid.rooms < deep.rooms + 0.4, '深い階の部屋数が落ちすぎない');
  assert.ok(early.area < deep.area, '深い階のほうが見下ろし面積が広い');
});

test('階層帯ごとに床の色が変わる', () => {
  assert.notEqual(floorBand(1).floorA, floorBand(11).floorA);
  assert.notEqual(floorBand(11).floorA, floorBand(21).floorA);
  assert.notEqual(floorBand(21).massA, floorBand(31).massA);
});

test('地雷は出ず、敵撃破と木箱破壊で小さな回復オーブが落ちる', () => {
  for (let floor = 2; floor <= 8; floor++) {
    DungeonGen.generate(floor);
    assert.equal(state.traps.some(tr => (tr.type as string) === 'mine'), false);
  }

  const real = Math.random;
  const kill = (roll: number) => {
    state.drops = [];
    state.enemies = [];
    EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1, 'scrapper');
    Math.random = () => roll;
    CombatSystem.damageEnemy(state.enemies[0], 1e6);
    Math.random = real;
    return state.drops.find(d => d.kind === 'orb');
  };
  const smash = (roll: number) => {
    state.drops = [];
    state.enemies = [];
    state.props = [{ x: state.player.x + 24, y: state.player.y, hp: 1, type: 'crate' }];
    Math.random = () => roll;
    CombatSystem.damageProp(state.props[0], 4);
    Math.random = real;
    return state.drops.find(d => d.kind === 'orb');
  };

  try {
    enterFloor(1);
    state.pet = null;
    const enemyOrb = kill(0.49);
    assert.ok(enemyOrb && enemyOrb.kind === 'orb');
    assert.ok(enemyOrb.item.heal <= 8);
    assert.equal(kill(0.5), undefined, '敵の回復オーブは半分の確率');
    assert.ok(smash(0.49));
    assert.equal(smash(0.5), undefined, '木箱の回復オーブは半分の確率');

    enterFloor(FLOOR_TEST);
    assert.equal(kill(0), undefined);
    assert.equal(smash(0), undefined);
  } finally {
    Math.random = real;
  }
});

test('回復オーブを拾うとHPが少し戻る', () => {
  enterFloor(1);
  state.pet = null;
  state.enemies = [];
  state.drops = [];
  const p = state.player;
  p.hp = 40;
  EntitySystem.spawnDrop(p.x, p.y, 'orb', { heal: 5 });
  for (let f = 0; f < 20; f++) {
    state.stairsCd = 1;
    update(1 / 60);
  }
  assert.equal(p.hp, 45);
  assert.equal(state.drops.some(d => d.kind === 'orb'), false);
});

test('罠は踏むと発動し、ミミックは廃ロッカーを開けると現れる', () => {
  enterFloor(3);
  state.enemies = [];
  state.traps = [{ x: state.player.x, y: state.player.y, type: 'spike', armed: true, cd: 0 }];
  const hp = state.player.hp;
  state.player.invuln = 0;
  update(1 / 30);
  assert.ok(state.player.hp < hp);


  // ミミックは開けるまで廃ロッカーのふりをしている
  assert.ok(!enemyPool(999).includes('lockerMimic'));
  state.traps = [];
  state.pet = null;
  state.enemies = [];
  state.drops = [];
  const p = state.player;
  const locker = { x: p.x + 40, y: p.y, floor: 8, isMajor: false, opened: false, scrap: true, mimic: true };
  state.chests = [locker];
  step(0.3);
  assert.equal(state.enemies.length, 0);
  getInteraction()!.run();
  assert.equal(state.chests.length, 0);
  assert.equal(state.drops.length, 0);
  assert.equal(state.enemies[0].kind, 'lockerMimic');
  CombatSystem.damageEnemy(state.enemies[0], 1e6);
  assert.ok(state.drops.some(d => d.kind === 'item' && d.item.category === 'weapon' && d.item.rarity !== 'common'));

  let lockers = 0;
  let mimics = 0;
  for (let i = 0; i < 300; i++) {
    DungeonGen.generate(8);
    assert.ok(!state.enemies.some(e => e.kind === 'lockerMimic'));
    lockers += state.chests.length;
    mimics += state.chests.filter(c => c.mimic).length;
  }
  assert.ok(mimics > 0 && mimics / lockers < 0.3, `${mimics}/${lockers}`);
});

test('Q相当の操作で選択中の缶詰を食べられる', () => {
  const p = state.player;
  p.hp = 40;
  state.hotbar[2] = ItemFactory.createFood(1, 'canned');
  state.activeSlot = 2;
  InventoryDnD.eatSelectedCan();
  assert.equal(state.hotbar[2], null);
  assert.ok(p.hp > 40);
});

test('自販機で持ち物を売るとSCが増える', () => {
  enterFloor(0);
  UISystem.openModal('shop');
  const item = ItemFactory.createWeapon(1, 'wrench', 'rare');
  state.bag[3] = item;
  const gold = state.player.gold;
  const price = ItemFactory.sellPrice(item);
  sellItem('bag', 3);
  assert.equal(state.bag[3], null);
  assert.equal(state.player.gold, gold + price);
});

test('固定枠は等倍を上限に縮小し、縮小してもマウス位置が合う', () => {
  assert.equal(frameScale(1920, 1080), 1);
  const s = frameScale(1280, 648);
  assert.ok(Math.abs(s - 600 / 720) < 1e-9);

  const framed = { clientWidth: 960, clientHeight: 720, getContext: () => null, closest: () => ({}), getBoundingClientRect: () => ({ left: 100, top: 50, width: 480, height: 360 }) };
  try {
    setCanvas(framed as unknown as HTMLCanvasElement);
    updateMouse(100 + 240, 50 + 180);
    assert.equal(mouse.x, 480);
    assert.equal(mouse.y, 360);
    assert.ok(Math.abs(mouse.worldX - state.player.x) < 1e-6);
    assert.ok(Math.abs(mouse.worldY - state.player.y) < 1e-6);
  } finally {
    setCanvas(fakeCanvas as unknown as HTMLCanvasElement);
  }
});

test('初期装備は鉄パイプ1本で、衝撃波は1体にだけ当たり短い距離で消える', () => {
  const held = state.hotbar.filter(w => w !== null);
  assert.equal(held.length, 1);
  assert.equal(held[0].type, 'pipe');
  state.enemies = [];
  state.props = [];
  state.pet = null;
  const p = state.player;
  const run = () => {
    for (let f = 0; f < 40; f++) {
      for (const e of state.enemies) e.stunTimer = 1;
      p.autoAtkCd = 99;
      update(1 / 60);
    }
  };
  const pipe = ItemFactory.createWeapon(1, 'pipe', 'common');
  EntitySystem.spawnEnemy(p.x + 70, p.y, 5, 'heavy');
  EntitySystem.spawnEnemy(p.x + 110, p.y, 5, 'heavy');
  const [near, far] = state.enemies;
  CombatSystem.fireWeaponVolley(pipe, 0);
  run();
  assert.ok(near.hp < near.maxHp);
  assert.equal(far.hp, far.maxHp);

  state.enemies = [];
  EntitySystem.spawnEnemy(p.x + 210, p.y, 5, 'heavy');
  CombatSystem.fireWeaponVolley(pipe, 0);
  run();
  assert.equal(state.enemies[0].hp, state.enemies[0].maxHp);
  assert.equal(state.projectiles.length, 0);
});

function bossFight(floor: number) {
  enterFloor(floor);
  state.pet = null;
  state.props = [];
  for (const dr of state.doors) CombatSystem.smashDoor(dr);
  const boss = state.enemies.find(e => e.isBoss)!;
  Object.assign(state.player, { x: boss.x + 40, y: boss.y + 110, maxHp: 1e6, hp: 1e6 });
  return boss;
}
const step = (sec: number) => {
  for (let f = 0; f < Math.round(sec * 60); f++) {
    state.stairsCd = 1;
    update(1 / 60);
  }
};

test('40Fまでのボスは8体とも別で、小・中・大の順に威力と予兆が増える', () => {
  const kinds = new Set<string>();
  for (let floor = 5; floor <= 40; floor += 5) {
    const kind = bossForFloor(floor);
    kinds.add(kind);
    const def = BOSSES[kind];
    assert.equal(def.major, floor % 10 === 0);
    assert.ok(def.moves.light.windup <= 0.25 && def.moves.mid.windup >= 0.55 && def.moves.heavy.windup >= 1.5, kind);
    assert.ok(bossDamage(100, 'light') < bossDamage(100, 'mid') && bossDamage(100, 'mid') < bossDamage(100, 'heavy'));
  }
  assert.equal(kinds.size, 8);
});

test('ボスのHPは以前の2倍以上ある', () => {
  for (let floor = 5; floor <= 80; floor += 5) {
    const def = BOSSES[bossForFloor(floor)];
    const before = Math.round((26 * (1 + (floor - 1) * 0.22) + 16) * (def.major ? 48 : 28) * def.hp);
    enterFloor(floor);
    const boss = state.enemies.find(e => e.isBoss)!;
    assert.ok(boss.maxHp >= before * 2, `${floor}F`);
    assert.equal(boss.hp, boss.maxHp);
  }
  Object.assign(state, { bestFloor: 0 });
  writeSave();
});

test('STは1秒に18回復し、速度アップ中は速くなる', () => {
  const p = state.player;
  p.mp = 0;
  step(1);
  assert.ok(Math.abs(p.mp - 18) < 0.01);
  p.mp = 0;
  p.speedBuff = 5;
  step(1);
  assert.ok(Math.abs(p.mp - 33) < 0.01);
});

test('どのボスのどの技も、立ち止まっていれば当たる', () => {
  for (let floor = 5; floor <= 40; floor += 5) {
    for (const tier of ['light', 'mid', 'heavy'] as const) {
      const boss = bossFight(floor);
      startBossMove(boss, tier);
      const move = BOSSES[boss.boss!.kind].moves[tier];
      step(move.windup + move.active + 0.05);
      boss.boss!.dur = 99; // 次の技を出させない
      step(1.5);
      assert.ok(state.player.hp < state.player.maxHp, `${floor}F ${move.name} が当たらない`);
    }
  }
});

test('大技には走って届く逃げ場がある', () => {
  for (let floor = 5; floor <= 40; floor += 5) {
    for (const [ox, oy] of [[0.5, 0.75], [0.2, 0.5], [0.8, 0.3]]) {
      const boss = bossFight(floor);
      const a = state.bossArena!;
      const p = state.player;
      Object.assign(p, { x: a.x + a.w * ox, y: a.y + a.h * oy });
      if (Pathfinding.isSolid(p.x, p.y)) continue;
      startBossMove(boss, 'heavy');
      const first = Math.min(...state.bossZones.map(z => z.warn));
      const zones = state.bossZones.filter(z => z.warn === first);
      const reach = p.speed * (first - 0.4);
      let safe = false;
      for (let x = a.x + 12; x < a.x + a.w - 12 && !safe; x += 12) {
        for (let y = a.y + 12; y < a.y + a.h - 12 && !safe; y += 12) {
          if (Math.hypot(x - p.x, y - p.y) > reach || Pathfinding.isSolid(x, y)) continue;
          safe = !zones.some(z => inBossZone(z, x, y, p.r));
        }
      }
      assert.ok(safe, `${floor}F の大技に逃げ場がない`);
    }
  }
});

test('廃駅は1〜10Fで、幽霊列車は番線を1本おきに通過する', () => {
  assert.deepEqual([-1, 0, 1, 5, 10, 11].map(isStation), [false, false, true, true, true, false]);
  assert.equal(BOSSES[bossForFloor(5)].name, '暴走改札機');
  assert.equal(BOSSES[bossForFloor(10)].name, '幽霊列車');
  const boss = bossFight(10);
  startBossMove(boss, 'heavy');
  const first = state.bossZones.filter(z => z.train);
  assert.ok(first.length >= 2);
  assert.ok(first.some(z => inBossZone(z, state.player.x, state.player.y)));
  step(BOSSES.majorBoss.moves.heavy.windup + 0.1);
  const second = state.bossZones.filter(z => z.train && !z.fired);
  assert.equal(first.length + second.length, 5);
  assert.ok(second.every(z => first.every(f => f.y !== z.y)));
});

test('廃ゲームセンターは11〜20Fで、専用の間取りと敵とボスになる', () => {
  assert.deepEqual([-1, 0, 10, 11, 15, 20, 21, 51].map(isArcade), [false, false, false, true, true, true, false, true]);
  assert.equal(BOSSES[bossForFloor(15)].name, '暴走クレーン機');
  assert.equal(BOSSES[bossForFloor(20)].name, 'キング筐体');
  DungeonGen.generate(12);
  assert.ok(state.rooms.every(r => r.w >= 10 && r.h >= 9));
  assert.equal(new Set(state.rooms.map(r => r.floorStyle)).size, 3);
  let own = 0;
  for (let i = 0; i < 500; i++) if (ARCADE_ENEMIES.includes(pickEnemy(11))) own++;
  assert.ok(own > 300, `11Fの敵が廃ゲームセンターらしくない: ${own}`);

  // ピクセルボムは足元から順に炸裂し、2波で全マスを覆う
  const boss = bossFight(20);
  startBossMove(boss, 'heavy');
  const first = [...state.bossZones];
  const earliest = Math.min(...first.map(z => z.warn));
  assert.ok(first.some(z => z.warn > earliest));
  assert.ok(first.some(z => z.warn === earliest && inBossZone(z, state.player.x, state.player.y)));
  step(BOSSES.pump.moves.heavy.windup + 0.6);
  assert.equal(first.length + state.bossZones.filter(z => !z.fired).length, 80);
});

test('廃水族館は21〜30Fで、展示室を順路でつなぐ', () => {
  assert.deepEqual([-1, 0, 20, 21, 25, 30, 31, 61].map(isAquarium), [false, false, false, true, true, true, false, true]);
  assert.equal(floorTitle(21), '21F: 廃水族館');
  assert.equal(BOSSES[bossForFloor(25)].name, '巨大清掃ロボ');
  assert.equal(BOSSES[bossForFloor(30)].name, '機械仕掛けの大ダコ');
  for (let i = 0; i < 10; i++) {
    DungeonGen.generate(22);
    assert.ok(state.rooms.every(r => Math.min(r.w, r.h) <= 8 && Math.max(r.w, r.h) <= (r.isMega ? 24 : 8)));
    assert.ok(state.rooms.every(r => !r.isMega || r.floorStyle === 1));
    assert.equal(new Set(state.rooms.map(r => r.floorStyle)).size, 3);
  }
  let own = 0;
  for (let i = 0; i < 500; i++) if (AQUARIUM_ENEMIES.includes(pickEnemy(21))) own++;
  assert.ok(own > 300, `21Fの敵が廃水族館らしくない: ${own}`);

  // 一斉洗浄は近い端から順に進み、床全体を通る
  const boss = bossFight(25);
  const a = state.bossArena!;
  Object.assign(state.player, { x: a.x + a.w / 2, y: a.y + 40 });
  startBossMove(boss, 'heavy');
  const move = BOSSES.stoker.moves.heavy;
  const washed = new Set<number>();
  for (let t = 0; t < move.windup + move.active; t += 0.1) {
    for (const z of state.bossZones) washed.add(z.y);
    step(0.1);
  }
  const ys = [...washed];
  assert.equal(ys.length, 4);
  assert.deepEqual(ys, [...ys].sort((p, q) => p - q));
});

test('廃遊園地は31〜40Fで、中央広場から始まる', () => {
  assert.deepEqual([-1, 0, 30, 31, 35, 40, 41, 71].map(isPark), [false, false, false, true, true, true, false, true]);
  assert.equal(floorTitle(31), '31F: 廃遊園地');
  assert.equal(BOSSES[bossForFloor(35)].name, 'からくりピエロ');
  assert.equal(BOSSES[bossForFloor(40)].name, '暴走メリーゴーランド');
  for (let i = 0; i < 10; i++) {
    const pos = DungeonGen.generate(32);
    const plaza = state.rooms[0];
    assert.ok(plaza.isMega && plaza.w > plaza.h);
    assert.equal(state.zoneMap[Math.floor(pos.y / TILE)][Math.floor(pos.x / TILE)], plaza.id);
    assert.ok(state.doors.filter(d => d.zoneA === plaza.id || d.zoneB === plaza.id).length >= 2);
  }
  let own = 0;
  for (let i = 0; i < 500; i++) if (PARK_ENEMIES.includes(pickEnemy(31))) own++;
  assert.ok(own > 300, `31Fの敵が廃遊園地らしくない: ${own}`);

  // 分身アタックは十字のあとに斜めの通り道が続く
  const boss = bossFight(35);
  startBossMove(boss, 'heavy');
  assert.equal(state.bossZones.length, 4);
  step(BOSSES.arm.moves.heavy.windup + 0.1);
  const second = state.bossZones.filter(z => !z.fired);
  assert.equal(second.length, 4);
  assert.ok(second.some(z => inBossZone(z, state.player.x, state.player.y)));
});

test('ボスはスタンで止め続けられず、倒すと攻撃が消える', () => {
  const boss = bossFight(10);
  boss.stunTimer = 1.8;
  step(0.1);
  assert.ok(boss.stunTimer <= 0.6);
  step(0.7);
  boss.stunTimer = 1.8;
  step(0.05);
  assert.equal(boss.stunTimer, 0);

  startBossMove(boss, 'heavy');
  assert.ok(state.bossZones.length > 0);
  CombatSystem.damageEnemy(boss, 1e6);
  step(0.05);
  assert.equal(state.bossZones.length, 0);
});

test('工具箱を開いている間は時間が止まる', () => {
  enterFloor(1);
  const t = state.time;
  useGameStore.setState({ bagOpen: true });
  update(1 / 30);
  assert.equal(state.time, t);
  useGameStore.setState({ bagOpen: false });
  update(1 / 30);
  assert.ok(state.time > t);
});

test('回復缶は最大HPの25%・50%・75%を回復し、古いセーブの缶も使える', () => {
  const p = state.player;
  const heals = (Object.keys(CANS) as (keyof typeof CANS)[]).filter(k => CANS[k].healOnly);
  assert.deepEqual(heals.map(k => CANS[k].heal), [0.25, 0.5, 0.75]);
  for (const k of heals) {
    Object.assign(p, { maxHp: 400, hp: 20 });
    state.bag[0] = ItemFactory.createFood(30, k);
    InventoryDnD.tryUseItem('bag', 0);
    assert.equal(p.hp, 20 + 400 * CANS[k].heal);
  }
  for (const k of Object.keys(CANS) as (keyof typeof CANS)[]) {
    assert.ok(itemArt(ItemFactory.createFood(1, k).icon)?.parts.length, k);
    assert.ok(canDrops(1).some(([c, w]) => c === k && w > 0), k);
  }
  for (const s of state.shopItems) assert.ok(ItemFactory.sellPrice(s.item) < s.price);

  const old = { id: 5, category: 'consumable', type: 'canned', icon: '🥫', name: 'シチュー缶', rarity: 'common', shortTag: '回復', affixes: ['食:HP大幅回復'], desc: '', heal: 54 };
  saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [old, { ...old, type: 'nope' }] }));
  loadSave();
  const c = state.storage[0]!;
  assert.ok(c.category === 'consumable');
  assert.equal(c.heal, 0.5);
  assert.equal(c.icon, 'can:canned');
  assert.equal(state.storage[1], null);
  state.storage[0] = null;
  writeSave();
});

test('盾は正面の攻撃を防ぎ、敵の予兆は怯ませると消える', () => {
  const p = arena();
  const guard = dummy(p.x + 150, p.y, 'shield');
  step(0.05);
  CombatSystem.damageEnemy(guard, 100);
  assert.equal(guard.maxHp - guard.hp, 40);
  guard.act!.ang = 0;
  CombatSystem.damageEnemy(guard, 100);
  assert.equal(guard.maxHp - guard.hp, 140);

  state.enemies = [];
  const smith = dummy(p.x + 50, p.y, 'smith');
  smith.shootCd = 0;
  step(0.1);
  assert.equal(state.bossZones.length, 1);
  smith.stunTimer = 1;
  step(0.05);
  assert.equal(state.bossZones.length, 0);
});

test('テストルームではどの敵もその場に留まる', () => {
  const p = arena();
  Object.assign(p, { hp: 1e6, maxHp: 1e6 });
  const spots = (Object.keys(ENEMIES) as (keyof typeof ENEMIES)[]).map((k, i) => {
    const e = dummy(p.x + 50 + (i % 6) * 30, p.y - 120 + Math.floor(i / 6) * 40, k);
    return { e, x: e.x, y: e.y };
  });
  step(4);
  for (const s of spots) assert.ok(s.e.x === s.x && s.e.y === s.y, s.e.kind);
});

test('ペットは持たせた工具で自動攻撃し、最終ダメージは半分になる', () => {
  const arm = (type: WeaponType) => {
    const p = arena();
    state.equippedPetId = 'hound';
    EntitySystem.spawnEquippedPet();
    const pet = state.pet!;
    Object.assign(pet, { x: p.x, y: p.y - 60 });
    const w = ItemFactory.createWeapon(1, type, 'common');
    state.petSlot[0] = w;
    return { p, pet, w };
  };
  for (const t of ['wrench', 'chainsaw'] as const) {
    const { p, pet, w } = arm(t);
    const e = dummy(pet.x + 50, pet.y);
    const full = Math.round(w.atk + p.level * 2);
    const [px, py] = [p.x, p.y];
    fireSkill(w, 0, 50, true);
    pet.atkCd = 99;
    step(0.6);
    assert.equal(e.maxHp - e.hp, Math.floor(full / 2), t);
    assert.ok(p.x === px && p.y === py, 'プレイヤーが動いた');
    assert.equal(state.skillMotion, null);
  }

  const cds = Object.values(WEAPON_TEMPLATES).map(w => w.cd);
  const avg = cds.reduce((a, b) => a + b, 0) / cds.length;
  assert.ok(PET_COOLDOWN > avg && PET_COOLDOWN < avg * 1.5);

  for (const t of Object.keys(WEAPON_TEMPLATES) as WeaponType[]) {
    const { p, pet } = arm(t);
    const e = dummy(pet.x + 120, pet.y);
    const crate = { x: pet.x + 60, y: pet.y, hp: 100, type: 'crate' as const };
    state.props = [crate];
    p.mp = 10;
    let fired = false;
    for (let i = 0; i < 90 && !fired; i++) {
      step(1 / 60);
      if (pet.atkCd > 0) { fired = true; assert.ok(Math.abs(pet.atkCd - PET_COOLDOWN) < 0.05, t); }
    }
    assert.ok(fired, `${t} で攻撃しない`);
    step(1.2);
    assert.ok(e.hp < e.maxHp, `${t} が当たらない`);
    assert.equal(crate.hp, 100, `${t} が木箱に当たった`);
  }

  // 工具がなければ戦わない
  const { pet } = arm('wrench');
  state.petSlot[0] = null;
  const e = dummy(pet.x + 40, pet.y);
  step(1);
  assert.equal(e.hp, e.maxHp);
});

test('ペットには工具だけ渡せて、死ぬと失う。カプセルからは未所持のペットだけ出る', () => {
  state.ownedPets = ['hound'];
  state.equippedPetId = 'hound';
  EntitySystem.spawnEquippedPet();
  givePetWeapon('bag', 0);
  assert.equal(state.petSlot[0], null);
  const a = ItemFactory.createWeapon(1, 'wrench', 'common');
  const b = ItemFactory.createWeapon(1, 'hammer', 'common');
  state.bag[5] = a;
  state.bag[6] = b;
  givePetWeapon('bag', 5);
  givePetWeapon('bag', 6);
  assert.equal(state.petSlot[0], b);
  assert.equal(state.bag[6], a);
  takePetWeapon();
  assert.equal(state.petSlot[0], null);
  assert.ok(state.bag.includes(b));

  givePetWeapon('bag', 6);
  state.player.gold = PET_GACHA_COST * 20;
  for (let i = 0; i < 20; i++) rollPetGacha();
  assert.equal(new Set(state.ownedPets).size, PET_CATALOG.length);
  assert.equal(state.ownedPets.length, PET_CATALOG.length);
  assert.equal(state.player.gold, PET_GACHA_COST * 11);
  assert.equal(state.petSlot[0], a);
  for (const d of PET_CATALOG) assert.ok(itemArt(d.icon)?.parts.length, d.id);

  equipPet('');
  assert.equal(state.petSlot[0], null);
  assert.ok(state.bag.includes(a));
  equipPet('hound');
  givePetWeapon('bag', state.bag.indexOf(a));
  CombatSystem.damagePlayer(9999);
  startGame();
  assert.equal(state.petSlot[0], null);
  state.ownedPets = ['hound'];
  writeSave();
});

test('地下街のどの店にも歩いて行けて、使える', () => {
  state.testRoomOpen = true;
  enterFloor(0);
  const seen = reachable(state.player.x, state.player.y);
  assert.ok(seen.size > 16 * 12 * 2);
  const open = state.map.flat().filter(t => t !== TILE_VOID && t !== TILE_WALL).length;
  assert.equal(seen.size, open);
  const p = state.player;
  for (const f of state.hubFacilities) {
    assert.ok(seen.has(`${Math.floor(f.x / TILE)},${Math.floor(f.y / TILE)}`), f.label);
    Object.assign(p, { x: f.x, y: f.y + 20 });
    if (f.type === 'campfire') {
      p.hp = 10;
      step(0.05);
      assert.equal(p.hp, p.maxHp);
    } else assert.ok(getInteraction(), f.label);
  }
  assert.ok(state.hubFacilities.some(f => f.type === 'testGate'));
  state.testRoomOpen = false;
});

test('保管ロッカーはロッカーの前でだけ使え、30枠まで預けられる', () => {
  state.storage = Array(STORAGE_SIZE).fill(null);
  assert.equal(STORAGE_SIZE, 30);
  transferStorage('bag', 0);
  assert.ok(state.bag[0], '画面を開かずに預けられた');

  const f = state.hubFacilities.find(o => o.type === 'locker')!;
  Object.assign(state.player, { x: f.x, y: f.y + 20 });
  getInteraction()!.run();
  assert.equal(state.modalOpen, 'storage');

  const can = state.bag[0];
  state.player.hp = 50;
  InventoryDnD.quickUse('bag', 0);
  assert.equal(state.storage[0], can);
  assert.equal(state.player.hp, 50, 'ロッカーの中で缶を食べた');
  transferStorage('storage', 0);
  assert.equal(state.bag[0], can);

  const legend = ItemFactory.createLegendary(5);
  state.bag[8] = legend;
  storeAllFromBag();
  assert.ok(state.bag.every(s => !s));
  sortStorage();
  assert.equal(state.storage[0], legend);

  state.storage[29] = ItemFactory.createWeapon(1, 'wrench', 'common');
  writeSave();
  state.storage = [];
  loadSave();
  assert.equal(state.storage.length, 30);
  assert.equal(state.storage[29]?.type, 'wrench');

  // 9枠だったころのセーブも読める
  saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [...Array(8).fill(null), legend] }));
  loadSave();
  assert.equal(state.storage.length, 30);
  assert.equal(state.storage[8]?.name, legend.name);
  state.storage.fill(null);
  writeSave();
});

test('大ボスを初めて倒すと、拠点のリフトから次の階へ行ける', () => {
  state.clearedBoss = 0;
  enterFloor(5);
  CombatSystem.damageEnemy(state.enemies.find(e => e.isBoss)!, 1e6);
  assert.deepEqual(startFloors(state.clearedBoss), [1]);
  for (const floor of [10, 20, 10]) {
    enterFloor(floor);
    CombatSystem.damageEnemy(state.enemies.find(e => e.isBoss)!, 1e6);
  }
  assert.equal(state.clearedBoss, 20);
  state.clearedBoss = 0;
  loadSave();
  assert.deepEqual(startFloors(state.clearedBoss), [1, 11, 21]);

  startGame();
  UISystem.openFloorModal(1);
  selectStartFloor(31);
  assert.equal(state.floorTarget, 1);
  selectStartFloor(11);
  confirmFloorMove();
  assert.equal(state.floor, 11);
  UISystem.openFloorModal(12);
  selectStartFloor(21);
  assert.equal(state.floorTarget, 12, '拠点の外で行き先を選べた');
  UISystem.closeAllModals();

  const old = (bestFloor: number, seenEnemies: string[] = []) => {
    saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [], bestFloor, seenEnemies }));
    loadSave();
    return state.clearedBoss;
  };
  assert.equal(old(23), 20);
  assert.equal(old(10), 0);
  assert.equal(old(10, [bossForFloor(10)]), 10);
  Object.assign(state, { clearedBoss: 0, bestFloor: 0 });
  writeSave();
});

test('BGMは場所に合わせて切り替わり、音量は別々に保存される', () => {
  assert.equal(AudioSystem.bgm, 'town');
  enterFloor(1);
  assert.equal(AudioSystem.bgm, 'station');
  for (const floor of [11, 19, 51]) {
    enterFloor(floor);
    assert.equal(AudioSystem.bgm, 'arcade');
  }
  for (const floor of [21, 29, 61]) {
    enterFloor(floor);
    assert.equal(AudioSystem.bgm, 'aquarium');
  }
  for (const floor of [31, 39, 71]) {
    enterFloor(floor);
    assert.equal(AudioSystem.bgm, 'park');
  }
  enterFloor(FLOOR_TEST);
  assert.equal(AudioSystem.bgm, null);
  enterFloor(0);
  assert.equal(AudioSystem.bgm, 'town');
  quitToTitle();
  assert.equal(AudioSystem.bgm, null);

  const before = loadVolume();
  setVolume('se', 25);
  assert.deepEqual(loadVolume(), { bgm: before.bgm, se: 25 });
  setVolume('bgm', 0);
  setVolume('se', 140);
  assert.deepEqual(useGameStore.getState().volume, { bgm: 0, se: 100 });
  assert.deepEqual(loadVolume(), { bgm: 0, se: 100 });
  saved.set('scrap-and-die:settings:v1', '{broken');
  assert.deepEqual(loadVolume(), before);
  AudioSystem.setVolume(before);
});

test('ボス戦の曲は、出会ってから倒すまで流れる', () => {
  for (const [floor, before, fight] of [[5, 'station', 'ticketGate'], [10, 'station', 'ghostTrain'], [15, 'arcade', 'crane'], [25, 'aquarium', 'cleaner'], [35, 'park', 'clown'], [20, 'arcade', 'cabinet'], [30, 'aquarium', 'octopus'], [40, 'park', 'carousel']] as const) {
    enterFloor(floor);
    update(0.016);
    assert.equal(AudioSystem.bgm, before);
    state.doors.forEach(d => CombatSystem.smashDoor(d));
    update(0.016);
    assert.equal(AudioSystem.bgm, fight);
    CombatSystem.damageEnemy(state.enemies.find(e => e.isBoss)!, 1e6);
    update(0.016);
    assert.equal(AudioSystem.bgm, before);
  }
  enterFloor(10);
  state.doors.forEach(d => CombatSystem.smashDoor(d));
  update(0.016);
  assert.equal(AudioSystem.bgm, 'ghostTrain');
  state.player.invuln = 0;
  CombatSystem.damagePlayer(1e6);
  update(0.016);
  assert.equal(state.mode, 'gameover');
  assert.equal(AudioSystem.bgm, null);
  Object.assign(state, { clearedBoss: 0, bestFloor: 0 });
  writeSave();
});

test('効果音はすべて音声ファイルがあり、場面に合った音が鳴る', async () => {
  const { SE_IDS, SKILL_SE, seSrc } = await import('../src/data/se.ts');
  for (const id of SE_IDS) assert.ok(statSync(new URL(`../public/${seSrc(id).split('?')[0]}`, import.meta.url)).size > 1000, id);
  for (const t of Object.keys(WEAPON_TEMPLATES) as WeaponType[]) assert.ok(SKILL_SE[t], t);

  const heard: string[] = [];
  const orig = AudioSystem.play;
  AudioSystem.play = id => { heard.push(id); };
  const take = (run: () => void) => { heard.length = 0; run(); return [...heard]; };
  try {
    UISystem.openFloorModal(1);
    assert.deepEqual(take(confirmFloorMove), ['lift']);
    const p = state.player;
    state.enemies = [];
    state.props = [];

    for (const t of Object.keys(WEAPON_TEMPLATES) as WeaponType[]) {
      const sounds = take(() => {
        fireSkill(ItemFactory.createWeapon(1, t, 'common'), 0, 100);
        for (let i = 0; i < 40; i++) update(0.02);
      });
      assert.ok(sounds.length > 0, t);
      state.fields = [];
      state.projectiles = [];
    }

    const crate = { x: p.x + 200, y: p.y, hp: 10, type: 'crate' as const };
    state.props = [crate];
    assert.deepEqual(take(() => CombatSystem.damageProp(crate, 4)), ['crateHit']);
    assert.deepEqual(take(() => CombatSystem.damageProp(crate, 10)), ['crateBreak']);
    assert.deepEqual(take(() => CombatSystem.frostBurst(p.x, p.y, 50, 5)), ['freeze']);
    assert.deepEqual(take(() => CombatSystem.poisonBurst(p.x, p.y, 50, 5)), ['gas']);

    state.bag[0] = ItemFactory.createFood(1, 'canned');
    p.hp = p.maxHp;
    assert.deepEqual(take(() => InventoryDnD.tryUseItem('bag', 0)), ['uiError']);
    p.hp = 10;
    assert.deepEqual(take(() => InventoryDnD.tryUseItem('bag', 0)), ['eat', 'heal']);

    assert.deepEqual(take(() => UISystem.openModal('menu')), ['uiClick']);
    assert.deepEqual(take(() => UISystem.closeAllModals()), ['uiBack']);
    assert.deepEqual(take(() => UISystem.closeAllModals()), []);

    enterFloor(5);
    const boss = state.enemies.find(e => e.isBoss)!;
    assert.ok(take(() => CombatSystem.damageEnemy(boss, 1e6)).includes('bossDown'));
    p.invuln = 0;
    assert.deepEqual(take(() => CombatSystem.damagePlayer(1e6)), ['hurt', 'gameOver']);
  } finally {
    AudioSystem.play = orig;
    Object.assign(state, { clearedBoss: 0, bestFloor: 0 });
    writeSave();
  }
});

test('序盤は近接の敵が中心で、遠距離の敵は少ない', () => {
  const ranged = ['welder', 'conductor', 'spitter'];
  for (const floor of [1, 2, 3, 4, 6, 7, 8, 9]) {
    const pool = enemyPool(floor);
    const w = enemyWeights(floor);
    const total = w.reduce((s, v) => s + v, 0);
    assert.equal(pool[w.indexOf(Math.max(...w))], 'scrapper');
    const share = w.reduce((s, v, i) => s + (ranged.includes(pool[i]) ? v : 0), 0) / total;
    assert.ok(share > 0 && share <= (floor < 5 ? 0.2 : 0.3), `${floor}F: ${share}`);
  }
});

test('やきとりとおでんを食べて植木を5回叩くと、テストルームが開く', async () => {
  const { SECRET_PLANTER: t } = await import('../src/game/HubSecret.ts');
  const p = state.player;
  const gate = () => state.hubFacilities.find(f => f.type === 'testGate');
  const attack = (type: WeaponType = 'pipe', away = false) => {
    state.hotbar[0] = ItemFactory.createWeapon(1, type, 'common');
    p.mp = p.maxMp;
    Object.assign(p, { x: t.x + 4, y: t.y - 56 });
    CombatSystem.castWeaponSkill(false, Math.atan2(t.y - p.y, t.x - p.x) + (away ? Math.PI : 0));
    step(1.6);
    state.fields = [];
  };
  const buy = (type: string) => {
    const f = state.hubFacilities.find(o => o.type === type)!;
    Object.assign(p, { x: f.x, y: f.y + 20 });
    getInteraction()!.run();
  };

  assert.equal(gate(), undefined);
  p.gold = 5;
  buy('yakitori');
  assert.deepEqual(state.hubFoods, []);
  p.gold = 30;
  buy('yakitori');
  assert.equal(p.gold, 20);
  for (let i = 0; i < 5; i++) attack();
  assert.equal(state.hubSecret.hits, 0, '片方だけで植木が反応した');
  buy('oden');
  assert.deepEqual(state.hubFoods, ['yakitori', 'oden']);

  attack('pipe', true);
  assert.equal(state.hubSecret.hits, 0);
  for (const type of Object.keys(WEAPON_TEMPLATES) as WeaponType[]) {
    state.hubSecret.hits = 0;
    attack(type);
    assert.equal(state.hubSecret.hits, 1, type);
  }

  state.hubSecret.hits = 0;
  for (let i = 0; i < 4; i++) attack();
  assert.equal(gate(), undefined);
  attack();
  assert.ok(state.testRoomOpen);
  Object.assign(p, { x: gate()!.x, y: gate()!.y + 20 });
  step(1.5);
  assert.equal(state.hubSecret.shutter, 1);
  getInteraction()!.run();
  assert.equal(state.floorTarget, FLOOR_TEST);
  UISystem.closeAllModals();

  Object.assign(state, { hubFoods: [], testRoomOpen: false });
  loadSave();
  assert.ok(state.testRoomOpen);
  startGame();
  assert.ok(gate());
  assert.equal(state.hubSecret.shutter, 1);

  // 記録のない古いセーブでは閉じている
  saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [], bestFloor: 11 }));
  loadSave();
  assert.equal(state.testRoomOpen, false);
  assert.deepEqual(state.hubFoods, []);
  state.bestFloor = 0;
  writeSave();
});

test('セーブデータはタイトル画面の確認を経たときだけ初期化できる', () => {
  const pet = PET_CATALOG.find(d => d.id !== 'hound')!.id;
  state.storage[0] = ItemFactory.createWeapon(1, 'wrench', 'common');
  Object.assign(state, { bestFloor: 12, clearedBoss: 10, ownedPets: ['hound', pet], equippedPetId: pet, hubFoods: ['oden'], testRoomOpen: true });
  UISystem.renderInventory();
  const before = loadVolume();
  setVolume('bgm', 30);

  UISystem.openModal('reset');
  resetSaveData();
  assert.equal(state.bestFloor, 12, 'プレイ中に初期化できた');
  quitToTitle();
  resetSaveData();
  assert.equal(state.bestFloor, 12, '確認なしで初期化できた');

  UISystem.openModal('reset');
  resetSaveData();
  assert.equal(state.modalOpen, null);
  assert.equal(saved.has('scrap-and-die:save:v1'), false);
  loadSave();
  assert.deepEqual([state.bestFloor, state.clearedBoss, state.testRoomOpen, state.equippedPetId], [0, 0, false, 'hound']);
  assert.deepEqual([state.ownedPets, state.hubFoods, state.seenEnemies, state.seenWeapons, state.seenCans], [['hound'], [], [], [], []]);
  assert.equal(state.storage.length, STORAGE_SIZE);
  assert.ok(state.storage.every(s => !s));
  assert.equal(useGameStore.getState().bestFloor, 0);
  assert.deepEqual(useGameStore.getState().seenWeapons, []);
  assert.equal(loadVolume().bgm, 30);
  setVolume('bgm', before.bgm);
});

test('アップデートはセーブデータを残したまま、新しい版があるときだけ読み込み直す', async () => {
  const page = (id: string) => `<link href="https://fonts.example/css" rel="stylesheet"><script type="module" crossorigin src="./assets/index-${id}.js"></script><link rel="stylesheet" crossorigin href="./assets/index-a.css">`;
  state.storage[0] = ItemFactory.createWeapon(1, 'wrench', 'common');
  state.bestFloor = 12;
  writeSave();

  let served = page('old');
  const went: string[] = [];
  const host = {
    href: 'https://example.com/scrap-and-die/',
    current: buildId(page('old')),
    fetchPage: async () => {
      if (!served) throw new Error('offline');
      return served;
    },
    go: (url: string) => void went.push(url),
    replace: () => {},
  };
  const status = () => useGameStore.getState().update;
  const stop = watchUpdate(host);

  await applyUpdate();
  assert.equal(status(), 'idle', 'プレイ中に確認できた');
  quitToTitle();
  await applyUpdate();
  assert.equal(status(), 'latest');
  served = '';
  await applyUpdate();
  assert.equal(status(), 'failed');
  served = '<p>メンテナンス中</p>';
  await applyUpdate();
  assert.equal(status(), 'failed');

  served = page('new');
  const pending = applyUpdate();
  startGame();
  await pending;
  assert.equal(status(), 'available');
  assert.equal(went.length, 0, 'プレイ中に読み込み直した');

  quitToTitle();
  const kept = saved.get('scrap-and-die:save:v1');
  assert.equal(JSON.parse(kept!).bestFloor, 12);
  await applyUpdate();
  assert.equal(went.length, 1);
  assert.equal(new URL(went[0]).pathname, '/scrap-and-die/');
  assert.equal(saved.get('scrap-and-die:save:v1'), kept);
  stop();

  let cleaned = '';
  const stop2 = watchUpdate({ ...host, href: went[0], current: buildId(served), replace: (url: string) => void (cleaned = url) });
  assert.equal(status(), 'done');
  assert.equal(cleaned, 'https://example.com/scrap-and-die/');
  stop2();
  Object.assign(state, { bestFloor: 0, storage: Array(STORAGE_SIZE).fill(null) });
  writeSave();
});
