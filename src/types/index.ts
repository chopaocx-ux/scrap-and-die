export type Rarity = 'common' | 'rare' | 'unique' | 'legend';
export type WeaponType = 'wrench' | 'burner' | 'saw' | 'nailgun' | 'hammer' | 'drill' | 'chainsaw' | 'welder' | 'riveter' | 'grinder' | 'cutter' | 'sprayer' | 'stunner' | 'jack' | 'magnet' | 'sander';
/** sweep=前方薙ぎ、slash=連続斬撃、shot=飛び道具、smash=叩きつけ、thrust=突き、grind=押し当て、cone=扇、spin=周囲回転 */
export type SkillStyle = 'sweep' | 'slash' | 'shot' | 'smash' | 'thrust' | 'grind' | 'cone' | 'spin';
export type CanType = 'canned' | 'energy' | 'ramen' | 'freeze' | 'rust';
export type PetRole = 'melee' | 'ranged' | 'support' | 'spin';
export type EnemyKind = 'scrapper' | 'welder' | 'heavy' | 'drone' | 'spitter' | 'bomber' | 'sniper' | 'mimic';
export type Element = 'none' | 'fire' | 'ice' | 'shock' | 'poison';
export type TrapType = 'spike' | 'oil' | 'shock';
export type SlotSource = 'hotbar' | 'bag' | 'storage';
export type ModalKind = 'floor' | 'shop' | 'pet' | 'chest' | 'menu' | 'rack' | 'codex';
export type GameMode = 'title' | 'play' | 'gameover';

export interface Point {
  x: number;
  y: number;
}

/** 工具のマスターデータ。攻撃力・消費ST・CDはUIに出さない */
export interface WeaponSpec {
  type: WeaponType;
  icon: string;
  baseAtk: number;
  mpCost: number;
  cd: number;
  speed: number;
  range: number;
  color: string;
  pierce?: number;
  explosive?: boolean;
  boomerang?: boolean;
  count?: number;
  style: SkillStyle;
  element?: Element;
  desc: string;
}
export interface WeaponTemplate extends WeaponSpec {
  baseName: string;
}
export interface LegendarySpec extends WeaponSpec {
  name: string;
  burst: number;
  affixes: string[];
}
export interface Affix {
  name: string;
  apply: (w: Weapon) => void;
}

interface ItemBase {
  id: number;
  icon: string;
  name: string;
  rarity: Rarity;
  affixes: string[];
  desc: string;
  shortTag?: string;
  tagColor?: string;
}
export interface Weapon extends ItemBase {
  category: 'weapon';
  type: WeaponType;
  isTrueUnique?: boolean;
  atk: number;
  mpCost: number;
  cd: number;
  cdLeft: number;
  speed: number;
  range: number;
  color: string;
  pierce: number;
  explosive: boolean;
  boomerang: boolean;
  count: number;
  burst: number;
  style: SkillStyle;
  element: Element;
  knock: number;
  stun: number;
  burn: number;
  chill: number;
  shock: number;
  poison: number;
  leech: number;
  crit: number;
  blast: number;
}
export interface Can extends ItemBase {
  category: 'consumable';
  type: CanType;
  heal: number;
}
export type Item = Weapon | Can;
export type Slots = (Item | null)[];

export interface CanSpec {
  name: string;
  rarity: Rarity;
  shortTag: string;
  tagColor: string;
  healBase: number;
  healPerFloor: number;
  affixes: string[];
  desc: string;
}

export interface PetDef {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
  weight: number;
  role: PetRole;
  speed: number;
  atk: number;
  cd: number;
  desc: string;
}

/** 壁との当たり判定を持つもの */
export interface Body extends Point {
  r: number;
}
/** 経路探索で動くもの */
export interface Mover extends Body {
  path: Point[];
  pathCd: number;
}

export interface Player extends Body {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level: number;
  exp: number;
  nextExp: number;
  gold: number;
  speed: number;
  autoAtkCd: number;
  invuln: number;
  facing: number;
  speedBuff: number;
  atkBuff: number;
  slowTimer: number;
  stunTimer: number;
  burnTimer: number;
  poisonTimer: number;
  resistTimer: number;
  statusCd: number;
}
export interface Pet extends Mover {
  id: string;
  role: PetRole;
  speed: number;
  atkCd: number;
  healCd: number;
  spinFx: number;
}
export interface Enemy extends Body {
  id: number;
  kind: EnemyKind | 'midBoss' | 'majorBoss';
  isBoss: boolean;
  isMajor: boolean;
  bossTitle: string;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  exp: number;
  gold: number;
  color: string;
  shootCd: number;
  dashCd: number;
  hitFlash: number;
  stunTimer: number;
  slowTimer: number;
  burnTimer: number;
  poisonTimer: number;
  statusCd: number;
  hidden: boolean;
  vx: number;
  vy: number;
  path: Point[];
  pathCd: number;
}

