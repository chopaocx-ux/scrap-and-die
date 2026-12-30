export type Rarity = 'common' | 'rare' | 'unique' | 'legend';
export type WeaponType = 'pipe' | 'wrench' | 'burner' | 'saw' | 'nailgun' | 'hammer' | 'drill' | 'chainsaw' | 'welder' | 'riveter' | 'grinder' | 'cutter' | 'sprayer' | 'stunner' | 'jack' | 'magnet' | 'sander'
  | 'crowbar' | 'driver' | 'shovel' | 'axe' | 'winch' | 'washer' | 'coil' | 'turret' | 'laser' | 'crane';
/** sweep=前方薙ぎ、slash=連続斬撃、shot=飛び道具、smash=叩きつけ、thrust=突き、grind=押し当て、cone=扇、spin=周囲回転、wave=振り抜いて衝撃波を飛ばす */
export type SkillStyle = 'wave' | 'sweep' | 'slash' | 'shot' | 'smash' | 'thrust' | 'grind' | 'cone' | 'spin' | 'beam' | 'drop' | 'deploy';
/** 付けられるモディファイアを決める技の性質。shot=飛ぶ弾、linger=持続、noknock=吹き飛ばしが合わない */
export type SkillTag = 'shot' | 'linger' | 'noknock';
export type CanType = 'soup' | 'canned' | 'yakiniku' | 'energy' | 'ramen' | 'freeze' | 'rust';
export type EnemyKind = 'scrapper' | 'welder' | 'heavy' | 'drone' | 'spitter' | 'bomber' | 'sniper' | 'crawler' | 'golem' | 'freezer' | 'walker'
  | 'rat' | 'trolley' | 'conductor' | 'shield' | 'plumber' | 'steamer' | 'leech' | 'smith' | 'wisp' | 'spark' | 'medic' | 'pod' | 'stalker' | 'shark' | 'kart' | 'lockerMimic';
export type EnemyFamily = 'human' | 'machine' | 'armor';
export type Element = 'none' | 'fire' | 'ice' | 'shock' | 'poison';
export type TrapType = 'spike' | 'oil' | 'shock';
export type SlotSource = 'hotbar' | 'bag' | 'storage' | 'petSlot';
export type ModalKind = 'floor' | 'shop' | 'pet' | 'chest' | 'menu' | 'rack' | 'codex' | 'storage' | 'sound' | 'reset';
export type VolumeKind = 'bgm' | 'se';
/** 音量（0〜100） */
export type Volume = Record<VolumeKind, number>;
export type GameMode = 'title' | 'play' | 'gameover';
/** タイトル画面のアップデート確認の状態 */
export type UpdateStatus = 'idle' | 'available' | 'checking' | 'loading' | 'latest' | 'done' | 'failed';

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
  tags?: SkillTag[];
}
export interface LegendarySpec extends WeaponSpec {
  name: string;
  burst: number;
  affixes: string[];
  /** 表示どおりに効かせるモディファイア */
  mods?: ModStacks;
}

export type AffixId =
  | 'count' | 'burst' | 'pierce' | 'haste' | 'power' | 'knock' | 'stun' | 'burn' | 'chill' | 'shock' | 'poison' | 'leech' | 'crit' | 'reach' | 'blast'
  | 'thrift' | 'bounce' | 'homing' | 'size' | 'linger' | 'pillar' | 'wave' | 'chain' | 'drain' | 'confuse' | 'sunder' | 'execute'
  | 'slayHuman' | 'slayMachine' | 'slayArmor' | 'slayBoss'
  | 'vitality' | 'stamina' | 'regen' | 'recharge' | 'guard' | 'evade' | 'swift' | 'thorns' | 'retort' | 'ward' | 'buddy';
export type ModStacks = Partial<Record<AffixId, number>>;
export interface Affix {
  id: AffixId;
  name: string;
  /** 1〜10。高いほど出にくく、重なりにくく、高く売れる */
  value: number;
  desc: string;
  /** この性質を持つ工具にだけ付く */
  need?: SkillTag;
  /** この性質を持つ工具には付かない */
  avoid?: SkillTag;
  /** 装備しているだけで効く */
  passive?: boolean;
  /** 1段ぶんの効果。省略したものは mods の段数を見る */
  apply?: (w: Weapon) => void;
}

