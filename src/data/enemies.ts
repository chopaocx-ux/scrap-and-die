import type { EnemyKind } from '../types/index.ts';

export const ENEMIES: Record<EnemyKind, { name: string; desc: string; hp: number; atk: number; speed: number; r: number; exp: number; gold: number; color: string }> = {
  scrapper: { name: 'スクラッパー', desc: '廃材を振り回して寄ってくる解体作業員', hp: 34, atk: 9, speed: 96, r: 10, exp: 12, gold: 8, color: '#ef4444' },
  welder: { name: 'ウェルダー', desc: '距離を取りながら溶接スパークを撃つ', hp: 26, atk: 11, speed: 78, r: 10, exp: 15, gold: 10, color: '#f97316' },
  heavy: { name: 'ヘビーフレーム', desc: '動きは遅いが打たれ強い重装甲', hp: 62, atk: 15, speed: 66, r: 13, exp: 24, gold: 16, color: '#a855f7' },
  drone: { name: 'カッタードローン', desc: '素早く回り込み、隙を見て突進する小型機', hp: 22, atk: 8, speed: 128, r: 8, exp: 14, gold: 9, color: '#22d3ee' },
  spitter: { name: 'オイルスピッター', desc: '距離を取り、毒の廃油を吐きかける', hp: 28, atk: 10, speed: 74, r: 10, exp: 16, gold: 11, color: '#84cc16' },
  bomber: { name: 'ガスボンベ', desc: '近づくと自爆する。倒しても爆発する', hp: 30, atk: 18, speed: 90, r: 11, exp: 18, gold: 12, color: '#facc15' },
  sniper: { name: 'レーザーサイト', desc: '遠くから細いレーザーを撃ち、近づかれると下がる', hp: 24, atk: 13, speed: 70, r: 9, exp: 17, gold: 12, color: '#fb7185' },
  mimic: { name: 'ミミッククレート', desc: '木箱に化けて待ち、近づくと噛みつく', hp: 48, atk: 14, speed: 92, r: 12, exp: 22, gold: 18, color: '#b45309' },
};

/** 階層が深いほど新しい敵が混ざる */
export function enemyPool(floor: number): EnemyKind[] {
  const pool: EnemyKind[] = ['scrapper', 'welder', 'heavy'];
  if (floor >= 4) pool.push('drone');
  if (floor >= 6) pool.push('mimic');
  if (floor >= 8) pool.push('spitter');
  if (floor >= 12) pool.push('bomber');
  if (floor >= 16) pool.push('sniper');
  return pool;
}

export const BOSSES = {
  mid: { name: '重機解体長', desc: '5の倍数階に陣取る中ボス。広い範囲を薙ぐ', title: '【中ボス】重機解体長', hp: 240, atk: 16, speed: 94, r: 16, exp: 95, gold: 60, color: '#f59e0b' },
  major: { name: '鉄鋼魔王', desc: '10の倍数階の大ボス。鉄扉の奥で待ち構える', title: '【大ボス】鉄鋼魔王', hp: 460, atk: 22, speed: 82, r: 20, exp: 180, gold: 120, color: '#dc2626' },
};

export function enemyLabel(kind: EnemyKind | 'midBoss' | 'majorBoss') {
  if (kind === 'midBoss') return BOSSES.mid.name;
  if (kind === 'majorBoss') return BOSSES.major.name;
  return ENEMIES[kind].name;
}
