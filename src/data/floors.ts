/** 10階ごとに塔の見た目と呼び名が変わる。イニシエの階層帯に相当する */
export const FLOOR_BANDS = [
  {
    name: '廃駅',
    floorA: '#2b2d2c',
    floorB: '#262827',
    plateA: '#30312f',
    plateB: '#2b2c2a',
    grateA: '#252a2a',
    grateB: '#212626',
    massA: '#3b3a36',
    massB: '#3f3e3a',
    massC: '#43413c',
    accent: '#4d7c5a',
    hazard: '#3f8f5a',
    glow: 'rgba(214, 240, 220, 0.2)',
    lamp: '#e6f4ea',
  },
  {
    name: '廃ゲームセンター',
    floorA: '#1f1830',
    floorB: '#1b152a',
    plateA: '#261a2c',
    plateB: '#211726',
    grateA: '#2a1a2e',
    grateB: '#251728',
    massA: '#3a2c4e',
    massB: '#403156',
    massC: '#47375e',
    accent: '#e879f9',
    hazard: '#f472b6',
    glow: 'rgba(232, 121, 249, 0.22)',
    lamp: '#f0abfc',
  },
  {
    name: '廃水族館',
    floorA: '#14232e',
    floorB: '#111f29',
    plateA: '#162a33',
    plateB: '#13252d',
    grateA: '#1a2228',
    grateB: '#171e24',
    massA: '#1f3a4c',
    massB: '#234053',
    massC: '#28475b',
    accent: '#2dd4bf',
    hazard: '#5eead4',
    glow: 'rgba(45, 212, 191, 0.22)',
    lamp: '#99f6e4',
  },
  {
    name: '廃遊園地',
    floorA: '#2a211e',
    floorB: '#251d1a',
    plateA: '#231c26',
    plateB: '#1f1922',
    grateA: '#26252b',
    grateB: '#222127',
    massA: '#4a3a34',
    massB: '#524038',
    massC: '#5a473e',
    accent: '#e0a040',
    hazard: '#d97757',
    glow: 'rgba(250, 190, 90, 0.22)',
    lamp: '#fcd34d',
  },
] as const;

/** 拠点とテストルームの配色 */
const HUB_BAND = {
  name: '拠点',
  floorA: '#2c1c14',
  floorB: '#22150f',
  plateA: '#2a241c',
  plateB: '#231e18',
  grateA: '#2a2016',
  grateB: '#221910',
  massA: '#4a3830',
  massB: '#534038',
  massC: '#5c4840',
  accent: '#d97706',
  hazard: '#eab308',
  glow: 'rgba(250, 204, 21, 0.24)',
  lamp: '#facc15',
};

export function floorBand(floor: number) {
  if (floor <= 0) return HUB_BAND;
  return FLOOR_BANDS[Math.floor((floor - 1) / 10) % FLOOR_BANDS.length];
}

export function floorBandIndex(floor: number) {
  if (floor <= 0) return 0;
  return Math.floor((floor - 1) / 10) % FLOOR_BANDS.length;
}

export function floorTitle(floor: number) {
  if (floor < 0) return 'TEST ROOM';
  if (floor === 0) return '0F: 地下街';
  const band = floorBand(floor).name;
  if (floor % 10 === 0) return `${floor}F: BOSS ARENA`;
  if (floor % 5 === 0) return `${floor}F: MID-BOSS`;
  return `${floor}F: ${band}`;
}

/** 拠点のリフトから行ける階。大ボスを倒すごとに、その次の階が増える */
export function startFloors(clearedBoss: number) {
  return Array.from({ length: Math.floor(clearedBoss / 10) + 1 }, (_, i) => i * 10 + 1);
}

/** 廃駅の階層帯か（1〜10Fと、一周した先の同じ帯） */
export const isStation = (floor: number) => floor > 0 && floorBandIndex(floor) === 0;

/** 廃ゲームセンターの階層帯か（11〜20Fと、一周した先の同じ帯） */
export const isArcade = (floor: number) => floor > 0 && floorBandIndex(floor) === 1;

/** 廃水族館の階層帯か（21〜30F） */
export const isAquarium = (floor: number) => floor > 0 && floorBandIndex(floor) === 2;

/** 廃遊園地の階層帯か（31〜40F） */
export const isPark = (floor: number) => floor > 0 && floorBandIndex(floor) === 3;
