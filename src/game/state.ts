import type {
  BossArena, BossZone, Burst, Chest, Debris, Door, Drop, Enemy, FloatText, GameMode, HubFacility, HubFood, Item, ItemDrop, ModalKind, Pet, Player,
  Point, Projectile, Prop, Room, ShockZone, ShopEntry, SkillField, SkillFx, SkillMotion, Slash, SlotSource, Slots, Trap,
} from '../types/index.ts';
import { STORAGE_SIZE } from './constants.ts';

/** ゲームループが毎フレーム書き換える実体。UIへは UISystem が Zustand に写す */
export const state = {
  mode: 'title' as GameMode,
  paused: false,
  touch: false,
  time: 0,
  floor: 0,
  maxFloor: 0,
  bestFloor: 0,
  /** 倒したことのある大ボスのうち、最も上の階 */
  clearedBoss: 0,
  /** 横丁で食べたことのあるもの */
  hubFoods: [] as HubFood[],
  testRoomOpen: false,
  /** 植木を叩いた回数と揺れ。shutter は 0=閉、1=開 */
  hubSecret: { hits: 0, shake: 0, shutter: 0 },
  kills: 0,
  totalGold: 0,
  shake: 0,
  hurtFlash: 0,
  hoverEnemyId: 0,
  stairsCd: 0,
  waveCd: 0,
  moving: false,
  /** スキルパッドをドラッグ中の狙い角度 */
  aimAng: null as number | null,
  modalOpen: null as ModalKind | null,
  floorTarget: 0,
  camera: { x: 0, y: 0 },
  map: [] as number[][],
  floorStyleMap: [] as number[][],
  zoneMap: [] as number[][],
  exploredZones: new Set<number>(),
  doors: [] as Door[],
  rooms: [] as Room[],
  torches: [] as Point[],
  hubFacilities: [] as HubFacility[],
  shopItems: [] as ShopEntry[],
  props: [] as Prop[],
  traps: [] as Trap[],
  chests: [] as Chest[],
  enemies: [] as Enemy[],
  pet: null as Pet | null,
  ownedPets: ['hound'],
  equippedPetId: 'hound',
  projectiles: [] as Projectile[],
  bossZones: [] as BossZone[],
  bossArena: null as BossArena | null,
  /** 小ダメージ直後の無敵中か */
  bossGrace: false,
  playerVel: { x: 0, y: 0 },
  drops: [] as Drop[],
  debris: [] as Debris[],
  slashes: [] as Slash[],
  shockZones: [] as ShockZone[],
  skillFx: [] as SkillFx[],
  skillMotion: null as SkillMotion | null,
  texts: [] as FloatText[],
  burstQueue: [] as Burst[],
  fields: [] as SkillField[],
  // startGame までは null。プレイ中は必ず存在する
  player: null as unknown as Player,
  hotbar: [] as Slots,
  bag: [] as Slots,
  storage: Array(STORAGE_SIZE).fill(null) as Slots,
  /** 保管ロッカーの画面で選んでいる枠 */
  storagePick: null as { source: SlotSource; index: number } | null,
  /** ペットに持たせた工具。1枠だけ */
  petSlot: [null] as Slots,
  activeSlot: 0,
  chestSpinning: false,
  chestReward: null as Item | null,
  seenEnemies: [] as string[],
  seenWeapons: [] as string[],
  seenCans: [] as string[],
};

export const mouse = { x: 0, y: 0, worldX: 0, worldY: 0, down: false };

export const dragState = {
  active: false,
  pointerId: -1,
  source: 'ground' as SlotSource | 'ground',
  index: -1,
  item: null as Item | null,
  originDrop: null as ItemDrop | null,
  overCanvas: false,
};
