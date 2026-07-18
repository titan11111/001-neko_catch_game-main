class CatCatchGame {
    constructor() {
        // DOM要素の取得
        this.gameArea = document.getElementById('gameArea');
        this.basket = document.getElementById('basket');
        this.scoreElement = document.getElementById('score');
        this.livesElement = document.getElementById('lives');
        this.timeElement = document.getElementById('time');
        this.startBtn = document.getElementById('startBtn');
        this.shotBtn = document.getElementById('shotBtn');
        this.hudPauseBtn = document.getElementById('hudPauseBtn');
        this.resumeBtn = document.getElementById('resumeBtn');
        this.titleBtn = document.getElementById('titleBtn');
        this.gameOverDiv = document.getElementById('gameOver');
        this.finalScoreElement = document.getElementById('finalScore');
        this.finalComboElement = document.getElementById('finalCombo');
        this.finalPlaceElement = document.getElementById('finalPlace');
        this.highScoreMsgElement = document.getElementById('highScoreMsg');
        this.restartBtn = document.getElementById('restartBtn');
        this.comboDisplay = document.getElementById('comboDisplay');
        this.banner = document.getElementById('banner');
        this.startOverlay = document.getElementById('startOverlay');
        this.pauseOverlay = document.getElementById('pauseOverlay');
        this.countdownEl = document.getElementById('countdown');
        this.placeTag = document.getElementById('placeTag');
        this.rainLayer = document.getElementById('rainLayer');
        this.sceneryA = document.getElementById('sceneryA');
        this.sceneryB = document.getElementById('sceneryB');
        this.gameOverCats = document.getElementById('gameOverCats');
        this.padLeft = document.getElementById('padLeft');
        this.padRight = document.getElementById('padRight');
        this.padA = document.getElementById('padA');
        this.activeScenery = this.sceneryA;
        this.currentStage = 1;
        this.stageTransitioning = false;
        this.GOLDEN_CAT_SRC = 'images/golden-maneki.png';
        this.NORMAL_CAT_SRC = 'images/kina.png';

        // 音声（猫は既存MP3、危険物SE・ボーナスBGMは Web Audio）
        this.catSounds = [];
        ['catSound1', 'catSound2', 'catSound3', 'catSound4'].forEach(id => {
            const sound = document.getElementById(id);
            if (sound) {
                sound.volume = 0.8;
                this.catSounds.push(sound);
            }
        });
        this.sfx = new NekoSoundManager();

        // ゲームの状態変数
        this.score = 0;
        this.lives = 3;
        this.maxLives = 5;
        this.time = 60;
        this.gameRunning = false;
        this.paused = false;
        this.fallingItems = [];
        this.shots = [];
        this.shotCooldown = 0;
        this.basketPosition = 50;
        this.goldenCatCombo = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.level = 1;
        this.speedBoost = false;
        this.speedBoostTime = 0;
        this.slowMotion = false;
        this.slowMotionTime = 0;
        this.rainEffect = false;
        this.rainEffectTime = 0;
        this.itemCreateCount = 0;
        this.countingDown = false;

        // ボーナスステージ（コンボ15以上で15秒・魚のみ）
        this.bonusActive = false;
        this.bonusTimeLeft = 0;
        this.bonusReady = true; // コンボが一度15未満になってから再突入可
        this.fishEmojis = ['🐟', '🐠', '🐡', '🦈', '🐙', '🦐', '🦀', '🐬', '🎣', '🍣'];

        // 場面ごとの風景（数値の「面」ではなく場所の風景）
        this.stageClasses = ['stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5'];
        this.stageNames = [
            '陽だまりの庭',
            '海辺の桟橋',
            '夕暮れの街角',
            '月夜の路地',
            '桜の丘'
        ];

        // ハイスコア（localStorage）
        this.highScore = this.loadHighScore();

        // 十字キー押しっぱなし移動
        this.padDir = 0; // -1 / 0 / 1
        this.padMoveTimer = null;

        // インターバルID
        this.gameInterval = null;
        this.timeInterval = null;
        this.itemInterval = null;

        this.init();
    }

    init() {
        this.bindEvents();
        this.bindPadControls();
        this.buildRain();
        this.preloadCatImages();
        this.setStageBackground(1, true);
        this.updateDisplay();
        this.updateBasketPosition();
    }

    /** 金猫・通常猫を事前読込（表示欠け防止） */
    preloadCatImages() {
        [this.NORMAL_CAT_SRC, this.GOLDEN_CAT_SRC].forEach(src => {
            const img = new Image();
            img.src = src;
        });
    }

    bindEvents() {
        const unlockAudio = () => {
            this.sfx.init();
            if (this.catSounds.length > 0) {
                this.catSounds[0].play().then(() => {
                    this.catSounds[0].pause();
                    this.catSounds[0].currentTime = 0;
                }).catch(() => {});
            }
        };

        const pressFeel = (el) => {
            if (!el) return;
            el.classList.add('pressed');
            this.sfx.play('click');
            if (navigator.vibrate) navigator.vibrate(14);
            setTimeout(() => el.classList.remove('pressed'), 90);
        };

        this.startBtn.addEventListener('click', () => {
            unlockAudio();
            pressFeel(this.startBtn);
            this.startGame();
        });
        if (this.hudPauseBtn) {
            this.hudPauseBtn.addEventListener('pointerdown', e => {
                e.preventDefault();
                e.stopPropagation();
                unlockAudio();
                pressFeel(this.hudPauseBtn);
                this.togglePause();
            });
        }
        if (this.shotBtn) {
            this.shotBtn.addEventListener('pointerdown', e => {
                e.preventDefault();
                unlockAudio();
                pressFeel(this.shotBtn);
                this.fireShot();
            });
        }
        this.resumeBtn.addEventListener('click', () => {
            pressFeel(this.resumeBtn);
            this.resumeGame();
        });
        this.titleBtn.addEventListener('click', () => {
            pressFeel(this.titleBtn);
            this.resetGame();
        });
        this.restartBtn.addEventListener('click', () => {
            unlockAudio();
            pressFeel(this.restartBtn);
            this.resetGame();
            this.startGame();
        });
        this.padA.addEventListener('pointerdown', e => {
            e.preventDefault();
            unlockAudio();
            pressFeel(this.padA);
            if (this.startOverlay.style.display !== 'none' && !this.gameRunning) {
                this.startGame();
            } else if (this.paused) {
                this.resumeGame();
            } else if (this.gameOverDiv.style.display !== 'none') {
                this.resetGame();
                this.startGame();
            }
        });

        this.gameArea.addEventListener('mousemove', e => this.moveBasket(e));

        this.gameArea.addEventListener('touchmove', e => {
            if (e.target.closest('.overlay, .fc-pad, .hud, button')) return;
            e.preventDefault();
            if (e.touches[0]) this.moveBasket(e.touches[0]);
        }, { passive: false });

        this.gameArea.addEventListener('touchstart', e => {
            if (e.target.closest('button, .overlay, .hud')) return;
            e.preventDefault();
            if (e.touches[0]) this.moveBasket(e.touches[0]);
        }, { passive: false });

        document.addEventListener('keydown', e => {
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                this.setPadDir(-1);
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                this.setPadDir(1);
            } else if (e.key === 'z' || e.key === 'Z' || e.key === 'x' || e.key === 'X') {
                e.preventDefault();
                this.fireShot();
            } else if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
                e.preventDefault();
                this.togglePause();
            }
        });
        document.addEventListener('keyup', e => {
            if (e.key === 'ArrowLeft' && this.padDir === -1) this.setPadDir(0);
            if (e.key === 'ArrowRight' && this.padDir === 1) this.setPadDir(0);
        });

        // iOS: ダブルタップズーム・テキスト選択・長押しメニュー防止
        let lastTap = 0;
        document.addEventListener('touchstart', e => {
            const now = Date.now();
            if (now - lastTap <= 300) e.preventDefault();
            lastTap = now;
        }, { passive: false });

        let lastTouchEnd = 0;
        document.addEventListener('touchend', e => {
            const now = Date.now();
            if (now - lastTouchEnd <= 300) e.preventDefault();
            lastTouchEnd = now;
        }, { passive: false });

        document.addEventListener('dblclick', e => e.preventDefault());
        document.addEventListener('contextmenu', e => e.preventDefault());
        document.addEventListener('selectstart', e => e.preventDefault());
        document.addEventListener('dragstart', e => e.preventDefault());

        document.addEventListener('touchmove', e => {
            if (!e.target.closest('.fc-pad') && !this.gameArea.contains(e.target)) {
                e.preventDefault();
            }
        }, { passive: false });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.gameRunning && !this.paused) {
                this.pauseGame();
            } else if (!document.hidden) {
                this.sfx.ensureResumed();
                if (this.bonusActive && this.gameRunning && !this.paused) {
                    this.sfx.startBonusBgm();
                }
            }
        });
    }

    bindPadControls() {
        const bindHold = (el, dir) => {
            if (!el) return;
            const start = e => {
                e.preventDefault();
                try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
                el.classList.add('pressed');
                this.sfx.init();
                this.sfx.play('click');
                this.setPadDir(dir);
                if (navigator.vibrate) navigator.vibrate(12);
            };
            const end = e => {
                e.preventDefault();
                el.classList.remove('pressed');
                if (this.padDir === dir) this.setPadDir(0);
            };
            el.addEventListener('pointerdown', start);
            el.addEventListener('pointerup', end);
            el.addEventListener('pointercancel', end);
            el.addEventListener('lostpointercapture', end);
        };
        bindHold(this.padLeft, -1);
        bindHold(this.padRight, 1);
    }

    setPadDir(dir) {
        this.padDir = dir;
        if (dir === 0) {
            if (this.padMoveTimer) {
                clearInterval(this.padMoveTimer);
                this.padMoveTimer = null;
            }
            return;
        }
        this.nudgeBasket(dir);
        if (this.padMoveTimer) clearInterval(this.padMoveTimer);
        this.padMoveTimer = setInterval(() => this.nudgeBasket(dir), 40);
    }

    nudgeBasket(dir) {
        if (!this.gameRunning || this.paused) return;
        this.basketPosition = Math.max(5, Math.min(95, this.basketPosition + dir * 3.2));
        this.updateBasketPosition();
    }

    startGame() {
        if (this.gameRunning && !this.paused) return;
        if (this.countingDown) return;

        this.startOverlay.style.display = 'none';
        this.gameOverDiv.style.display = 'none';
        this.clearGameOverCats();

        // 3・2・1のカウントダウン後に開始
        this.runCountdown(() => {
            this.gameRunning = true;
            this.paused = false;
            this.setStageBackground(this.level, true);
            this.startLoops();
        });
    }

    /**
     * 風景をクロスフェードで切替（二重レイヤー）
     * @param {number} level
     * @param {boolean} [instant] 初回・リセット時は即時
     */
    setStageBackground(level, instant) {
        const stage = Math.min(this.stageNames.length, Math.max(1, level));
        if (!this.sceneryA || !this.sceneryB) return;

        if (stage === this.currentStage && this.activeScenery.classList.contains(`stage-${stage}`)) {
            if (this.placeTag) this.placeTag.textContent = this.stageNames[stage - 1];
            return;
        }

        const nextLayer = this.activeScenery === this.sceneryA ? this.sceneryB : this.sceneryA;
        nextLayer.classList.remove(...this.stageClasses, 'is-active');
        nextLayer.classList.add(`stage-${stage}`);

        const applyPlaceName = () => {
            if (!this.placeTag) return;
            this.placeTag.textContent = this.stageNames[stage - 1];
            this.placeTag.classList.remove('is-swapping');
        };

        if (instant) {
            this.sceneryA.classList.remove(...this.stageClasses, 'is-active');
            this.sceneryB.classList.remove(...this.stageClasses, 'is-active');
            nextLayer.classList.add(`stage-${stage}`, 'is-active');
            this.activeScenery = nextLayer;
            this.currentStage = stage;
            applyPlaceName();
            return;
        }

        if (this.stageTransitioning) {
            // 連打切替時は即反映して破綻を防ぐ
            this.activeScenery.classList.remove('is-active');
            nextLayer.classList.add('is-active');
            this.activeScenery = nextLayer;
            this.currentStage = stage;
            applyPlaceName();
            return;
        }

        this.stageTransitioning = true;
        if (this.placeTag) this.placeTag.classList.add('is-swapping');

        // 次レイヤーを背面で準備→フェードイン、現レイヤーをフェードアウト
        requestAnimationFrame(() => {
            nextLayer.classList.add('is-active');
            this.activeScenery.classList.remove('is-active');
            const prev = this.activeScenery;
            this.activeScenery = nextLayer;
            this.currentStage = stage;

            setTimeout(() => {
                applyPlaceName();
                prev.classList.remove(...this.stageClasses);
                this.stageTransitioning = false;
            }, 420);
        });
    }

    placeNameForLevel(level) {
        const stage = Math.min(this.stageNames.length, Math.max(1, level));
        return this.stageNames[stage - 1];
    }

    /** 右斜め上起点→右・左・真下へ扇状に降る雨 */
    buildRain() {
        if (!this.rainLayer) return;
        this.rainLayer.replaceChildren();
        const count = 56;
        for (let i = 0; i < count; i++) {
            const drop = document.createElement('div');
            drop.className = 'rain-drop';
            // 発生点は右上コーナー付近に集中
            const startX = 55 + Math.random() * 50;
            const startY = -18 - Math.random() * 22;
            const delay = Math.random() * 1.8;
            const dur = 0.7 + Math.random() * 1.0;
            // 扇状: 左寄り / 真下 / 右寄り の3方向にばらす
            const lane = i % 3;
            let drift;
            let rot;
            if (lane === 0) {
                drift = -55 - Math.random() * 35; // 左下へ
                rot = 32 + Math.random() * 16;
            } else if (lane === 1) {
                drift = -8 + (Math.random() - 0.5) * 16; // ほぼ真下
                rot = 18 + Math.random() * 10;
            } else {
                drift = 18 + Math.random() * 40; // 右下へ
                rot = 8 + Math.random() * 14;
            }
            drop.style.left = `${startX}%`;
            drop.style.top = `${startY}%`;
            drop.style.animationDelay = `${delay}s`;
            drop.style.animationDuration = `${dur}s`;
            drop.style.setProperty('--rain-drift', `${drift}vw`);
            drop.style.setProperty('--rain-rot', `${rot}deg`);
            this.rainLayer.appendChild(drop);
        }
    }

    runCountdown(onDone) {
        this.countingDown = true;
        this.countdownEl.style.display = 'flex';
        let n = 3;
        const showCount = (text) => {
            this.countdownEl.replaceChildren();
            const span = document.createElement('span');
            span.textContent = text;
            this.countdownEl.appendChild(span);
        };
        const tick = () => {
            if (n > 0) {
                showCount(String(n));
                n--;
                setTimeout(tick, 800);
            } else {
                showCount('START!');
                setTimeout(() => {
                    this.countdownEl.style.display = 'none';
                    this.countdownEl.replaceChildren();
                    this.countingDown = false;
                    onDone();
                }, 600);
            }
        };
        tick();
    }

    startLoops() {
        this.clearIntervals();
        this.gameInterval = setInterval(() => this.gameLoop(), 50);
        this.timeInterval = setInterval(() => this.updateTime(), 1000);
        this.itemInterval = setInterval(() => this.createFallingItem(), this.getSpawnInterval());
    }

    getSpawnInterval() {
        // レベルが上がるほど出現間隔が短くなる（最短500ms）
        return Math.max(500, 1200 - (this.level - 1) * 90);
    }

    restartSpawnLoop() {
        if (this.itemInterval) clearInterval(this.itemInterval);
        this.itemInterval = setInterval(() => this.createFallingItem(), this.getSpawnInterval());
    }

    pauseGame() {
        if (!this.gameRunning || this.paused) return;
        this.paused = true;
        this.setPadDir(0);
        this.pauseOverlay.style.display = 'flex';
        this.clearIntervals();
        this.sfx.stopBgm();
    }

    resumeGame() {
        if (!this.gameRunning || !this.paused) return;
        this.paused = false;
        this.pauseOverlay.style.display = 'none';
        this.startLoops();
        this.sfx.ensureResumed();
        if (this.bonusActive) this.sfx.startBonusBgm();
    }

    togglePause() {
        if (!this.gameRunning) return;
        if (this.paused) {
            this.resumeGame();
        } else {
            this.pauseGame();
        }
    }

    resetGame() {
        this.clearIntervals();
        this.gameRunning = false;
        this.paused = false;
        this.countingDown = false;
        this.score = 0;
        this.lives = 3;
        this.time = 60;
        this.basketPosition = 50;
        this.goldenCatCombo = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.level = 1;
        this.speedBoost = false;
        this.speedBoostTime = 0;
        this.slowMotion = false;
        this.slowMotionTime = 0;
        this.rainEffect = false;
        this.rainEffectTime = 0;
        this.itemCreateCount = 0;
        this.fallingItems = [];
        this.clearShots();
        this.shotCooldown = 0;
        this.bonusReady = true;
        this.setPadDir(0);
        this.endBonusStage(true);

        const items = this.gameArea.querySelectorAll('.falling-item');
        items.forEach(item => item.remove());

        const effects = this.gameArea.querySelectorAll('.effect');
        effects.forEach(effect => effect.remove());

        this.setStageBackground(1, true);

        this.updateDisplay();
        this.updateComboDisplay();
        this.updateBasketPosition();
        this.clearGameOverCats();
        this.gameOverDiv.style.display = 'none';
        this.pauseOverlay.style.display = 'none';
        this.countdownEl.style.display = 'none';
        this.startOverlay.style.display = 'flex';

        document.body.classList.remove('speed-boost');
        document.body.classList.remove('slow-motion');
        document.body.classList.remove('rain-effect');
        document.body.classList.remove('bonus-stage');
    }

    clearIntervals() {
        if (this.gameInterval) {
            clearInterval(this.gameInterval);
            this.gameInterval = null;
        }
        if (this.timeInterval) {
            clearInterval(this.timeInterval);
            this.timeInterval = null;
        }
        if (this.itemInterval) {
            clearInterval(this.itemInterval);
            this.itemInterval = null;
        }
    }

    createFallingItem() {
        if (!this.gameRunning || this.paused) return;

        this.itemCreateCount++;
        const type = this.pickItemType();
        const fishEmoji = type === 'fish'
            ? this.fishEmojis[Math.floor(Math.random() * this.fishEmojis.length)]
            : null;

        const item = {
            type: type,
            x: Math.random() * 90 + 5,
            y: -10,
            speed: this.getItemSpeed(type),
            vy: null,          // バウンド中の縦速度（% / tick）
            doubled: false,    // ショット後の2倍フラグ
            bouncing: false,
            element: this.createElement(type, fishEmoji)
        };

        item.element.style.left = `${item.x}%`;
        item.element.style.top = `${item.y}%`;
        this.gameArea.appendChild(item.element);
        this.fallingItems.push(item);
    }

    pickItemType() {
        // ボーナス中は魚のみ
        if (this.bonusActive) return 'fish';

        // レベルが上がるほど危険物の比率が増える（攻略性のある重み付け抽選）
        const lv = this.level;
        const weights = {
            cat: Math.max(30, 60 - lv * 3),
            golden_cat: 5 + Math.min(6, lv),
            bomb: 8 + lv * 2.5,
            dog: 5 + lv * 1.8,
            ice: 4 + lv,
            rain: 4 + lv,
            speed: 6,
            heart: this.lives < this.maxLives ? 3 : 0
        };

        const total = Object.values(weights).reduce((a, b) => a + b, 0);
        let r = Math.random() * total;
        for (const [type, w] of Object.entries(weights)) {
            r -= w;
            if (r <= 0) return type;
        }
        return 'cat';
    }

    getItemSpeed(type) {
        // 基本速度はレベルとともに上昇
        let baseSpeed = 1 + (this.level - 1) * 0.12;

        if (this.speedBoost) baseSpeed *= 1.5;
        if (this.slowMotion) baseSpeed *= 0.5;
        if (this.bonusActive) baseSpeed *= 1.5;

        const speeds = {
            'cat': 2 * baseSpeed,
            'golden_cat': 1.5 * baseSpeed,
            'bomb': 2.5 * baseSpeed,
            'speed': 1.8 * baseSpeed,
            'dog': 2.2 * baseSpeed,
            'ice': 1.8 * baseSpeed,
            'rain': 2 * baseSpeed,
            'heart': 1.6 * baseSpeed,
            'fish': 2.2 * baseSpeed
        };
        return speeds[type] || 2 * baseSpeed;
    }

    createElement(type, fishEmoji) {
        const element = document.createElement('div');
        element.className = `falling-item ${type}`;

        if (type === 'cat') {
            const img = document.createElement('img');
            img.src = this.NORMAL_CAT_SRC;
            img.alt = '猫';
            img.width = 60;
            img.height = 60;
            img.decoding = 'async';
            img.style.objectFit = 'contain';
            element.appendChild(img);
        } else if (type === 'golden_cat') {
            const img = document.createElement('img');
            img.src = this.GOLDEN_CAT_SRC;
            img.alt = '金の招き猫';
            img.width = 56;
            img.height = 56;
            img.decoding = 'async';
            img.style.objectFit = 'contain';
            // SVG残骸や読込失敗時のフォールバック
            img.onerror = () => {
                if (img.dataset.fallbackTried) return;
                img.dataset.fallbackTried = '1';
                img.src = 'kinkinimage.png';
            };
            element.appendChild(img);
            element.style.filter = 'drop-shadow(0 0 10px gold)';
            element.style.animation = 'goldGlow 1s infinite alternate';
        } else {
            const emojis = {
                'bomb': '💣',
                'speed': '⚡',
                'dog': '🐶',
                'ice': '🧊',
                'rain': '🌧️',
                'heart': '❤️',
                'fish': fishEmoji || '🐟'
            };
            const span = document.createElement('span');
            span.style.fontSize = '40px';
            span.textContent = emojis[type] || '🐱';
            element.appendChild(span);
        }

        if (type === 'fish') {
            element.style.filter = 'drop-shadow(0 0 8px #4fc3f7)';
        }

        return element;
    }

    gameLoop() {
        if (!this.gameRunning || this.paused) return;

        if (this.shotCooldown > 0) this.shotCooldown--;

        if (this.speedBoost) {
            this.speedBoostTime--;
            if (this.speedBoostTime <= 0) {
                this.speedBoost = false;
                document.body.classList.remove('speed-boost');
            }
        }

        if (this.slowMotion) {
            this.slowMotionTime--;
            if (this.slowMotionTime <= 0) {
                this.slowMotion = false;
                document.body.classList.remove('slow-motion');
            }
        }

        if (this.rainEffect) {
            this.rainEffectTime--;
            if (this.rainEffectTime <= 0) {
                this.rainEffect = false;
                document.body.classList.remove('rain-effect');
            }
        }

        this.updateShots();

        for (let i = this.fallingItems.length - 1; i >= 0; i--) {
            const item = this.fallingItems[i];

            if (item.vy !== null && item.vy !== undefined) {
                // バウンド軌道
                const prevVy = item.vy;
                item.y += item.vy;
                item.vy += 0.38; // 重力
                // 頂点（上昇→下降に転じた瞬間）で色反転＆2倍化
                if (item.bouncing && prevVy < 0 && item.vy >= 0 && !item.doubled) {
                    this.markCatDoubled(item);
                }
                if (item.vy >= item.speed) {
                    item.vy = null;
                    item.bouncing = false;
                    item.element.classList.remove('is-bouncing');
                }
            } else {
                item.y += item.speed;
            }

            item.element.style.top = `${item.y}%`;
            item.element.style.left = `${item.x}%`;

            if (this.checkCollision(item)) {
                this.handleItemCatch(item);
                this.removeItem(i);
            } else if (item.y > 100) {
                if (item.type === 'cat' || item.type === 'golden_cat') {
                    this.lives--;
                    this.breakCombo();
                    this.updateDisplay();
                    this.showEffect('💔', item.x, 90);

                    if (this.lives <= 0) {
                        this.endGame();
                    }
                } else if (item.type === 'fish') {
                    this.breakCombo();
                }
                this.removeItem(i);
            } else if (item.y < -25) {
                // バウンドしすぎた場合は画面内へ戻す
                item.y = -10;
                item.vy = Math.max(item.vy || 0, 0.5);
            }
        }
    }

    fireShot() {
        if (!this.gameRunning || this.paused || this.countingDown) return;
        if (this.shotCooldown > 0) return;
        if (this.shots.length >= 3) return;

        this.shotCooldown = 6; // 約300ms
        const el = document.createElement('div');
        el.className = 'shot';
        const shot = {
            x: this.basketPosition,
            y: 88,
            speed: 4.2,
            element: el
        };
        el.style.left = `${shot.x}%`;
        el.style.top = `${shot.y}%`;
        this.gameArea.appendChild(el);
        this.shots.push(shot);
        this.sfx.play('shot');
        if (navigator.vibrate) navigator.vibrate(10);
    }

    updateShots() {
        for (let s = this.shots.length - 1; s >= 0; s--) {
            const shot = this.shots[s];
            shot.y -= shot.speed;
            shot.element.style.top = `${shot.y}%`;

            let hit = false;
            for (let i = this.fallingItems.length - 1; i >= 0; i--) {
                const item = this.fallingItems[i];
                if (!this.shotHitsItem(shot, item)) continue;

                if (item.type === 'cat' || item.type === 'golden_cat') {
                    this.bounceCatWithShot(item);
                    hit = true;
                    break;
                }
                if (item.type === 'dog') {
                    this.shootDog(item, i);
                    hit = true;
                    break;
                }
                // それ以外（爆弾・雨など）は貫通
            }

            if (hit || shot.y < -8) {
                this.removeShot(s);
            }
        }
    }

    shotHitsItem(shot, item) {
        const dx = Math.abs(shot.x - item.x);
        const dy = Math.abs(shot.y - item.y);
        return dx < 7 && dy < 8;
    }

    bounceCatWithShot(item) {
        if (item.doubled || item.bouncing) return; // 1回まで
        item.bouncing = true;
        item.vy = -3.6; // ポーンと上へ
        item.element.classList.add('is-bouncing');
        this.sfx.play('bounce');
        this.showEffect('ポーン!', item.x, item.y);
    }

    markCatDoubled(item) {
        item.doubled = true;
        item.element.classList.add('is-doubled');
        // 金猫のドロップシャドウアニメを止めて反転を優先
        item.element.style.animation = 'none';
        item.element.style.filter = '';
        this.showEffect('×2!', item.x, Math.max(5, item.y));
    }

    shootDog(item, index) {
        // 犬を撃つと即消滅・通常−20の2倍＝−40
        const penalty = 40;
        this.score = Math.max(0, this.score - penalty);
        this.breakCombo();
        this.showEffect(`-${penalty}💔`, item.x, item.y);
        this.gameArea.classList.add('dog-catch');
        setTimeout(() => this.gameArea.classList.remove('dog-catch'), 300);
        this.sfx.play('dog');
        this.removeItem(index);
        this.updateDisplay();
    }

    removeShot(index) {
        const shot = this.shots[index];
        if (shot && shot.element && shot.element.parentNode) {
            shot.element.remove();
        }
        this.shots.splice(index, 1);
    }

    clearShots() {
        this.shots.forEach(s => {
            if (s.element && s.element.parentNode) s.element.remove();
        });
        this.shots = [];
    }

    checkCollision(item) {
        const basketRect = this.basket.getBoundingClientRect();
        const itemRect = item.element.getBoundingClientRect();
        const gameAreaRect = this.gameArea.getBoundingClientRect();

        const basketX = (basketRect.left + basketRect.width / 2 - gameAreaRect.left) / gameAreaRect.width * 100;
        const basketY = (basketRect.top - gameAreaRect.top) / gameAreaRect.height * 100;
        const basketWidth = basketRect.width / gameAreaRect.width * 100;
        const basketHeight = basketRect.height / gameAreaRect.height * 100;

        const itemWidth = itemRect.width / gameAreaRect.width * 100;
        const itemHeight = itemRect.height / gameAreaRect.height * 100;

        return (
            item.x < basketX + basketWidth / 2 &&
            item.x + itemWidth > basketX - basketWidth / 2 &&
            item.y < basketY + basketHeight &&
            item.y + itemHeight > basketY
        );
    }

    handleItemCatch(item) {
        switch (item.type) {
            case 'cat': {
                this.combo++;
                const mult = this.comboMultiplier();
                const shotMult = item.doubled ? 2 : 1;
                const points = Math.round(10 * mult * shotMult);
                this.score += points;
                this.goldenCatCombo = 0;
                this.showEffect(item.doubled ? `+${points}×2` : `+${points}`, item.x, item.y);
                this.playRandomCatSound();
                this.onComboChanged();
                break;
            }

            case 'golden_cat': {
                this.combo++;
                this.goldenCatCombo++;
                const shotMult = item.doubled ? 2 : 1;
                const points = Math.round(50 * this.goldenCatCombo * this.comboMultiplier() * shotMult);
                this.score += points;
                this.showEffect(item.doubled ? `金+${points}×2` : `金+${points}`, item.x, item.y);
                this.playRandomCatSound();
                this.onComboChanged();
                break;
            }

            case 'fish': {
                this.combo++;
                this.score += 15;
                this.showEffect('+15🐟', item.x, item.y);
                this.onComboChanged();
                break;
            }

            case 'heart':
                if (this.lives < this.maxLives) this.lives++;
                this.showEffect('❤️+1', item.x, item.y);
                break;

            case 'dog':
                this.score = Math.max(0, this.score - 20);
                this.breakCombo();
                this.showEffect('-20💔', item.x, item.y);
                this.gameArea.classList.add('dog-catch');
                setTimeout(() => this.gameArea.classList.remove('dog-catch'), 300);
                this.sfx.play('dog');
                break;

            case 'ice':
                this.slowMotion = true;
                this.slowMotionTime = 150;
                document.body.classList.add('slow-motion');
                this.showEffect('🧊遅い...', item.x, item.y);
                this.sfx.play('ice');
                break;

            case 'rain':
                this.rainEffect = true;
                this.rainEffectTime = 150;
                document.body.classList.add('rain-effect');
                this.showEffect('🌧️見えない...', item.x, item.y);
                this.sfx.init();
                this.sfx.play('rain');
                // 雷は resume 後に確実再生（遅延でも AudioContext を起こす）
                this.scheduleThunder(380);
                this.scheduleThunder(820, true);
                break;

            case 'bomb':
                this.lives--;
                this.breakCombo();
                this.showEffect('💥', item.x, item.y);
                this.gameArea.classList.add('sound-effect');
                setTimeout(() => this.gameArea.classList.remove('sound-effect'), 300);
                this.sfx.play('bomb');

                if (this.lives <= 0) {
                    this.endGame();
                }
                break;

            case 'speed':
                this.speedBoost = true;
                this.speedBoostTime = 100;
                document.body.classList.add('speed-boost');
                this.showEffect('⚡速い！', item.x, item.y);
                break;
        }
        this.updateDisplay();
    }

    comboMultiplier() {
        // 5コンボごとに +0.5 倍（最大4.0倍）
        return Math.min(4, 1 + Math.floor(this.combo / 5) * 0.5);
    }

    onComboChanged() {
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.updateComboDisplay();
        this.comboDisplay.classList.remove('pop');
        void this.comboDisplay.offsetWidth;
        this.comboDisplay.classList.add('pop');

        // コンボ15以上でボーナスステージ突入（終了後は一度コンボが切れるまで再突入しない）
        if (!this.bonusActive && this.bonusReady && this.combo >= 15) {
            this.startBonusStage();
        }
    }

    breakCombo() {
        if (this.combo >= 5 && !this.bonusActive) {
            this.showBanner('コンボ終了…');
        }
        this.combo = 0;
        this.goldenCatCombo = 0;
        this.bonusReady = true;
        this.updateComboDisplay();
    }

    startBonusStage() {
        if (this.bonusActive) return;
        this.bonusActive = true;
        this.bonusReady = false;
        this.bonusTimeLeft = 15;

        // 画面上の落下物をクリアして魚ステージへ切替
        this.fallingItems.forEach(item => {
            if (item.element && item.element.parentNode) item.element.remove();
        });
        this.fallingItems = [];

        document.body.classList.add('bonus-stage');
        this.showBanner('BONUS! 魚祭り 15秒');
        this.sfx.play('bonusStart');
        this.sfx.startBonusBgm();
        this.restartSpawnLoop();
        this.updateBonusHud();
    }

    endBonusStage(silent) {
        if (!this.bonusActive && !document.body.classList.contains('bonus-stage')) {
            this.bonusActive = false;
            this.bonusTimeLeft = 0;
            this.sfx.stopBgm();
            return;
        }
        this.bonusActive = false;
        this.bonusTimeLeft = 0;
        document.body.classList.remove('bonus-stage');
        this.sfx.stopBgm();

        // コンボが残ったまま即再突入しない
        if (this.combo >= 15) this.bonusReady = false;

        if (!silent && this.gameRunning) {
            this.sfx.play('bonusEnd');
            this.showBanner('ボーナス終了');
            // 画面上の魚をクリアして通常ドロップへ
            this.fallingItems.forEach(item => {
                if (item.element && item.element.parentNode) item.element.remove();
            });
            this.fallingItems = [];
            this.restartSpawnLoop();
        }
        this.updateBonusHud();
    }

    updateBonusHud() {
        let el = document.getElementById('bonusTimer');
        if (this.bonusActive) {
            if (!el) {
                el = document.createElement('div');
                el.id = 'bonusTimer';
                el.className = 'bonus-timer';
                this.gameArea.appendChild(el);
            }
            el.textContent = `🐟 BONUS ${this.bonusTimeLeft}s`;
            el.style.display = 'block';
        } else if (el) {
            el.remove();
        }
    }

    updateComboDisplay() {
        if (this.combo >= 2) {
            const mult = this.comboMultiplier();
            this.comboDisplay.replaceChildren();
            this.comboDisplay.appendChild(document.createTextNode(`${this.combo} COMBO`));
            const multEl = document.createElement('span');
            multEl.className = 'multiplier';
            multEl.textContent = `x${mult.toFixed(1)}`;
            this.comboDisplay.appendChild(multEl);
            this.comboDisplay.classList.add('show');
        } else {
            this.comboDisplay.classList.remove('show');
        }
    }

    showBanner(text) {
        this.banner.textContent = text;
        this.banner.classList.remove('show');
        void this.banner.offsetWidth;
        this.banner.classList.add('show');
    }

    removeItem(index) {
        const item = this.fallingItems[index];
        if (item && item.element && item.element.parentNode) {
            item.element.remove();
        }
        this.fallingItems.splice(index, 1);
    }

    showEffect(text, x, y) {
        const effect = document.createElement('div');
        effect.className = 'effect';
        effect.textContent = text;
        effect.style.left = `${x}%`;
        effect.style.top = `${y}%`;
        this.gameArea.appendChild(effect);

        setTimeout(() => {
            if (effect.parentNode) {
                effect.remove();
            }
        }, 1000);
    }

    moveBasket(event) {
        if (!this.gameRunning) return;

        const gameAreaRect = this.gameArea.getBoundingClientRect();
        const x = event.clientX - gameAreaRect.left;
        const percentage = (x / gameAreaRect.width) * 100;

        this.basketPosition = Math.max(5, Math.min(95, percentage));
        this.updateBasketPosition();
    }

    updateBasketPosition() {
        this.basket.style.left = `${this.basketPosition}%`;
    }

    updateTime() {
        if (!this.gameRunning || this.paused) return;

        this.time--;

        // ボーナスステージのカウントダウン
        if (this.bonusActive) {
            this.bonusTimeLeft--;
            this.updateBonusHud();
            if (this.bonusTimeLeft <= 0) {
                this.endBonusStage(false);
            }
        }

        // 12秒ごとに風景を切替（5場面以降は難易度のみ上昇）
        const elapsed = 60 - this.time;
        const newLevel = Math.floor(elapsed / 12) + 1;
        if (newLevel > this.level) {
            this.level = newLevel;
            this.restartSpawnLoop();
            this.setStageBackground(this.level, false);
            if (!this.bonusActive) {
                this.showBanner(
                    this.level <= this.stageNames.length
                        ? `${this.placeNameForLevel(this.level)}`
                        : `風が強まる…`
                );
            }
        }

        this.updateDisplay();

        if (this.time <= 0) {
            this.endGame();
        }
    }

    updateDisplay() {
        this.scoreElement.textContent = this.score;
        this.livesElement.textContent = this.lives;
        this.timeElement.textContent = this.time;

        this.livesElement.classList.toggle('danger', this.lives <= 1);
        this.timeElement.classList.toggle('danger', this.time <= 10);
    }

    scheduleThunder(delayMs, soft) {
        setTimeout(() => {
            this.sfx.init();
            const play = () => this.triggerThunder(soft);
            if (this.sfx.ctx && this.sfx.ctx.state === 'suspended') {
                this.sfx.ctx.resume().then(play).catch(play);
            } else {
                play();
            }
        }, delayMs);
    }

    triggerThunder(soft) {
        this.sfx.init();
        this.sfx.play('thunder');
        if (soft) return;
        this.gameArea.classList.remove('thunder-flash');
        void this.gameArea.offsetWidth;
        this.gameArea.classList.add('thunder-flash');
        setTimeout(() => this.gameArea.classList.remove('thunder-flash'), 500);
    }

    /** スコアに応じた終了画面の猫数 */
    gameOverCatCount(score) {
        if (score <= 500) return 1;
        if (score < 1000) return 2;
        return 10; // 1000点以上
    }

    clearGameOverCats() {
        if (this.gameOverCats) this.gameOverCats.replaceChildren();
    }

    /** 終了画面を猫で賑やかに */
    showGameOverCats(score) {
        if (!this.gameOverCats) return;
        this.clearGameOverCats();
        const count = this.gameOverCatCount(score);
        const kinds = [
            { type: 'img', src: this.NORMAL_CAT_SRC },
            { type: 'img', src: this.GOLDEN_CAT_SRC },
            { type: 'emoji', ch: '🐱' },
            { type: 'emoji', ch: '😺' },
            { type: 'emoji', ch: '😸' },
            { type: 'emoji', ch: '😻' },
            { type: 'emoji', ch: '🙀' },
            { type: 'emoji', ch: '🐈' },
            { type: 'emoji', ch: '🐈‍⬛' },
            { type: 'emoji', ch: '😹' }
        ];

        // 重なりにくい配置スロット
        const slots = [
            [12, 18], [78, 16], [50, 12], [22, 55], [72, 52],
            [8, 72], [88, 70], [38, 78], [62, 30], [48, 48]
        ];

        for (let i = 0; i < count; i++) {
            const kind = kinds[i % kinds.length];
            const [x, y] = slots[i % slots.length];
            const el = document.createElement('div');
            el.className = 'gameover-cat';
            const size = count >= 10
                ? 42 + (i % 3) * 8
                : count === 2
                    ? 64 + i * 10
                    : 88;
            el.style.width = `${size}px`;
            el.style.height = `${size}px`;
            el.style.left = `${x}%`;
            el.style.top = `${y}%`;
            el.style.marginLeft = `${-size / 2}px`;
            el.style.animationDelay = `${i * 0.08}s, ${i * 0.12}s`;
            el.style.fontSize = `${Math.round(size * 0.85)}px`;

            if (kind.type === 'img') {
                const img = document.createElement('img');
                img.src = kind.src;
                img.alt = '猫';
                img.decoding = 'async';
                if (kind.src === this.GOLDEN_CAT_SRC) {
                    img.onerror = () => { img.src = 'kinkinimage.png'; };
                }
                el.appendChild(img);
            } else {
                const span = document.createElement('span');
                span.className = 'emoji-cat';
                span.textContent = kind.ch;
                el.appendChild(span);
            }
            this.gameOverCats.appendChild(el);
        }
    }

    endGame() {
        this.gameRunning = false;
        this.clearIntervals();
        this.endBonusStage(true);

        const isNewRecord = this.score > this.highScore;
        if (isNewRecord) {
            this.highScore = this.score;
            this.saveHighScore(this.highScore);
        }

        this.finalScoreElement.textContent = this.score;
        this.finalComboElement.textContent = this.maxCombo;
        if (this.finalPlaceElement) {
            this.finalPlaceElement.textContent = this.placeNameForLevel(this.level);
        }
        this.highScoreMsgElement.textContent = isNewRecord
            ? '🎉 ハイスコア更新！'
            : `ハイスコア: ${this.highScore}`;

        this.setPadDir(0);
        this.clearShots();
        this.showGameOverCats(this.score);
        this.gameOverDiv.style.display = 'flex';
        this.pauseOverlay.style.display = 'none';
        this.comboDisplay.classList.remove('show');

        // 終了汽笛「ピーピー」
        this.sfx.play('gameOver');

        this.updateDisplay();

        document.body.classList.remove('speed-boost');
        document.body.classList.remove('slow-motion');
        document.body.classList.remove('rain-effect');
        document.body.classList.remove('bonus-stage');
    }

    loadHighScore() {
        try {
            const v = parseInt(localStorage.getItem('nekoCatchHighScore'), 10);
            return Number.isFinite(v) ? v : 0;
        } catch (e) {
            return 0;
        }
    }

    saveHighScore(value) {
        try {
            localStorage.setItem('nekoCatchHighScore', String(value));
        } catch (e) {
            /* localStorage 不可の環境では保存をスキップ */
        }
    }

    playRandomCatSound() {
        if (this.catSounds.length > 0) {
            const sound = this.catSounds[Math.floor(Math.random() * this.catSounds.length)];
            sound.currentTime = 0;
            sound.play().catch(() => {});
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new CatCatchGame();
});
