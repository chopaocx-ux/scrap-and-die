import type { HubFacility, HubFood } from '../types/index.ts';

/** 0Fの拠点「地下街」の間取り。座標はすべて HUB_ORIGIN からのマス数 */
export const HUB_ORIGIN = { x: 8, y: 13 };
export const HUB_START = { x: 20, y: 2.5 };
export const HUB_LIFT = { x: 20, y: 0 };

export type HubFloor = 'street' | 'plaza' | 'alley' | 'park';
/** [x, y, 幅, 高さ, 床] */
export const HUB_AREAS: [number, number, number, number, HubFloor][] = [
  [0, 0, 41, 7, 'street'],
  [14, 7, 13, 8, 'plaza'],
  [10, 7, 3, 3, 'alley'],
  [1, 10, 12, 6, 'alley'],
  [28, 7, 3, 3, 'park'],
  [28, 10, 12, 6, 'park'],
];

export type HubShopKind = 'lift' | 'cafe' | 'tools' | 'pets' | 'garage' | 'lockers' | 'books' | 'izakaya' | 'oden' | 'petshop' | 'shutter';
export interface HubShop {
  kind: HubShopKind;
  /** 店先の左端・床の上端・間口 */
  x: number;
  y: number;
  w: number;
  sign: string;
  color: string;
  /** 使える店だけが持つ */
  use?: { type: HubFacility['type']; label: string };
}

export const HUB_SHOPS: HubShop[] = [
  { kind: 'garage', x: 2, y: 0, w: 5, sign: 'テストルーム', color: '#22d3ee', use: { type: 'testGate', label: 'テストルーム' } },
  { kind: 'shutter', x: 8, y: 0, w: 3, sign: '貸店舗', color: '#78716c' },
  { kind: 'cafe', x: 12, y: 0, w: 5, sign: '喫茶ギア', color: '#34d399', use: { type: 'campfire', label: '喫茶店（HP・ST回復）' } },
  { kind: 'lift', x: 18, y: 0, w: 5, sign: 'タワー行き', color: '#facc15' },
  { kind: 'tools', x: 24, y: 0, w: 5, sign: '工具・缶詰', color: '#fb923c', use: { type: 'vending', label: '工具店' } },
  { kind: 'pets', x: 30, y: 0, w: 5, sign: 'ペットカプセル', color: '#e879f9', use: { type: 'petStation', label: 'ペットカプセル' } },
  { kind: 'lockers', x: 36, y: 0, w: 4, sign: 'ロッカー', color: '#38bdf8', use: { type: 'locker', label: '保管ロッカー' } },
  { kind: 'books', x: 1, y: 10, w: 4, sign: '古書・図鑑', color: '#fbbf24', use: { type: 'codex', label: '図鑑' } },
  { kind: 'izakaya', x: 5, y: 10, w: 3, sign: 'やきとり', color: '#f87171', use: { type: 'yakitori', label: 'やきとり屋' } },
  { kind: 'oden', x: 8, y: 10, w: 2, sign: 'おでん', color: '#fca5a5', use: { type: 'oden', label: 'おでん屋' } },
  { kind: 'petshop', x: 32, y: 10, w: 7, sign: 'ペット広場', color: '#a3e635' },
];

export type HubBlockKind = 'fountain' | 'bench' | 'planter' | 'table' | 'kiosk' | 'board';
/** 当たり判定のある置き物 [種類, x, y, 幅, 高さ] */
export const HUB_BLOCKS: [HubBlockKind, number, number, number, number][] = [
  ['fountain', 19, 9, 3, 2],
  ['bench', 16, 13, 2, 1],
  ['bench', 23, 13, 2, 1],
  ['planter', 14, 7, 1, 1],
  ['planter', 26, 7, 1, 1],
  ['planter', 14, 14, 1, 1],
  ['planter', 26, 14, 1, 1],
  ['bench', 17, 6, 2, 1],
  ['bench', 22, 6, 2, 1],
  ['table', 9, 6, 1, 1],
  ['table', 31, 6, 1, 1],
  ['kiosk', 5, 6, 3, 1],
  ['board', 33, 6, 2, 1],
  ['planter', 0, 6, 1, 1],
  ['planter', 40, 6, 1, 1],
  ['table', 3, 14, 1, 1],
  ['table', 7, 14, 1, 1],
  ['table', 11, 14, 1, 1],
  ['planter', 39, 15, 1, 1],
  ['bench', 29, 15, 2, 1],
];

/** 横丁で買ってその場で食べるもの。持ち物には入らない */
export const HUB_FOODS: Record<HubFood, { name: string; price: number; line: string }> = {
  yakitori: { name: 'やきとり', price: 10, line: '店主「まいど。焼けてるよ」' },
  oden: { name: 'おでん', price: 10, line: '店主「よく染みてるだろ」' },
};

/** 両方食べたあと、広場の左下の植木をこの回数叩くとテストルームが開く */
export const HUB_SECRET = { x: 14, y: 14, hits: 5 };

export const HUB_CRATES: [number, number][] = [[2, 5], [12, 12]];

export interface HubResident {
  x: number;
  y: number;
  name: string;
  coat: string;
  hat: string;
  lines: string[];
}

/** 話しかけると一言返す住人 */
export const HUB_RESIDENTS: HubResident[] = [
  {
    x: 17, y: 9.6, name: '案内係', coat: '#1d4ed8', hat: '#1e3a8a',
    lines: ['上のリフトから塔へ昇れます', '工具店は右、喫茶店は左です', '左奥の横丁に図鑑を置いた古本屋があります', '5階ごとに手ごわい相手が待っています', '10階ごとの大ボスを倒すと、リフトでその先の階へ行けます'],
  },
  {
    x: 6, y: 12.6, name: '常連客', coat: '#7c2d12', hat: '#57534e',
    lines: ['鉄扉は体当たりで破るのが一番だ', '缶詰は食べても投げても使えるぞ', '奥の階の廃ロッカーは、ときどき噛みついてくるらしい'],
  },
  {
    x: 32, y: 13, name: '世話係', coat: '#4d7c0f', hat: '#a3e635',
    lines: ['工具を持たせると、ペットも一緒に戦ってくれるよ', '見た目は違っても、強さはみんな同じなんだ', '仲間になったペットは、ここで遊んでいるよ'],
  },
];

/** 通りを行き交う人 [y, 速さ, 服の色] */
export const HUB_WALKERS: [number, number, string][] = [
  [2.6, 38, '#64748b'],
  [3.4, -30, '#9f1239'],
  [4.6, 46, '#0f766e'],
  [5.2, -36, '#a16207'],
  [3.0, -52, '#6d28d9'],
  [4.0, 34, '#be185d'],
  [2.2, 28, '#4d7c0f'],
  [4.9, -42, '#0369a1'],
];
