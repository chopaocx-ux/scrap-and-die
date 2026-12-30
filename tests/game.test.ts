import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

// ブラウザの代わりになる最小限の部品
const saved = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) },
});
const fakeCanvas = { clientWidth: 1280, clientHeight: 720, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
Object.assign(globalThis, { document: { createElement: () => ({ ...fakeCanvas }) } });

const { AudioSystem } = await import('../src/game/AudioSystem.ts');
const { CombatSystem } = await import('../src/game/CombatSystem.ts');
const { TILE, TILE_STAIRS, TILE_VOID, TILE_WALL } = await import('../src/game/constants.ts');
const { DungeonGen } = await import('../src/game/DungeonGen.ts');
const { enterFloor, startGame, update } = await import('../src/game/Engine.ts');
const { openChestGacha, claimChestReward } = await import('../src/game/HubActions.ts');
const { ItemFactory } = await import('../src/game/ItemFactory.ts');
const { loadSave, writeSave } = await import('../src/game/save.ts');
const { state } = await import('../src/game/state.ts');
const { setCanvas } = await import('../src/game/view.ts');

setCanvas(fakeCanvas as unknown as HTMLCanvasElement);
AudioSystem.init = () => {};
AudioSystem.enabled = false;

beforeEach(() => startGame());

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

test('飛び道具では鉄扉が壊れない', () => {
  enterFloor(5);
  state.enemies = [];
  const door = state.doors[0];
  Object.assign(state.player, { x: door.x, y: door.y + 60 });
  CombatSystem.fireWeaponVolley(ItemFactory.createWeapon(1, 'burner', 'common'), -Math.PI / 2);
  for (let f = 0; f < 60; f++) update(1 / 60);
  assert.equal(state.projectiles.length, 0);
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
