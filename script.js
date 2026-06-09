class CatCatchGame {
    constructor() {
        // DOM要素の取得
        this.gameArea = document.getElementById('gameArea');
        this.basket = document.getElementById('basket');
        this.scoreElement = document.getElementById('score');
        this.highScoreElement = document.getElementById('highScore');
        this.levelElement = document.getElementById('level');
        this.livesElement = document.getElementById('lives');
        this.timeElement = document.getElementById('time');
        this.startBtn = document.getElementById('startBtn');
        this.pauseBtn = document.getElementById('pauseBtn');
        this.resetBtn = document.getElementById('resetBtn');
        this.resumeBtn = document.getElementById('resumeBtn');
        this.gameOverDiv = document.getElementById('gameOver');
        this.finalScoreElement = document.getElementById('finalScore');
        this.finalComboElement = document.getElementById('finalCombo');
        this.finalLevelElement = document.getElementById('finalLevel');
        this.highScoreMsgElement = document.getElementById('highScoreMsg');
        this.restartBtn = document.getElementById('restartBtn');
        this.comboDisplay = document.getElementById('comboDisplay');
        this.banner = document.getElementById('banner');
        this.startOverlay = document.getElementById('startOverlay');
        this.pauseOverlay = document.getElementById('pauseOverlay');
        this.countdownEl = document.getElementById('countdown');

        // 音声要素の取得
        this.catSounds = [];
        ['catSound1', 'catSound2', 'catSound3', 'catSound4'].forEach(id => {
            const sound = document.getElementById(id);
            if (sound) this.catSounds.push(sound);
        });

        // ゲームの状態変数
        this.score = 0;
        this.lives = 3;
        this.maxLives = 5;
        this.time = 60;
        this.gameRunning = false;
        this.paused = false;
        this.fallingItems = [];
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

        // レベルごとに切り替わる猫モチーフ背景
        this.bgThemes = ['bg-paw', 'bg-fish', 'bg-yarn', 'bg-night', 'bg-mouse', 'bg-milk'];

        // ハイスコア（localStorage）
        this.highScore = this.loadHighScore();

        // インターバルID
        this.gameInterval = null;
        this.timeInterval = null;
        this.itemInterval = null;

        this.init();
    }

    init() {
        this.bindEvents();
        this.updateDisplay();
        this.updateBasketPosition();
    }

    bindEvents() {
        const unlockAudio = () => {
            // スマホ用の初回再生許可取得
            if (this.catSounds.length > 0) {
                this.catSounds[0].play().then(() => {
                    this.catSounds[0].pause();
                    this.catSounds[0].currentTime = 0;
                }).catch(() => {});
            }
        };

        this.startBtn.addEventListener('click', () => {
            unlockAudio();
            this.startGame();
        });
        this.pauseBtn.addEventListener('click', () => this.togglePause());
        this.resumeBtn.addEventListener('click', () => this.resumeGame());
        this.resetBtn.addEventListener('click', () => this.resetGame());
        this.restartBtn.addEventListener('click', () => {
            unlockAudio();
            this.resetGame();
            this.startGame();
        });

        // マウス操作
        this.gameArea.addEventListener('mousemove', e => this.moveBasket(e));

        // タッチ操作（指でかごが隠れないよう少し上に表示）
        this.gameArea.addEventListener('touchmove', e => {
            e.preventDefault();
            if (e.touches[0]) this.moveBasket(e.touches[0]);
        }, { passive: false });

        this.gameArea.addEventListener('touchstart', e => {
            // ボタンタップのときは preventDefault しない（click イベントを妨害しないため）
            if (e.target.closest('button')) return;
            e.preventDefault();
            if (e.touches[0]) this.moveBasket(e.touches[0]);
        }, { passive: false });

        // デスクトップ向けキーボード操作
        document.addEventListener('keydown', e => {
            if (!this.gameRunning || this.paused) return;
            if (e.key === 'ArrowLeft') {
                this.basketPosition = Math.max(5, this.basketPosition - 5);
                this.updateBasketPosition();
            } else if (e.key === 'ArrowRight') {
                this.basketPosition = Math.min(95, this.basketPosition + 5);
                this.updateBasketPosition();
            } else if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
                e.preventDefault();
                this.togglePause();
            }
        });

        // ダブルタップズーム防止（passive: false 必須・iOS Safari）
        let lastTap = 0;
        document.addEventListener('touchstart', e => {
            const now = Date.now();
            if (now - lastTap <= 300) e.preventDefault();
            lastTap = now;
        }, { passive: false });

        document.addEventListener('dblclick', e => e.preventDefault());
        document.addEventListener('contextmenu', e => e.preventDefault());

        // ゲーム外タッチでの画面スクロール防止
        document.addEventListener('touchmove', e => {
            if (!this.gameArea.contains(e.target)) e.preventDefault();
        }, { passive: false });

        // 復帰時に一時停止して暴発を防ぐ
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.gameRunning && !this.paused) {
                this.pauseGame();
            }
        });
    }

    startGame() {
        if (this.gameRunning && !this.paused) return;
        if (this.countingDown) return;

        this.startOverlay.style.display = 'none';
        this.gameOverDiv.style.display = 'none';

        // 3・2・1のカウントダウン後に開始
        this.runCountdown(() => {
            this.gameRunning = true;
            this.paused = false;
            this.pauseBtn.style.display = 'inline-block';
            this.pauseBtn.textContent = '一時停止';
            this.setRandomBackground();
            this.startLoops();
        });
    }

    setRandomBackground() {
        this.gameArea.classList.remove(...this.bgThemes);
        const theme = this.bgThemes[Math.floor(Math.random() * this.bgThemes.length)];
        this.gameArea.classList.add(theme);
    }

    runCountdown(onDone) {
        this.countingDown = true;
        this.countdownEl.style.display = 'flex';
        let n = 3;
        const tick = () => {
            if (n > 0) {
                this.countdownEl.innerHTML = `<span>${n}</span>`;
                n--;
                setTimeout(tick, 800);
            } else {
                this.countdownEl.innerHTML = `<span>START!</span>`;
                setTimeout(() => {
                    this.countdownEl.style.display = 'none';
                    this.countdownEl.innerHTML = '';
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
        this.pauseBtn.textContent = '再開';
        this.pauseOverlay.style.display = 'flex';
        this.clearIntervals();
    }

    resumeGame() {
        if (!this.gameRunning || !this.paused) return;
        this.paused = false;
        this.pauseBtn.textContent = '一時停止';
        this.pauseOverlay.style.display = 'none';
        this.startLoops();
    }

    togglePause() {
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

        const items = this.gameArea.querySelectorAll('.falling-item');
        items.forEach(item => item.remove());

        const effects = this.gameArea.querySelectorAll('.effect');
        effects.forEach(effect => effect.remove());

        this.gameArea.classList.remove(...this.bgThemes);

        this.updateDisplay();
        this.updateComboDisplay();
        this.updateBasketPosition();
        this.pauseBtn.style.display = 'none';
        this.pauseBtn.textContent = '一時停止';
        this.gameOverDiv.style.display = 'none';
        this.pauseOverlay.style.display = 'none';
        this.countdownEl.style.display = 'none';
        this.startOverlay.style.display = 'flex';

        document.body.classList.remove('speed-boost');
        document.body.classList.remove('slow-motion');
        document.body.classList.remove('rain-effect');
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

        const item = {
            type: type,
            x: Math.random() * 90 + 5,
            y: -10,
            speed: this.getItemSpeed(type),
            element: this.createElement(type)
        };

        item.element.style.left = `${item.x}%`;
        item.element.style.top = `${item.y}%`;
        this.gameArea.appendChild(item.element);
        this.fallingItems.push(item);
    }

    pickItemType() {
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

        const speeds = {
            'cat': 2 * baseSpeed,
            'golden_cat': 1.5 * baseSpeed,
            'bomb': 2.5 * baseSpeed,
            'speed': 1.8 * baseSpeed,
            'dog': 2.2 * baseSpeed,
            'ice': 1.8 * baseSpeed,
            'rain': 2 * baseSpeed,
            'heart': 1.6 * baseSpeed
        };
        return speeds[type] || 2 * baseSpeed;
    }

    createElement(type) {
        const element = document.createElement('div');
        element.className = `falling-item ${type}`;

        const fallbackEmojis = {
            'cat': '<img src="images/kina.png" alt="猫" style="width:60px; height:60px; object-fit:contain;">',
            'golden_cat': '🏆',
            'bomb': '💣',
            'speed': '⚡',
            'dog': '🐶',
            'ice': '🧊',
            'rain': '🌧️',
            'heart': '❤️'
        };

        element.innerHTML = `<span style="font-size: 40px;">${fallbackEmojis[type]}</span>`;

        if (type === 'golden_cat') {
            element.style.filter = 'drop-shadow(0 0 10px gold)';
            element.style.animation = 'goldGlow 1s infinite alternate';
        }

        return element;
    }

    gameLoop() {
        if (!this.gameRunning || this.paused) return;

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

        for (let i = this.fallingItems.length - 1; i >= 0; i--) {
            const item = this.fallingItems[i];
            item.y += item.speed;
            item.element.style.top = `${item.y}%`;

            if (this.checkCollision(item)) {
                this.handleItemCatch(item);
                this.removeItem(i);
            }
            else if (item.y > 100) {
                if (item.type === 'cat' || item.type === 'golden_cat') {
                    this.lives--;
                    this.breakCombo();
                    this.updateDisplay();
                    this.showEffect('💔', item.x, 90);

                    if (this.lives <= 0) {
                        this.endGame();
                    }
                }
                this.removeItem(i);
            }
        }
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
                const points = Math.round(10 * mult);
                this.score += points;
                this.goldenCatCombo = 0;
                this.showEffect(`+${points}`, item.x, item.y);
                this.playRandomCatSound();
                this.onComboChanged();
                break;
            }

            case 'golden_cat': {
                this.combo++;
                this.goldenCatCombo++;
                const points = Math.round(50 * this.goldenCatCombo * this.comboMultiplier());
                this.score += points;
                this.showEffect(`🏆+${points}`, item.x, item.y);
                this.playRandomCatSound();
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
                break;

            case 'ice':
                this.slowMotion = true;
                this.slowMotionTime = 150;
                document.body.classList.add('slow-motion');
                this.showEffect('🧊遅い...', item.x, item.y);
                break;

            case 'rain':
                this.rainEffect = true;
                this.rainEffectTime = 150;
                document.body.classList.add('rain-effect');
                this.showEffect('🌧️見えない...', item.x, item.y);
                break;

            case 'bomb':
                this.lives--;
                this.breakCombo();
                this.showEffect('💥', item.x, item.y);
                this.gameArea.classList.add('sound-effect');
                setTimeout(() => this.gameArea.classList.remove('sound-effect'), 300);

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
    }

    breakCombo() {
        if (this.combo >= 5) {
            this.showBanner('コンボ終了…');
        }
        this.combo = 0;
        this.goldenCatCombo = 0;
        this.updateComboDisplay();
    }

    updateComboDisplay() {
        if (this.combo >= 2) {
            const mult = this.comboMultiplier();
            this.comboDisplay.innerHTML =
                `${this.combo} COMBO<span class="multiplier">x${mult.toFixed(1)}</span>`;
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

        // 12秒経過ごとにレベルアップ（落下速度・出現頻度が上昇）
        const elapsed = 60 - this.time;
        const newLevel = Math.floor(elapsed / 12) + 1;
        if (newLevel > this.level) {
            this.level = newLevel;
            this.restartSpawnLoop();
            this.setRandomBackground();
            this.showBanner(`LEVEL ${this.level}!`);
        }

        this.updateDisplay();

        if (this.time <= 0) {
            this.endGame();
        }
    }

    updateDisplay() {
        this.scoreElement.textContent = this.score;
        this.highScoreElement.textContent = Math.max(this.highScore, this.score);
        this.levelElement.textContent = this.level;
        this.livesElement.textContent = this.lives;
        this.timeElement.textContent = this.time;

        this.livesElement.classList.toggle('danger', this.lives <= 1);
        this.timeElement.classList.toggle('danger', this.time <= 10);
    }

    endGame() {
        this.gameRunning = false;
        this.clearIntervals();

        const isNewRecord = this.score > this.highScore;
        if (isNewRecord) {
            this.highScore = this.score;
            this.saveHighScore(this.highScore);
        }

        this.finalScoreElement.textContent = this.score;
        this.finalComboElement.textContent = this.maxCombo;
        this.finalLevelElement.textContent = this.level;
        this.highScoreMsgElement.textContent = isNewRecord
            ? '🎉 ハイスコア更新！'
            : `ハイスコア: ${this.highScore}`;

        this.gameOverDiv.style.display = 'block';
        this.pauseBtn.style.display = 'none';
        this.pauseOverlay.style.display = 'none';
        this.comboDisplay.classList.remove('show');

        this.updateDisplay();

        document.body.classList.remove('speed-boost');
        document.body.classList.remove('slow-motion');
        document.body.classList.remove('rain-effect');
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
            sound.play().catch(e => console.warn("音声再生エラー:", e));
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new CatCatchGame();
});