export interface Projectile extends Body {
  from: 'player' | 'enemy';
  kind: WeaponType | 'thrown' | 'enemyShot';
  item?: Item;
  vx: number;
  vy: number;
  atk: number;
  color: string;
  pierce: number;
  explosive?: boolean;
  boomerang?: boolean;
  weapon?: Weapon;
  poison?: boolean;
  life: number;
  maxLife: number;
  hitIds: Set<number>;
  rot: number;
}

interface DropBase extends Point {
  vx: number;
  vy: number;
  z: number;
  vz: number;
  bob: number;
}
export type CoinDrop = DropBase & { kind: 'coin'; item: { value: number } };
export type OrbDrop = DropBase & { kind: 'orb'; item: { heal: number } };
export type ItemDrop = DropBase & { kind: 'item'; item: Item };
export type Drop = CoinDrop | OrbDrop | ItemDrop;

export interface Tile {
  tx: number;
  ty: number;
}
export interface Door extends Point {
  tiles: Tile[];
  horizontal: boolean;
  zoneA: number;
  zoneB: number;
  open: boolean;
}
export interface Room {
  id: number;
  isMega: boolean;
  horiz?: boolean;
  arch: string;
  floorStyle: number;
  cells: number[];
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}
export interface Prop extends Point {
  hp: number;
  type: 'crate' | 'barrel';
}
export interface Trap extends Point {
  type: TrapType;
  armed: boolean;
  cd: number;
}
export interface Chest extends Point {
  floor: number;
  isMajor: boolean;
  opened: boolean;
  /** 通常階の廃ロッカー。ボス報酬の抽選はしない */
  scrap?: boolean;
}
export interface HubFacility extends Point {
  type: 'campfire' | 'vending' | 'locker' | 'petStation' | 'testGate' | 'rack';
  label: string;
  healCd?: number;
}
export interface ShopEntry {
  item: Item;
  price: number;
  sold: boolean;
}

export interface Debris extends Point {
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  stain: boolean;
}
export interface Slash extends Point {
  ang: number;
  color: string;
  life: number;
  maxLife: number;
}
export interface ShockZone extends Point {
  radius: number;
  life: number;
  maxLife: number;
}
/** スキルの見た目だけ。当たり判定は持たない */
export interface SkillFx extends Point {
  kind: 'ring' | 'flash' | 'flame' | 'spark' | 'sweep' | 'cleave' | 'thrust' | 'grind' | 'cone' | 'spin';
  ang: number;
  color: string;
  radius: number;
  life: number;
  maxLife: number;
  tool?: WeaponType;
}
export interface FloatText extends Point {
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}
export interface Burst {
  delay: number;
  weapon: Weapon;
  ang: number;
  slash?: { index: number; total: number; dmg: number };
  tick?: { kind: 'drill' | 'chainsaw' | 'grinder'; index: number; total: number; dmg: number };
  smash?: { dmg: number };
}

export interface SkillMotion {
  tool: WeaponType;
  style: SkillStyle;
  ang: number;
  life: number;
  maxLife: number;
}

/** ボス階の固定マップ。座標はすべてタイル単位 */
export interface BossMap {
  /** [x, y, 幅, 高さ, 区画ID, 床スタイル] */
  rects: [number, number, number, number, number, number][];
  /** [x, y, 幅, 高さ, 床スタイル] 床の上書き */
  styles: [number, number, number, number, number][];
  /** [x, y, 幅, 高さ] 切り欠き */
  voids: [number, number, number, number][];
  pillars: [number, number][];
  /** [y, 手前の区画, 奥の区画] 中央2マスの鉄扉 */
  gates: [number, number, number][];
  returnY: number;
  stairsY: number;
  torches: [number, number][];
  /** [x, y, 耐久, 種類] */
  props: [number, number, number, Prop['type']][];
  bossY: number;
  startY: number;
}
