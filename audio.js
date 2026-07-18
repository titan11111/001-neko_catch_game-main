/**
 * Web Audio API による効果音・ボーナスBGM
 * （外部音声ファイル不要・iOSはユーザー操作後に unlock）
 */
class NekoSoundManager {
    constructor() {
        this.ctx = null;
        this.ready = false;
        this.seEnabled = true;
        this.bgmEnabled = true;
        this.bgmNodes = null;
        this.bgmMode = 'none'; // 'none' | 'bonus'
        this._bgmTimer = null;
        this.masterGain = null;
        this.seGain = null;
        this.bgmGain = null;
    }

    init() {
        if (this.ready) {
            this.ensureResumed();
            return;
        }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;

        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.seGain = this.ctx.createGain();
        this.seGain.gain.value = 0.9;
        this.seGain.connect(this.masterGain);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.28;
        this.bgmGain.connect(this.masterGain);

        // iOS unlock: 無音バッファを再生
        const buffer = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.ctx.destination);
        src.start(0);

        this.ready = true;
        this.ensureResumed();
    }

    async ensureResumed() {
        if (this.ctx && this.ctx.state === 'suspended') {
            try {
                await this.ctx.resume();
            } catch (_) { /* ignore */ }
        }
    }

    now() {
        return this.ctx ? this.ctx.currentTime : 0;
    }

    // --- 共通ユーティリティ ---

    tone(freq, type, start, dur, vol, dest) {
        if (!this.ctx) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        o.connect(g);
        g.connect(dest || this.seGain);
        o.start(start);
        o.stop(start + dur + 0.02);
    }

    noiseBuffer(seconds) {
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        return buf;
    }

    playNoise({ duration, vol, filterType, freq, q, dest }) {
        if (!this.ctx) return;
        const t = this.now();
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer(duration + 0.05);
        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType || 'lowpass';
        filter.frequency.value = freq || 800;
        if (q) filter.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        src.connect(filter);
        filter.connect(g);
        g.connect(dest || this.seGain);
        src.start(t);
        src.stop(t + duration + 0.02);
    }

    // --- 効果音 ---

    play(name) {
        if (!this.seEnabled) return;
        if (!this.ready) this.init();
        if (!this.ready) return;

        const fn = {
            dog: () => this.seDog(),
            rain: () => this.seRain(),
            thunder: () => this.seThunder(),
            bomb: () => this.seBomb(),
            ice: () => this.seIce(),
            bonusStart: () => this.seBonusFanfare(),
            bonusEnd: () => this.seBonusEnd(),
            click: () => this.seClick(),
            gameOver: () => this.seGameOverWhistle(),
            shot: () => this.seShot(),
            bounce: () => this.seBounce()
        }[name];
        if (!fn) return;

        // iOS: suspended のままスケジュールすると無音になるので resume 後に鳴らす
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().then(() => fn()).catch(() => fn());
            return;
        }
        fn();
    }

    /** ボタン押下の「ダカン」打感 */
    seClick() {
        const t = this.now();
        this.tone(180, 'triangle', t, 0.045, 0.28);
        this.tone(95, 'square', t, 0.035, 0.12);
        this.playNoise({ duration: 0.04, vol: 0.1, filterType: 'lowpass', freq: 700 });
    }

    /** ゲーム終了の汽笛「ピーピー」 */
    seGameOverWhistle() {
        const t = this.now();
        // 1発目：高めの長いピー
        this._whistleNote(880, t, 0.42, 0.32);
        this._whistleNote(932, t + 0.05, 0.35, 0.12);
        // 2発目：少し下がってピー
        this._whistleNote(740, t + 0.5, 0.48, 0.3);
        this._whistleNote(784, t + 0.55, 0.4, 0.1);
        // 余韻の低い汽笛感
        this.tone(220, 'sine', t + 0.95, 0.35, 0.08);
    }

    _whistleNote(freq, start, dur, vol) {
        if (!this.ctx) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const f = this.ctx.createBiquadFilter();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq, start);
        o.frequency.linearRampToValueAtTime(freq * 0.97, start + dur);
        f.type = 'bandpass';
        f.frequency.value = freq;
        f.Q.value = 6;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), start + 0.04);
        g.gain.setValueAtTime(vol * 0.85, start + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        o.connect(f);
        f.connect(g);
        g.connect(this.seGain);
        o.start(start);
        o.stop(start + dur + 0.03);
    }

    /** 犬: 低く短い吠え声っぽいトーン */
    seDog() {
        const t = this.now();
        this.tone(180, 'sawtooth', t, 0.08, 0.35);
        this.tone(140, 'square', t + 0.06, 0.12, 0.28);
        this.tone(110, 'sawtooth', t + 0.14, 0.1, 0.22);
        this.playNoise({ duration: 0.08, vol: 0.12, filterType: 'bandpass', freq: 400, q: 2 });
    }

    /** 大雨の雲: ざらついた雨ノイズ */
    seRain() {
        this.playNoise({ duration: 0.55, vol: 0.22, filterType: 'highpass', freq: 1200, q: 0.7 });
        this.playNoise({ duration: 0.7, vol: 0.12, filterType: 'bandpass', freq: 2500, q: 0.5 });
        const t = this.now();
        this.tone(80, 'sine', t, 0.4, 0.08);
    }

    /** ショット発射 */
    seShot() {
        const t = this.now();
        this.tone(880, 'square', t, 0.05, 0.18);
        this.tone(1320, 'square', t + 0.03, 0.06, 0.12);
        this.playNoise({ duration: 0.05, vol: 0.12, filterType: 'highpass', freq: 1500 });
    }

    /** 猫バウンド「ポーン」 */
    seBounce() {
        const t = this.now();
        this.tone(520, 'triangle', t, 0.08, 0.22);
        this.tone(780, 'sine', t + 0.05, 0.12, 0.18);
        this.tone(1040, 'sine', t + 0.1, 0.1, 0.1);
    }

    /** 雷: クラック＋ゴロゴロ（master直結で確実に鳴らす） */
    seThunder() {
        if (!this.ctx || !this.masterGain) return;
        const t = this.now();
        const dest = this.masterGain; // seGain経由だと小さく聞こえる端末があるので直結

        // 鋭いクラック
        this.playNoise({ duration: 0.14, vol: 0.95, filterType: 'highpass', freq: 1600, dest });
        this.playNoise({ duration: 0.2, vol: 0.7, filterType: 'bandpass', freq: 700, q: 0.8, dest });
        // 低音のゴロゴロ
        this.playNoise({ duration: 1.2, vol: 0.9, filterType: 'lowpass', freq: 140, dest });
        this.playNoise({ duration: 1.0, vol: 0.55, filterType: 'lowpass', freq: 70, dest });

        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(120, t);
        o.frequency.exponentialRampToValueAtTime(30, t + 1.0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.8, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.connect(g);
        g.connect(dest);
        o.start(t);
        o.stop(t + 1.15);

        // 二段雷
        const t2 = t + 0.32;
        this.playNoise({ duration: 0.12, vol: 0.65, filterType: 'highpass', freq: 2000, dest });
        const o2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(80, t2);
        o2.frequency.exponentialRampToValueAtTime(28, t2 + 0.55);
        g2.gain.setValueAtTime(0.0001, t2);
        g2.gain.exponentialRampToValueAtTime(0.55, t2 + 0.02);
        g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.6);
        o2.connect(g2);
        g2.connect(dest);
        o2.start(t2);
        o2.stop(t2 + 0.65);
    }

    /** 爆弾: 爆発音 */
    seBomb() {
        const t = this.now();
        this.playNoise({ duration: 0.35, vol: 0.55, filterType: 'lowpass', freq: 600 });
        this.playNoise({ duration: 0.15, vol: 0.35, filterType: 'highpass', freq: 1500 });
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(220, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g);
        g.connect(this.seGain);
        o.start(t);
        o.stop(t + 0.4);
    }

    /** 氷: キラキラした高音 */
    seIce() {
        const t = this.now();
        [1046, 1318, 1568, 2093].forEach((f, i) => {
            this.tone(f, 'sine', t + i * 0.04, 0.18, 0.16);
            this.tone(f * 2, 'triangle', t + i * 0.04, 0.12, 0.06);
        });
    }

    seBonusFanfare() {
        const t = this.now();
        const notes = [523, 659, 784, 1046];
        notes.forEach((f, i) => this.tone(f, 'square', t + i * 0.08, 0.12, 0.2));
    }

    seBonusEnd() {
        const t = this.now();
        [784, 659, 523, 392].forEach((f, i) => this.tone(f, 'square', t + i * 0.07, 0.1, 0.16));
    }

    // --- ファミコン風ボーナスBGM ---

    startBonusBgm() {
        if (!this.ready || !this.bgmEnabled) return;
        this.ensureResumed();
        if (this.bgmMode === 'bonus') return;
        this.stopBgm();
        this.bgmMode = 'bonus';
        this._startSquareLoop();
    }

    stopBgm() {
        if (this._bgmTimer) {
            clearTimeout(this._bgmTimer);
            this._bgmTimer = null;
        }
        if (this.bgmNodes) {
            this.bgmNodes.forEach(n => {
                try { n.stop(); } catch (_) { /* already stopped */ }
                try { n.disconnect(); } catch (_) { /* ignore */ }
            });
            this.bgmNodes = null;
        }
        this.bgmMode = 'none';
    }

    /**
     * 8bit風スクエア波ループ（明るいボーナス曲）
     * メロディ + ベースを短いパターンで繰り返し
     */
    _startSquareLoop() {
        if (!this.ctx) return;

        // Cメジャースケールっぽい明るいフレーズ（16分音符風）
        const melody = [
            523, 659, 784, 659, 880, 784, 659, 523,
            587, 698, 880, 698, 988, 880, 698, 587,
            523, 659, 784, 1046, 880, 784, 659, 523,
            392, 523, 659, 784, 659, 523, 392, 523
        ];
        const bass = [
            131, 131, 196, 196, 165, 165, 196, 196,
            147, 147, 220, 220, 175, 175, 220, 220,
            131, 131, 196, 196, 165, 165, 196, 196,
            98, 98, 131, 131, 147, 147, 131, 131
        ];

        const step = 0.12; // 1音の長さ
        const loopLen = melody.length * step;
        const nodes = [];

        const scheduleCycle = (cycleStart) => {
            if (this.bgmMode !== 'bonus') return;

            melody.forEach((freq, i) => {
                const start = cycleStart + i * step;
                const o = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                o.type = 'square';
                o.frequency.value = freq;
                g.gain.setValueAtTime(0.0001, start);
                g.gain.exponentialRampToValueAtTime(0.14, start + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, start + step * 0.9);
                o.connect(g);
                g.connect(this.bgmGain);
                o.start(start);
                o.stop(start + step);
                nodes.push(o);
            });

            bass.forEach((freq, i) => {
                const start = cycleStart + i * step;
                const o = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                o.type = 'triangle';
                o.frequency.value = freq;
                g.gain.setValueAtTime(0.0001, start);
                g.gain.exponentialRampToValueAtTime(0.1, start + 0.01);
                g.gain.exponentialRampToValueAtTime(0.0001, start + step * 0.95);
                o.connect(g);
                g.connect(this.bgmGain);
                o.start(start);
                o.stop(start + step);
                nodes.push(o);
            });
        };

        // 最初の数ループをスケジュールし、タイマーで延長
        const t0 = this.now() + 0.05;
        for (let c = 0; c < 3; c++) scheduleCycle(t0 + c * loopLen);

        const extend = () => {
            if (this.bgmMode !== 'bonus') return;
            const next = this.now() + loopLen;
            scheduleCycle(next);
            scheduleCycle(next + loopLen);
            this._bgmTimer = setTimeout(extend, loopLen * 1000 * 0.9);
        };
        this._bgmTimer = setTimeout(extend, loopLen * 1000 * 1.8);
        this.bgmNodes = nodes;
    }

    pauseAll() {
        this.stopBgm();
        if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
        }
    }

    resumeAll(wantBonusBgm) {
        this.ensureResumed();
        if (wantBonusBgm) this.startBonusBgm();
    }
}

window.NekoSoundManager = NekoSoundManager;
