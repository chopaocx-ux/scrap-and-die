/** 10階ごとに塔の見た目と呼び名が変わる。イニシエの階層帯に相当する */
export const FLOOR_BANDS = [
  {
    name: '廃材ヤード',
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
  },
  {
    name: '配管シャフト',
    floorA: '#12202a',
    floorB: '#0e1a22',
    plateA: '#1a2832',
    plateB: '#15222b',
    grateA: '#14242e',
    grateB: '#101e26',
    massA: '#2c4250',
    massB: '#334a58',
    massC: '#3a5362',
    accent: '#38bdf8',
    hazard: '#67e8f9',
    glow: 'rgba(56, 189, 248, 0.22)',
    lamp: '#7dd3fc',
  },
  {
    name: '溶鉱炉',
    floorA: '#30140c',
    floorB: '#261008',
    plateA: '#2c1810',
    plateB: '#24140c',
    grateA: '#2e160c',
    grateB: '#261208',
    massA: '#5c3424',
    massB: '#663a28',
    massC: '#70402c',
    accent: '#f97316',
    hazard: '#fb923c',
    glow: 'rgba(249, 115, 22, 0.28)',
    lamp: '#fdba74',
  },
  {
    name: '組立ライン',
    floorA: '#1c1c16',
    floorB: '#161610',
    plateA: '#22221c',
    plateB: '#1c1c16',
    grateA: '#202018',
    grateB: '#1a1a14',
    massA: '#3e3e34',
    massB: '#46463c',
    massC: '#4e4e42',
    accent: '#eab308',
    hazard: '#facc15',
    glow: 'rgba(234, 179, 8, 0.22)',
    lamp: '#fde047',
  },
] as const;

export function floorBand(floor: number) {
  if (floor <= 0) return FLOOR_BANDS[0];
  return FLOOR_BANDS[Math.floor((floor - 1) / 10) % FLOOR_BANDS.length];
}

export function floorBandIndex(floor: number) {
  if (floor <= 0) return 0;
  return Math.floor((floor - 1) / 10) % FLOOR_BANDS.length;
}

export function floorTitle(floor: number) {
  if (floor < 0) return 'TEST ROOM';
  if (floor === 0) return '0F: WAITING ROOM';
  const band = floorBand(floor).name;
  if (floor % 10 === 0) return `${floor}F: BOSS ARENA`;
  if (floor % 5 === 0) return `${floor}F: MID-BOSS`;
  return `${floor}F: ${band}`;
}