interface ItemBase {
  id: number;
  icon: string;
  name: string;
  rarity: Rarity;
  affixes: string[];
  desc: string;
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
  /** モディファイアごとの重なり数。古いセーブにはない */
  mods?: ModStacks;
}
export interface Can extends ItemBase {
  category: 'consumable';
  type: CanType;
  /** 最大HPに対する回復の割合 */
  heal: number;
}
export type Item = Weapon | Can;
export type Slots = (Item | null)[];

export interface CanSpec {
  name: string;
  rarity: Rarity;
  /** 最大HPに対する回復の割合 */
  heal: number;
  /** 回復だけの缶。満タンでは食べない */
  healOnly?: boolean;
  sell: number;
  affixes: string[];
  desc: string;
}

export interface PetDef {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
  weight: number;
  /** 宙に浮いて動く */
  float?: boolean;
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
  /** モディファイアで上乗せ中の最大HP・ST */
  bonusHp: number;
  bonusMp: number;
  /** 端数の回復をためておく */
  leechBank: number;
}
export interface Pet extends Mover {
  id: string;
  atkCd: number;
  facing: number;
  motion: SkillMotion | null;
  moving?: boolean;
}
export interface Enemy extends Body {
  id: number;
  kind: EnemyKind | BossKind;
  boss?: BossBrain;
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
  act?: EnemyAct;
  confuseTimer?: number;
  sunderTimer?: number;
  sunder?: number;
  /** 継続ダメージの倍率 */
  dotPower?: number;
  /** ペットの攻撃で生じたダメージの端数 */
  dmgCarry?: number;
  vx: number;
  vy: number;
  path: Point[];
  pathCd: number;
}

/** 通常の敵の技の進み具合 */
export interface EnemyAct {
  phase: 'idle' | 'windup' | 'active' | 'recover';
  t: number;
  dur: number;
  ang: number;
  tx: number;
  ty: number;
}

/** 通常の敵の弾の追加挙動 */
export interface EnemyShot {
  look: 'ticket' | 'puck' | 'ray' | 'ember' | 'balloon' | 'spine' | 'ink' | 'confetti' | 'scrap' | 'orb';
  homing?: number;
  /** この秒数で持ち主へ引き返す */
  back?: number;
  returning?: boolean;
  burn?: boolean;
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
  chill?: boolean;
  /** 減速の強さ。衝撃波は終わり際に失速する */
  drag?: number;
  boss?: BossShot;
  foe?: EnemyShot;
  shot?: ShotFx;
  owner?: Enemy;
  life: number;
  maxLife: number;
  hitIds: Set<number>;
  rot: number;
}

/** 工具の弾の追加挙動 */
export interface ShotFx {
  cast: SkillCast;
  knock: number;
  size: number;
  bounce: number;
  homing: number;
  /** 当たった場所の爆発半径 */
  blastR?: number;
  /** 折り返して戻ってくる */
  back?: boolean;
  returning?: boolean;
  /** 当たった敵を手元へ引く */
  hook?: boolean;
  /** 木箱に当たると消える */
  stopOnProp?: boolean;
  /** 引き寄せ中の敵 */
  held?: Enemy;
}

/** 1回の発動。多段ヒットでも追加効果は敵ごとに1回にする */
export interface SkillCast {
  w: Weapon;
  dmg: number;
  procced: Set<number>;
  ended: boolean;
  /** 会心の上乗せ */
  crit?: number;
  /** この発動で回復したST */
  drained: number;
  /** ペットが放った技。最終ダメージに掛ける倍率 */
  pet?: number;
  /** 1回の操作で共有する印。地下街の植木を叩いた回数を数える */
  swing?: { hit: boolean };
}

