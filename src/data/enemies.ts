import type { EnemyKind } from '../types/index.ts';

export const ENEMIES: Record<EnemyKind, { hp: number; atk: number; speed: number; r: number; exp: number; gold: number; color: string }> = {
  scrapper: { hp: 34, atk: 9, speed: 96, r: 10, exp: 12, gold: 8, color: '#ef4444' },
  welder: { hp: 26, atk: 11, speed: 78, r: 10, exp: 15, gold: 10, color: '#f97316' },
  heavy: { hp: 62, atk: 15, speed: 66, r: 13, exp: 24, gold: 16, color: '#a855f7' },
};

export const BOSSES = {
  mid: { title: '【中ボス】重機解体長', hp: 240, atk: 16, speed: 94, r: 16, exp: 95, gold: 60, color: '#f59e0b' },
  major: { title: '【大ボス】鉄鋼魔王', hp: 460, atk: 22, speed: 82, r: 20, exp: 180, gold: 120, color: '#dc2626' },
};
