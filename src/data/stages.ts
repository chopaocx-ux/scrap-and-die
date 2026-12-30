import { floorBandIndex } from './floors.ts';

/** [x, y, 幅, 高さ] 部屋の左上からのマス数 */
type Block = [number, number, number, number];

/** ステージごとのマップの作り方。部屋数と大広間の数は階ごとの基準をそのまま使う */
export interface StageLayout {
  /** 区画の広げ方。wide=横長、route=一本道で巡る、hub=中央広場から放射状 */
  grow: 'wide' | 'route' | 'hub';
  /** floorStyle ごとの単独の部屋 [幅, 高さの下限, 高さの上限] */
  size: [number, number, number][];
  /** 大広間の短い辺 */
  megaSide: number;
  /** floorStyle ごとの障害物の並べ方 */
  arch: string[];
  /** 大広間の floorStyle。省略時は順番に割り振る */
  megaStyle?: number;
  /** ループ通路ができる確率 */
  loopRate: number;
  blocks: (arch: string, w: number, h: number, mega: boolean, hasLift: boolean) => Block[];
}

/** 廃ゲームセンターの障害物。外周と中央の通り道に2マス以上を残す */
function arcadeBlocks(arch: string, w: number, h: number, mega: boolean, hasLift = false): Block[] {
  const top = 2;
  const bot = h - 3;
  if (mega) {
    const out: Block[] = [];
    if (w >= h) {
      // 横長のフロア。左右の区画ごとに筐体の島を上下へ並べる
      for (const cx of [4, 18]) {
        for (const x of [cx - 2, cx + 2]) out.push([x, top, 2, 1], [x, bot, 2, 1]);
      }
      if (!hasLift) out.push([w / 2 - 2, h / 2 - 1, 4, 2]);
    } else {
      for (const cy of [4, 18]) out.push([2, cy - 2, 2, 1], [w - 4, cy - 2, 2, 1], [2, cy + 3, 2, 1], [w - 4, cy + 3, 2, 1]);
      if (!hasLift) out.push([w / 2 - 1, h / 2 - 2, 2, 4]);
    }
    return out;
  }
  switch (arch) {
    // 入口の部屋は上の2列だけ
    case 'entry': return [[2, top, 2, 1], [w - 4, top, 2, 1]];
    // 背中合わせの筐体を4列
    case 'rows': return [[2, top, 2, 1], [w - 4, top, 2, 1], [2, bot, 2, 1], [w - 4, bot, 2, 1]];
    // 中央に大きな台
    case 'table': return hasLift ? arcadeBlocks('rows', w, h, false) : [[w / 2 - 2, Math.floor(h / 2) - 1, 4, 2]];
    // 左右に縦並びの島
    case 'islands': return [[2, Math.floor(h / 2) - 2, 1, 4], [w - 3, Math.floor(h / 2) - 2, 1, 4]];
    default: return [];
  }
}

/** 縦長の大広間は、横長の配置を入れ替えて使う */
const along = (w: number, h: number, list: Block[]): Block[] => (w >= h ? list : list.map(([x, y, bw, bh]) => [y, x, bh, bw]));

/** 廃水族館。展示室の真ん中に水槽を置き、その周りを回る */
function aquariumBlocks(arch: string, w: number, h: number, mega: boolean, hasLift: boolean): Block[] {
  if (mega) {
    // 水中トンネル。両脇の壁から岩が張り出す
    const s = Math.min(w, h);
    return along(w, h, [[9, 0, 2, 1], [13, s - 1, 2, 1], [1, s - 1, 1, 1], [22, 0, 1, 1]]);
  }
  const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
  switch (arch) {
    case 'tank': return hasLift ? [[0, 0, 2, 1], [w - 2, h - 1, 2, 1]] : [[cx - 1, cy - 1, 2, 2]];
    case 'rocks': return [[0, 0, 1, 2], [w - 1, h - 2, 1, 2], [w - 2, 0, 2, 1], [0, h - 1, 2, 1]];
    case 'pipes': return hasLift ? [[0, 0, 1, 2]] : [[cx - 1, cy, 3, 1]];
    default: return [];
  }
}

/** 廃遊園地。広場には花壇、お化け屋敷には仕切り、ミラーハウスには鏡の柱 */
function parkBlocks(arch: string, w: number, h: number, mega: boolean, hasLift: boolean): Block[] {
  if (mega) {
    const s = Math.min(w, h);
    return along(w, h, [
      [2, 2, 1, 1], [7, 2, 1, 1], [2, s - 3, 1, 1], [7, s - 3, 1, 1],
      [16, 2, 1, 1], [21, 2, 1, 1], [16, s - 3, 1, 1], [21, s - 3, 1, 1],
      // 中央のリフトの両脇に噴水
      [9, s / 2 - 1, 1, 2], [15, s / 2 - 1, 1, 2],
    ]);
  }
  const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
  switch (arch) {
    case 'fountain': return hasLift ? [[0, 0, 1, 1], [w - 1, h - 1, 1, 1]] : [[cx - 1, cy - 1, 2, 2]];
    // 風車のように仕切りを並べ、曲がりくねった道にする
    case 'maze': return [[2, 2, 3, 1], [w - 3, 2, 1, 3], [w - 5, h - 3, 3, 1], [2, h - 5, 1, 3]];
    case 'mirrors': return [[2, 2, 1, 1], [w - 3, 2, 1, 1], [2, h - 3, 1, 1], [w - 3, h - 3, 1, 1]];
    default: return [];
  }
}

const LAYOUTS: (StageLayout | null)[] = [
  null,
  // 廃ゲームセンター。広い部屋に筐体の列が並び、横長のフロアが続く
  { grow: 'wide', size: [[10, 9, 10], [10, 9, 10], [10, 9, 10]], megaSide: 10, arch: ['rows', 'table', 'islands'], loopRate: 0.8, blocks: arcadeBlocks },
  // 廃水族館。小さめの展示室を長い通路でつなぎ、順路に沿って巡る
  { grow: 'route', size: [[8, 8, 8], [8, 7, 7], [7, 7, 8]], megaSide: 7, arch: ['tank', 'rocks', 'pipes'], megaStyle: 1, loopRate: 0.1, blocks: aquariumBlocks },
  // 廃遊園地。中央広場から各エリアへ道が伸びる
  { grow: 'hub', size: [[8, 8, 8], [10, 10, 10], [9, 9, 9]], megaSide: 10, arch: ['fountain', 'maze', 'mirrors'], loopRate: 0.2, blocks: parkBlocks },
];

export const stageLayout = (floor: number) => (floor > 0 ? LAYOUTS[floorBandIndex(floor)] : null);
