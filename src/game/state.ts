import type {
  Burst, Chest, Debris, Door, Drop, Enemy, FloatText, GameMode, HubFacility, Item, ItemDrop, ModalKind, Pet, Player,
  Point, Projectile, Prop, Room, ShockZone, ShopEntry, Slash, SlotSource, Slots,
} from '../types/index.ts';
import { BAG_SIZE } from './constants.ts';

/** ゲームループが毎フレーム書き換える実体。UIへは UISystem が Zustand に写す */
export const state = {
  mode: 'title' as GameMode,
  paused: false,
  touch: false,
  time: 0,
  floor: 0,
  maxFloor: 0,
  bestFloor: 0,
  kills: 0,
  totalGold: 0,
  shake: 0,
  stairsCd: 0,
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
  chests: [] as Chest[],
  enemies: [] as Enemy[],
  pet: null as Pet | null,
  ownedPets: ['hound'],
  petLevels: { hound: 1 } as Record<string, number>,
  equippedPetId: 'hound',
  projectiles: [] as Projectile[],
  drops: [] as Drop[],
  debris: [] as Debris[],
  slashes: [] as Slash[],
  shockZones: [] as ShockZone[],
  texts: [] as FloatText[],
  burstQueue: [] as Burst[],
  // startGame までは null。プレイ中は必ず存在する
  player: null as unknown as Player,
  hotbar: [] as Slots,
  bag: [] as Slots,
  storage: Array(BAG_SIZE).fill(null) as Slots,
  activeSlot: 0,
  chestSpinning: false,
  chestReward: null as Item | null,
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
