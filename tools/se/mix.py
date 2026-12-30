"""ElevenLabs で作った効果音（source/）にチップチューンの音を重ね、public/audio/se/ に書き出す。

使い方: python tools/se/mix.py [id ...]
必要なもの: numpy, imageio-ffmpeg（または PATH 上の ffmpeg）
"""
import pathlib, shutil, subprocess, sys, zlib
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / 'source'
OUT = HERE.parent.parent / 'public' / 'audio' / 'se'
try:
    import imageio_ffmpeg
    FF = imageio_ffmpeg.get_ffmpeg_exe()
except ImportError:
    FF = shutil.which('ffmpeg') or 'ffmpeg'

SR = 44100
TARGET_DB = -16  # 書き出す音の大きさ。音ごとの差は src/data/se.ts の gain で付ける

# ── 合成の部品 ──

def n_(d): return max(1, int(d * SR))
def t_(d): return np.arange(n_(d)) / SR

def hz(note):
    """'C5' や 'F#4' を周波数に"""
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    m = names[note[0]] + (1 if '#' in note else -1 if 'b' in note else 0) + 12 * (int(note[-1]) + 1)
    return 440 * 2 ** ((m - 69) / 12)

def sweep(f0, f1, d, step=0):
    f = f0 * (f1 / f0) ** np.linspace(0, 1, n_(d))
    if step:  # 音程を階段状に動かす
        k = n_(step)
        f = f[(np.arange(len(f)) // k) * k]
    return f

def env(d, a=0.002, curve=1.5, hold=0.0, steps=True):
    t = np.linspace(0, 1, n_(d))
    e = np.clip(1 - (t - hold) / max(1e-6, 1 - hold), 0, 1) ** curve
    if steps:  # 16段階の音量変化を少し混ぜる
        e = 0.5 * e + 0.5 * np.ceil(e * 15) / 15
    k = min(len(e), n_(a))
    e[:k] *= np.linspace(0, 1, k)
    r = min(len(e), n_(0.004))
    e[-r:] *= np.linspace(1, 0, r)
    return e

def _blep(ph, dt):
    y = np.zeros_like(ph)
    m = ph < dt; x = ph[m] / dt[m]; y[m] = x + x - x * x - 1
    m = ph > 1 - dt; x = (ph[m] - 1) / dt[m]; y[m] = x * x + x + x + 1
    return y

def osc(f, wave='p25'):
    f = np.asarray(f, float)
    dt = np.clip(f / SR, 1e-5, 0.45)
    ph = np.cumsum(dt) % 1
    if wave == 'tri':
        y = 4 * np.abs(ph - 0.5) - 1
        return np.round(y * 8) / 8
    if wave == 'sin': return np.sin(2 * np.pi * ph)
    if wave == 'saw': return 2 * ph - 1 - _blep(ph, dt)
    duty = {'p50': 0.5, 'p25': 0.25, 'p12': 0.125}[wave]
    y = np.where(ph < duty, 1.0, -1.0) + _blep(ph, dt) - _blep((ph - duty) % 1, dt)
    return y - (2 * duty - 1)

def tone(f0, f1, d, wave='p25', v=1.0, a=0.002, curve=1.5, hold=0.0, step=0, vib=0, vr=12):
    f = sweep(f0, f1, d, step)
    if vib: f = f * (1 + vib * np.sin(2 * np.pi * vr * t_(d)))
    return osc(f, wave) * env(d, a, curve, hold) * v

_rng = np.random.default_rng(7)
_NOISE = _rng.uniform(-1, 1, 1 << 16)
_METAL = np.tile(np.where(_rng.random(93) > 0.5, 1.0, -1.0), 64)

def noise(f0, f1, d, v=1.0, a=0.002, curve=1.5, hold=0.0, metal=False, step=0):
    """ファミコン風のノイズ。周波数を下げるほど粗くなる"""
    f = sweep(f0, f1, d, step)
    tab = _METAL if metal else _NOISE
    i = (np.cumsum(f / SR) + _rng.integers(0, 1000)).astype(int) % len(tab)
    return tab[i] * env(d, a, curve, hold) * v

def bell(f, d, v=1.0, ratio=3.5, idx=2.0):
    """16bit 機風の FM ベル"""
    t = t_(d)
    mod = np.sin(2 * np.pi * f * ratio * t) * idx * np.exp(-t * 10)
    return np.sin(2 * np.pi * f * t + mod) * env(d, 0.002, 2.5, steps=False) * v

def kick(f0=180, f1=45, d=0.2, v=1.0):
    t = t_(d)
    f = f1 + (f0 - f1) * np.exp(-t / (d * 0.18))
    return np.tanh(1.8 * osc(f, 'sin')) * env(d, 0.001, 1.6, steps=False) * v

def arp(notes, each, last=None, wave='p25', v=1.0, curve=0.8):
    parts = []
    for i, nt in enumerate(notes.split()):
        end = i == len(notes.split()) - 1
        d = last if end and last else each
        f = hz(nt)
        parts.append((i * each, tone(f, f, d if end else d * 1.15, wave, v, curve=1.6 if end else curve, hold=0.1 if end else 0.5, vib=0.006 if end and d > 0.25 else 0, vr=7)))
    return mix(*parts)

def chord(notes, d, wave='p50', v=0.5, rate=0.03):
    """和音を高速アルペジオで鳴らす"""
    fs = np.array([hz(x) for x in notes.split()])
    k = (np.arange(n_(d)) // n_(rate)) % len(fs)
    return osc(fs[k], wave) * env(d, 0.003, 1.4, 0.2) * v

def wobble(x, rate, depth=0.6):
    t = np.arange(len(x)) / SR
    return x * (1 - depth * (0.5 + 0.5 * np.sin(2 * np.pi * rate * t)))

def zapper(d, lo, hi, each=0.02, wave='p12', v=1.0, fall=1.0):
    """音程がでたらめに跳ねる電撃"""
    k = n_(each); cnt = n_(d) // k + 1
    fs = lo * (hi / lo) ** _rng.random(cnt) * np.linspace(1, fall, cnt)
    return osc(np.repeat(fs, k)[:n_(d)], wave) * env(d, 0.002, 1.2, 0.3) * v

def echo(x, delay=0.11, fb=0.3, n=3):
    return mix((0, x), *[(delay * i, x * fb ** i) for i in range(1, n + 1)])

def mix(*parts):
    out = np.zeros(max(int(at * SR) + len(x) for at, x in parts))
    for at, x in parts:
        i = int(at * SR); out[i:i + len(x)] += x
    return out

def filt(x, hp=0, lp=0):
    n = len(x); y = np.concatenate([x, np.zeros(4096)])
    X = np.fft.rfft(y); f = np.fft.rfftfreq(len(y), 1 / SR)
    g = np.ones_like(f)
    if hp: g *= f ** 2 / (f ** 2 + hp ** 2)
    if lp: g *= lp ** 2 / (f ** 2 + lp ** 2)
    return np.fft.irfft(X * g, len(y))[:n]

def crush(x, hold=3, bits=6):
    y = x[(np.arange(len(x)) // hold) * hold]
    q = 2 ** (bits - 1)
    return np.round(y * q) / q

def loud(x):
    y = filt(x, hp=100); win = n_(0.2)
    c = np.concatenate([[0], np.cumsum(y ** 2)])
    if len(y) <= win: return np.sqrt(c[-1] / max(len(y), n_(0.08))) + 1e-9
    return np.sqrt(((c[win:] - c[:-win]) / win).max()) + 1e-9

# ── 音ごとの設計 ──
# chip: 重ねる音の割合（0=元の音だけ、1=チップ音だけ）
# hp: 元の音の低音を削る周波数 / grit: 元の音を粗くする割合 / at: チップ音を遅らせる秒数 / cut: 元の音の長さ

R = {}
def sfx(chip=0.55, hp=120, grit=0.25, at=0.0, cut=None, src_at=0.0):
    def deco(fn):
        R[fn.__name__] = (fn, dict(chip=chip, hp=hp, grit=grit, at=at, cut=cut, src_at=src_at))
        return fn
    return deco

# 工具
@sfx(0.6, hp=180)
def swing(): return mix((0, noise(14000, 2500, 0.2, 1, a=0.02, curve=1, hold=0.2)), (0, tone(1300, 350, 0.16, 'p25', 0.4, a=0.01, curve=1)))

@sfx(0.55, hp=90)
def swingHeavy(): return mix((0, noise(7000, 900, 0.28, 1, a=0.04)), (0, tone(600, 140, 0.24, 'p25', 0.45, a=0.03)), (0.05, kick(140, 50, 0.18, 0.6)))

@sfx(0.6, hp=250, cut=0.14)
def stab(): return mix((0, tone(2200, 900, 0.07, 'p25', 0.8)), (0, noise(16000, 8000, 0.05, 0.6)))

@sfx(0.5, hp=150)
def snip(): return mix((0, tone(900, 1800, 0.05, 'p25', 0.6)), (0.04, noise(12000, 3000, 0.14, 1, metal=True)), (0.04, bell(1560, 0.25, 0.6, 2.76, 3)))

@sfx(0.5, hp=60)
def smash(): return mix((0, kick(220, 45, 0.4, 1.2)), (0, noise(6000, 400, 0.45, 1, step=0.03)), (0, tone(300, 60, 0.2, 'p50', 0.5)))

@sfx(0.55, hp=150)
def spinThrow(): return mix((0, wobble(noise(9000, 3000, 0.5, 1, curve=1), 18, 0.85)), (0, wobble(tone(900, 400, 0.45, 'p25', 0.5, curve=1), 18, 0.85)))

@sfx(0.6, hp=200)
def drill(): return mix((0, tone(300, 900, 0.3, 'p25', 0.8, curve=0.8, hold=0.4, vib=0.12, vr=45)), (0, noise(9000, 14000, 0.3, 0.4, metal=True, curve=0.8, hold=0.4)))

@sfx(0.55, hp=250)
def saw(): return mix((0, tone(1100, 1500, 0.32, 'saw', 0.7, curve=0.8, hold=0.4, vib=0.08, vr=60)), (0, noise(20000, 14000, 0.32, 0.5, metal=True, curve=0.8, hold=0.4)))

@sfx(0.5, hp=90)
def chainsaw(): return mix((0, wobble(tone(130, 190, 0.42, 'saw', 1, curve=0.8, hold=0.5, vib=0.1, vr=30), 25, 0.5)), (0, wobble(noise(5000, 7000, 0.42, 0.6, curve=0.8, hold=0.5), 25, 0.7)), (0, tone(260, 380, 0.4, 'p12', 0.3, hold=0.4)))

@sfx(0.65, hp=150, cut=0.18)
def nailgun(): return mix((0, tone(1800, 300, 0.12, 'p50', 0.8, curve=1, hold=0.2)), (0, noise(14000, 4000, 0.06, 0.7)))

@sfx(0.5, hp=70)
def cannon(): return mix((0, kick(260, 50, 0.3, 1.1)), (0, tone(1200, 90, 0.22, 'p50', 0.7)), (0, noise(10000, 800, 0.3, 0.9, step=0.025)))

@sfx(0.55, hp=400)
def spray(): return mix((0, noise(20000, 12000, 0.4, 0.8, curve=0.8, hold=0.4)), (0.02, arp('E7 B6 G7 E7', 0.06, 0.15, 'tri', 0.5)))

@sfx(0.45, hp=150)
def water(): return mix((0, wobble(noise(5000, 9000, 0.45, 1, curve=0.8, hold=0.5), 22, 0.4)), (0, zapper(0.4, 400, 900, 0.035, 'tri', 0.6)))

@sfx(0.6, hp=150)
def winch(): return mix((0, tone(500, 1600, 0.1, 'p25', 0.8)), *[(0.16 + i * 0.06, tone(700 + i * 90, 500 + i * 90, 0.04, 'p50', 0.7)) for i in range(5)], *[(0.16 + i * 0.06, noise(10000, 6000, 0.03, 0.5)) for i in range(5)])

@sfx(0.55, hp=120)
def flame(): return mix((0, noise(1500, 7000, 0.18, 1, a=0.02, curve=0.5)), (0.15, noise(7000, 1200, 0.35, 0.9)), (0, tone(180, 600, 0.2, 'p25', 0.4, a=0.02, vib=0.1, vr=30)))

@sfx(0.5, hp=70)
def piston(): return mix((0, kick(200, 50, 0.3, 1.1)), (0, tone(120, 900, 0.12, 'p50', 0.7, curve=0.8, step=0.02)), (0.08, noise(12000, 3000, 0.3, 0.8)))

@sfx(0.7, hp=250)
def zap(): return mix((0, zapper(0.18, 900, 3200, 0.015, 'p25', 0.9, 0.5)), (0, noise(16000, 6000, 0.15, 0.5, metal=True)))

@sfx(0.65, hp=100)
def magnet(): return mix((0, tone(150, 700, 0.18, 'p50', 0.7, a=0.02, curve=0.3, vib=0.15, vr=35)), (0.18, tone(1600, 150, 0.3, 'p25', 0.8, vib=0.1, vr=40)), (0.18, kick(180, 50, 0.25, 0.8)))

@sfx(0.7, hp=200)
def deploy(): return mix((0, noise(4000, 1000, 0.1, 0.9)), (0, kick(200, 80, 0.12, 0.8)), (0.1, tone(400, 900, 0.1, 'p25', 0.5, step=0.025)), (0.22, arp('G5 C6', 0.06, 0.14, 'p50', 0.6)))

@sfx(0.65, hp=120)
def laser(): return mix((0, tone(400, 2000, 0.08, 'p25', 0.7, curve=0.3)), (0.07, tone(1400, 1000, 0.55, 'saw', 0.6, curve=1, hold=0.6, vib=0.05, vr=28)), (0.07, tone(350, 250, 0.55, 'p50', 0.5, curve=1, hold=0.6, vib=0.05, vr=28)))

# 戦闘
@sfx(0.65, hp=150, cut=0.16)
def hit(): return mix((0, noise(9000, 1500, 0.14, 1, curve=1, hold=0.2)), (0, tone(640, 130, 0.13, 'p50', 0.9, curve=1, hold=0.2)), (0, kick(240, 70, 0.12, 0.8)))

@sfx(0.65, hp=120, cut=0.4)
def crit(): return mix((0, noise(14000, 1500, 0.25, 1)), (0, tone(1800, 200, 0.22, 'p50', 0.7, step=0.02)), (0, kick(260, 55, 0.25, 1)), (0.03, bell(2093, 0.3, 0.5, 1.41, 3)))

@sfx(0.6, hp=120, cut=0.45)
def kill(): return mix((0, noise(8000, 500, 0.35, 1, step=0.03)), (0, tone(900, 120, 0.25, 'p25', 0.7, step=0.03)), (0.05, arp('C6 G5 E5 C5', 0.035, 0.08, 'p12', 0.35)))

@sfx(0.7, hp=120, cut=0.3)
def hurt(): return mix((0, tone(700, 120, 0.25, 'p50', 1, curve=1, step=0.025)), (0, tone(740, 125, 0.25, 'p25', 0.6, curve=1, step=0.025)), (0, noise(6000, 1000, 0.15, 0.8)))

@sfx(0.5, hp=300, cut=0.3)
def clank(): return mix((0, bell(1320, 0.25, 1, 2.76, 3)), (0, tone(1760, 1700, 0.08, 'p12', 0.4)))

@sfx(0.45, hp=120)
def clang(): return mix((0, bell(660, 0.4, 1, 2.76, 4)), (0, tone(1200, 300, 0.15, 'p50', 0.6)), (0, noise(10000, 2000, 0.15, 0.8)))

@sfx(0.65, hp=200)
def throw(): return mix((0, tone(350, 1100, 0.17, 'tri', 1, a=0.01, curve=1, hold=0.3)), (0, noise(3000, 10000, 0.15, 0.8, a=0.03)))

@sfx(0.5, hp=50, grit=0.35)
def explode(): return mix((0, noise(7000, 250, 0.9, 1, curve=1.6, step=0.04)), (0, kick(180, 40, 0.5, 1.2)), (0, tone(200, 40, 0.4, 'p50', 0.4, step=0.04)))

@sfx(0.65, hp=200)
def shock(): return mix((0, zapper(0.4, 600, 3000, 0.02, 'p25', 1, 0.6)), (0, wobble(noise(18000, 6000, 0.4, 0.7, metal=True), 30, 0.8)))

@sfx(0.7, hp=400)
def freeze(): return mix((0, echo(arp('B6 E7 G7 B7 E7', 0.04, 0.2, 'tri', 1), 0.09, 0.4)), (0, bell(2637, 0.45, 0.6)), (0, noise(20000, 8000, 0.3, 0.6)))

@sfx(0.6, hp=200)
def gas(): return mix((0, noise(10000, 4000, 0.6, 0.8, curve=1, hold=0.2)), *[(0.05 + i * 0.09, tone(250 + 60 * (i % 3), 700 + 80 * (i % 2), 0.08, 'tri', 0.9, curve=0.8)) for i in range(6)])

@sfx(0.6, hp=150)
def trap(): return mix((0, tone(400, 2400, 0.07, 'p25', 0.8, curve=0.6)), (0.06, noise(14000, 4000, 0.15, 0.9, metal=True)), (0.06, bell(1200, 0.2, 0.5, 2.76, 3)))

# 敵とボス
@sfx(0.7, hp=200, cut=0.2)
def enemyShot(): return tone(900, 350, 0.13, 'p25', 1, curve=1.2)

@sfx(0.6, hp=120)
def dash(): return mix((0, tone(150, 700, 0.35, 'saw', 0.7, a=0.02, curve=1, hold=0.3, step=0.03)), (0, noise(1500, 8000, 0.4, 0.9, a=0.03, curve=1, hold=0.2)))

@sfx(0.8, hp=250, cut=0.4)
def bossWarn(): return mix((0, tone(hz('A5'), hz('A5'), 0.1, 'p50', 0.8, curve=0.5, hold=0.6)), (0.13, tone(hz('D6'), hz('D6'), 0.14, 'p50', 0.8, curve=0.8, hold=0.5)))

@sfx(0.65, hp=120)
def bossCharge():
    d = 1.8; t = t_(d)
    f = sweep(110, 880, d)
    f = f * np.where((t * (10 + 20 * t / d)) % 1 < 0.5, 1, 1.5)
    e = (0.25 + 0.75 * (t / d) ** 1.5) * env(d, 0.02, 1, 0.97, steps=False)
    return mix((0, osc(f, 'p25') * e * 0.7), (0, osc(sweep(55, 440, d), 'tri') * e), (0, noise(1000, 12000, d, 0.5, curve=1, hold=0.97) * e))

@sfx(0.55, hp=80)
def bossImpact(): return mix((0, kick(200, 45, 0.35, 1.2)), (0, noise(5000, 400, 0.45, 1, step=0.035)), (0, tone(400, 70, 0.25, 'p50', 0.5, step=0.03)))

@sfx(0.5, hp=45, grit=0.35)
def bossSlam(): return mix((0, kick(200, 35, 0.8, 1.3)), (0, noise(8000, 150, 1.4, 1, curve=1.5, step=0.05)), (0, tone(500, 40, 0.7, 'p50', 0.5, step=0.04)), (0.12, noise(3000, 200, 1.0, 0.6, step=0.05)))

@sfx(0.5, hp=100)
def bossRage(): return mix((0, tone(110, 220, 0.4, 'saw', 0.8, a=0.03, curve=0.3, vib=0.1, vr=22)), (0.35, tone(220, 70, 0.8, 'saw', 0.8, vib=0.12, vr=22)), (0, wobble(tone(660, 660, 0.9, 'p25', 0.35, hold=0.5, vib=0.2, vr=5), 10, 0.5)))

@sfx(0.55, hp=50, grit=0.35)
def bossDown():
    blasts = [(i * 0.16, noise(7000 - i * 600, 400, 0.4, 0.8, step=0.04)) for i in range(5)]
    return mix(*blasts, (0, tone(1200, 60, 1.2, 'p25', 0.5, curve=1, step=0.05)), (0.85, kick(200, 35, 0.9, 1.4)), (0.85, noise(6000, 120, 1.5, 1.2, step=0.05)))

# 探索
@sfx(0.55, hp=150, cut=0.15)
def crateHit(): return mix((0, tone(420, 220, 0.08, 'tri', 1.2)), (0, noise(5000, 2000, 0.05, 0.7)))

@sfx(0.55, hp=120)
def crateBreak(): return mix(*[(i * 0.05, noise(7000 - i * 1200, 1200, 0.15, 1 - i * 0.15)) for i in range(4)], (0, tone(500, 100, 0.18, 'p25', 0.6, step=0.03)))

@sfx(0.45, hp=70, grit=0.35)
def door(): return mix((0, kick(200, 45, 0.4, 1.2)), (0, noise(8000, 400, 0.6, 1, step=0.04)), (0.02, bell(330, 0.6, 0.7, 2.76, 4)))

@sfx(0.6, hp=150)
def chest(): return mix((0, tone(600, 900, 0.04, 'p50', 0.6)), (0.08, tone(300, 600, 0.15, 'p25', 0.5, step=0.03)), (0.22, echo(arp('G5 C6 E6', 0.05, 0.18, 'p25', 0.6))))

@sfx(0.65, hp=120, cut=0.9)
def lift(): return mix((0, kick(160, 60, 0.15, 1)), (0.05, tone(110, 440, 0.7, 'p25', 0.5, a=0.05, curve=0.6, hold=0.6, step=0.05)), (0.05, tone(55, 220, 0.7, 'tri', 0.9, a=0.05, curve=0.6, hold=0.6)), (0.8, bell(hz('E6'), 0.5, 0.8, 2, 1.2)), (0.95, bell(hz('C6'), 0.7, 0.8, 2, 1.2)))

# アイテムと報酬
@sfx(0.9, hp=800, grit=0, cut=0.2)
def coin(): return arp('B5 E6', 0.06, 0.28, 'p50', 1)

@sfx(0.8, hp=400, grit=0, cut=0.25)
def pickup(): return mix((0, arp('D6 G6', 0.055, 0.18, 'p25', 1)), (0, arp('D5 G5', 0.055, 0.18, 'tri', 0.8)))

@sfx(0.6, hp=300, grit=0)
def heal(): return echo(mix((0, arp('E5 G#5 B5 E6 G#6', 0.06, 0.3, 'tri', 1)), (0, arp('E6 G#6 B6', 0.1, 0.25, 'p12', 0.3))), 0.12, 0.35)

@sfx(0.65, hp=200, cut=0.4)
def eat(): return mix((0, noise(12000, 5000, 0.08, 0.8)), (0, tone(500, 1200, 0.05, 'p50', 0.6)), (0.1, tone(300, 600, 0.08, 'tri', 1.2, curve=0.8)), (0.2, tone(350, 750, 0.09, 'tri', 1.2, curve=0.8)))

@sfx(0.8, hp=250, grit=0)
def buff(): return mix((0, arp('C5 E5 G5 C6 E5 G5 C6 E6 G5 C6 E6 G6', 0.035, 0.25, 'p25', 0.9)), (0, tone(200, 1200, 0.45, 'tri', 0.8, curve=0.6, hold=0.5)))

@sfx(0.8, hp=400, grit=0)
def uniqueDrop(): return echo(mix((0, arp('C6 E6 G6 C7', 0.065, 0.4, 'p25', 1)), (0, arp('G5 C6 E6 G6', 0.065, 0.4, 'p12', 0.5)), (0.2, bell(hz('C7'), 0.5, 0.5))), 0.12, 0.35)

@sfx(0.75, hp=300, grit=0)
def legendDrop():
    mel = mix((0, arp('C5 E5 G5', 0.08, 0.08, 'p25', 1)), (0.24, arp('C6', 0.2, 0.2, 'p25', 1)), (0.46, arp('A5 B5', 0.08, 0.08, 'p25', 1)), (0.62, arp('C6', 0.9, 0.9, 'p25', 1)))
    har = mix((0, arp('G4 C5 E5', 0.08, 0.08, 'p50', 0.5)), (0.24, arp('G5', 0.2, 0.2, 'p50', 0.5)), (0.46, arp('F5 G5', 0.08, 0.08, 'p50', 0.5)), (0.62, chord('E5 G5 C6 E6', 0.9, 'p12', 0.6)))
    bass = mix((0, arp('C3', 0.4, 0.4, 'tri', 1.2)), (0.46, arp('G3', 0.15, 0.15, 'tri', 1.2)), (0.62, arp('C3', 0.9, 0.9, 'tri', 1.2)))
    sp = mix(*[(0.62 + i * 0.07, bell(hz(n), 0.4, 0.35)) for i, n in enumerate('C7 E7 G7 C8 G7 C8'.split())])
    return echo(mix((0, mel), (0, har), (0, bass), (0, sp)), 0.14, 0.25, 2)

@sfx(0.7, hp=250, grit=0)
def levelUp(): return echo(mix((0, arp('C5 E5 G5 C6 E6 G6', 0.055, 0.45, 'p25', 1)), (0.275, chord('C5 E5 G5', 0.45, 'p12', 0.5)), (0, arp('C4 G4 C5', 0.11, 0.45, 'tri', 1))), 0.11, 0.3)

@sfx(0.8, hp=1500, grit=0, cut=0.3)
def trade(): return mix((0, noise(14000, 8000, 0.06, 0.6)), (0.05, arp('E6 G6 C7', 0.045, 0.3, 'p50', 0.8)), (0.14, bell(hz('E7'), 0.4, 0.6)))

@sfx(0.8, hp=200, grit=0, cut=1.2)
def gameOver():
    mel = mix((0, arp('G5', 0.22, 0.22, 'p50', 0.9)), (0.24, arp('D#5', 0.22, 0.22, 'p50', 0.9)), (0.48, arp('D5', 0.22, 0.22, 'p50', 0.9)), (0.72, tone(hz('C5'), hz('C5') * 0.94, 1.3, 'p50', 0.9, curve=1.3, hold=0.2, vib=0.012, vr=6)))
    bass = mix((0, arp('C3', 0.7, 0.7, 'tri', 1.2)), (0.72, tone(hz('G#2'), hz('G2'), 1.3, 'tri', 1.2, curve=1.3, hold=0.2)))
    return echo(mix((0, mel), (0, bass), (0.72, chord('C4 D#4 G4', 1.2, 'p12', 0.4, 0.05))), 0.16, 0.25, 2)

# UI
@sfx(0.85, hp=400, grit=0, cut=0.12)
def uiClick(): return arp('A5 D6', 0.035, 0.08, 'p25', 1)

@sfx(0.9, hp=400, grit=0, cut=0.1)
def uiBack(): return arp('D6 G5', 0.04, 0.09, 'p50', 1)

@sfx(0.8, hp=150, grit=0, cut=0.25)
def uiError(): return mix(*[(i * 0.11, mix((0, tone(185, 180, 0.09, 'p50', 0.8, curve=0.4, hold=0.7)), (0, tone(196, 190, 0.09, 'p25', 0.6, curve=0.4, hold=0.7)))) for i in range(2)])

@sfx(0.75, hp=500, cut=0.15)
def equip(): return mix((0, tone(700, 500, 0.04, 'p50', 0.8)), (0.05, tone(1000, 1300, 0.06, 'p25', 0.8)), (0, noise(9000, 5000, 0.03, 0.6)))

@sfx(0.85, hp=500, grit=0, cut=0.06)
def tick(): return tone(hz('B5'), hz('B5'), 0.05, 'p25', 1, curve=1.5)


def load(p):
    r = subprocess.run([FF, '-v', 'error', '-i', str(p), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(float)

def render(name):
    global _rng
    fn, o = R[name]
    _rng = np.random.default_rng(zlib.crc32(name.encode()))
    chip = filt(fn(), hp=40, lp=9000)
    src = load(SRC / f'{name}.mp3')
    if o['cut'] and len(src) > n_(o['cut']):
        src = src[:n_(o['cut'])].copy()
        k = len(src) // 2
        src[-k:] *= np.linspace(1, 0, k)
    src = filt(src, hp=o['hp'])
    src = src / (np.abs(src).max() + 1e-9)
    if o['grit']: src = (1 - o['grit']) * src + o['grit'] * crush(src)
    src = src / loud(src) * (1 - o['chip'])
    chip = chip / loud(chip) * o['chip']
    y = mix((o['src_at'], src), (o['at'], chip))
    y = y / loud(y) * 10 ** (TARGET_DB / 20)
    k = 0.6; ab = np.abs(y); over = ab > k
    y[over] = np.sign(y[over]) * (k + 0.3 * np.tanh((ab[over] - k) / 0.3))
    f = min(len(y), n_(0.01)); y[-f:] *= np.linspace(1, 0, f)
    pcm = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run([FF, '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', str(OUT / f'{name}.mp3')], input=pcm, check=True)
    return f'{name:11} {len(y) / SR:.2f}s'

if __name__ == '__main__':
    names = sys.argv[1:] or list(R)
    missing = {p.stem for p in SRC.glob('*.mp3')} ^ set(R)
    if missing: sys.exit(f'対応が取れていません: {sorted(missing)}')
    for nm in names: print(render(nm))