/** その場に残る技（タレット・火柱など） */
export interface SkillField extends Point {
  kind: 'turret' | 'pillar' | 'frost' | 'crane' | 'laser';
  cast: SkillCast;
  t: number;
  dur: number;
  r: number;
  ang: number;
  tick: number;
  dmg: number;
  hit: Set<number>;
  /** 撃った回数 */
  n?: number;
  /** レーザーの太さや鉄球の落下時刻など、技ごとの補助値 */
  k?: number;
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
  boss?: BossKind;
  /** 通常階の廃ロッカー。ボス報酬の抽選はしない */
  scrap?: boolean;
  /** 開けるとミミックが飛び出す */
  mimic?: boolean;
}
export type HubFood = 'yakitori' | 'oden';

export interface HubFacility extends Point {
  type: 'campfire' | 'vending' | 'locker' | 'petStation' | 'testGate' | 'rack' | 'codex' | 'resident' | HubFood;
  label: string;
  healCd?: number;
  /** 地下街の店先。押せる範囲の半幅 */
  half?: number;
  /** 住人の番号と、話した回数 */
  who?: number;
  talks?: number;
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
  kind: 'impact' | 'ring' | 'flash' | 'flame' | 'spark' | 'tool' | 'zap' | 'quake' | 'hit';
  /** プレイヤーについて動く */
  follow?: boolean;
  /** follow の相手がペット */
  byPet?: boolean;
  /** 折れ線（zap） */
  pts?: Point[];
  /** 同じ工具の何段目か */
  step?: number;
  /** 範囲の広がり倍率 */
  size?: number;
  seed?: number;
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
  run: () => void;
}

export interface SkillMotion {
  tool: WeaponType;
  color: string;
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

/** 内部の名前は古い図鑑の記録を引き継ぐ */
export type BossKind = 'midBoss' | 'majorBoss' | 'valve' | 'pump' | 'stoker' | 'colossus' | 'arm' | 'core';
/** 小・中・大の3段階 */
export type BossTier = 'light' | 'mid' | 'heavy';
export type BossLook = 'ticket' | 'ghost' | 'scrap' | 'spike' | 'prize' | 'pixel' | 'medal' | 'bubble' | 'tide' | 'juggle' | 'carousel';

/** ボスの弾の追加挙動 */
export interface BossShot {
  tier: BossTier;
  look: BossLook;
  homing?: number;
  bounce?: number;
}

export type BossShape =
  | { shape: 'circle'; r: number }
  | { shape: 'ring'; r: number; inner: number }
  | { shape: 'line'; ang: number; len: number; w: number }
  | { shape: 'cone'; ang: number; r: number; half: number }
  | { shape: 'rect'; w: number; h: number }
  /** 矩形全体が危険で、safe の円の中だけ安全 */
  | { shape: 'field'; w: number; h: number; safe: (Point & { r: number })[] };

/** 床に予兆を出してから炸裂する範囲攻撃 */
export type BossZone = Point & BossShape & {
  tier: BossTier;
  look: BossLook;
  color: string;
  dmg: number;
  /** 経過時間。warn を超えると炸裂 */
  t: number;
  warn: number;
  /** 炸裂後に判定が残る時間 */
  hold: number;
  fired: boolean;
  /** 判定を持たない予兆だけ（突進の進路など） */
  ghost?: boolean;
  /** 同じ波の範囲はまとめて1回だけ当たる */
  wave: { hit: boolean };
  lob?: Point;
  /** 炸裂時に列車が走り抜ける向き（1 右 / -1 左） */
  train?: number;
  /** 時間差で続く炸裂。音と揺れを控えめにする */
  chain?: boolean;
  /** 洗浄の波が進む向き（1 下 / -1 上） */
  sweep?: number;
  /** 通常の敵が出した範囲。持ち主が倒れるか怯むと消える */
  owner?: Enemy;
  stun?: number;
};

export interface BossArena { x: number; y: number; w: number; h: number }

export interface BossBrain {
  kind: BossKind;
  phase: 'idle' | 'windup' | 'active' | 'recover';
  tier: BossTier;
  t: number;
  dur: number;
  step: number;
  ang: number;
  tx: number;
  ty: number;
  count: number;
  /** 跳躍中の高さ（見た目） */
  lift: number;
  fromX: number;
  fromY: number;
  stunGuard: number;
  stunned?: boolean;
  enraged: boolean;
  strafe: number;
  queue: { at: number; run: () => void }[];
  clock: number;
}
