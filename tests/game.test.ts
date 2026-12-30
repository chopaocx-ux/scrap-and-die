import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

// ブラウザの代わりになる最小限の部品
const saved = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) },
});
const fakeCanvas = { clientWidth: 1280, clientHeight: 720, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
Object.assign(globalThis, { document: { createElement: () => ({ ...fakeCanvas }) } });

const { floorBand, floorTitle } = await import('../src/data/floors.ts');
const { AudioSystem } = await import('../src/game/AudioSystem.ts');
const { CombatSystem } = await import('../src/game/CombatSystem.ts');
const { InventoryDnD } = await import('../src/game/InventoryDnD.ts');
const { FLOOR_TEST, TILE, TILE_RETURN, TILE_STAIRS, TILE_VOID, TILE_WALL } = await import('../src/game/constants.ts');
const { AFFIX_POOL, WEAPON_TEMPLATES } = await import('../src/data/weapons.ts');
const { DungeonGen } = await import('../src/game/DungeonGen.ts');
const { enterFloor, startGame, update } = await import('../src/game/Engine.ts');
const { EntitySystem } = await import('../src/game/EntitySystem.ts');
const { openChestGacha, claimChestReward, equipPet, sellItem } = await import('../src/game/HubActions.ts');
const { useGameStore } = await import('../src/store/useGameStore.ts');
const { UISystem } = await import('../src/game/UISystem.ts');
const { ItemFactory } = await import('../src/game/ItemFactory.ts');
const { loadSave, writeSave } = await import('../src/game/save.ts');
const { state } = await import('../src/game/state.ts');
const { setCanvas } = await import('../src/game/view.ts');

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
  state.petLevels = { hound: 1, drone: 3 };
  state.equippedPetId = 'drone';
  const { name } = state.storage[4];
  CombatSystem.damagePlayer(9999);
  assert.equal(state.mode, 'gameover');
  startGame();
  assert.equal(state.storage[4]?.name, name);

  writeSave();
  Object.assign(state, { storage: Array(9).fill(null), ownedPets: ['hound'], petLevels: { hound: 1 }, equippedPetId: 'hound' });
  loadSave();
  assert.equal(state.storage[4]?.name, name);
  assert.equal(state.petLevels.drone, 3);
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

test('敵と木箱のドロップ率は以前の三分の一以下', () => {
  enterFloor(1);
  state.pet = null;
  const real = Math.random;
  try {
    Math.random = () => 0.12;
    state.drops = [];
    state.enemies = [];
    EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1);
    CombatSystem.damageEnemy(state.enemies[0], 1e6);
    assert.equal(state.drops.filter(d => d.kind === 'item' && d.item.category === 'weapon').length, 0);

    Math.random = () => 0.19;
    state.drops = [];
    state.enemies = [];
    EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1);
    CombatSystem.damageEnemy(state.enemies[0], 1e6);
    assert.equal(state.drops.filter(d => d.kind === 'item').length, 0);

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
  assert.equal(floorTitle(1), '1F: 廃材ヤード');
  assert.equal(floorTitle(5), '5F: MID-BOSS');
  assert.equal(floorTitle(11), '11F: 配管シャフト');
  assert.equal(floorTitle(10), '10F: BOSS ARENA');
});

test('倒した敵と手にした工具は図鑑に残る', () => {
  assert.ok(state.seenWeapons.includes('wrench'));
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
  assert.ok(state.seenWeapons.includes('wrench'));
});

test('古いセーブに図鑑がなくても読める', () => {
  saved.set('scrap-and-die:save:v1', JSON.stringify({ storage: [], ownedPets: ['hound'], petLevels: { hound: 1 }, equippedPetId: 'hound', bestFloor: 3 }));
  state.seenEnemies = ['scrapper'];
  loadSave();
  assert.equal(state.bestFloor, 3);
  assert.deepEqual(state.seenEnemies, ['scrapper']);
});

test('新しいモディファイアは名前だけで効果を持つ', () => {
  const w = ItemFactory.createWeapon(1, 'wrench', 'common');
  const stun = AFFIX_POOL.find(a => a.name === 'スタン');
  const chill = AFFIX_POOL.find(a => a.name === '冷気');
  assert.ok(stun && chill);
  stun.apply(w);
  chill.apply(w);
  w.affixes.push(stun.name, chill.name);
  assert.ok(w.stun > 0);
  assert.ok(w.chill > 0);
  assert.equal(w.element, 'ice');
  assert.deepEqual(w.affixes, ['スタン', '冷気']);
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

  enterFloor(1);
  state.pet = null;
  state.drops = [];
  state.enemies = [];
  EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1);
  CombatSystem.damageEnemy(state.enemies[0], 1e6);
  const enemyOrb = state.drops.find(d => d.kind === 'orb');
  assert.ok(enemyOrb && enemyOrb.kind === 'orb');
  assert.ok(enemyOrb.item.heal <= 8);

  state.drops = [];
  state.props = [{ x: state.player.x + 24, y: state.player.y, hp: 1, type: 'crate' }];
  CombatSystem.damageProp(state.props[0], 4);
  assert.ok(state.drops.some(d => d.kind === 'orb'));

  enterFloor(FLOOR_TEST);
  state.drops = [];
  state.enemies = [];
  EntitySystem.spawnEnemy(state.player.x + 40, state.player.y, 1);
  CombatSystem.damageEnemy(state.enemies[0], 1e6);
  assert.equal(state.drops.some(d => d.kind === 'orb'), false);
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

test('罠は踏むと発動し、ミミックは近づくまで動かない', () => {
  enterFloor(3);
  state.enemies = [];
  state.traps = [{ x: state.player.x, y: state.player.y, type: 'spike', armed: true, cd: 0 }];
  const hp = state.player.hp;
  state.player.invuln = 0;
  update(1 / 30);
  assert.ok(state.player.hp < hp);

  state.enemies = [];
  EntitySystem.spawnEnemy(state.player.x + 200, state.player.y, 8, 'mimic');
  const mimic = state.enemies[0];
  assert.equal(mimic.hidden, true);
  const x = mimic.x;
  for (let f = 0; f < 20; f++) {
    state.player.autoAtkCd = 99;
    state.stairsCd = 1;
    update(1 / 60);
  }
  assert.equal(mimic.x, x);
  assert.equal(mimic.hidden, true);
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
