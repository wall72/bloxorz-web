const {
    MODES, DIRS, newGame, applyRoll, hint, isValidSavedGame,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry
} = BloxorzLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'bloxorz-';

const I18N = {
    en: {
        moves: 'Moves', par: 'Par', time: 'Time', falls: 'Falls',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        newGame: 'New Game', restart: 'Restart', hint: 'Hint',
        records: 'Records', leaderboard: 'Leaderboard',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'Bloxorz board', dpadLabel: 'Roll the block',
        rollUp: 'Roll up', rollDown: 'Roll down', rollLeft: 'Roll left', rollRight: 'Roll right',
        ready: par => `Stand the block on the orange hole. Par ${par}!`,
        fell: 'It fell! Back to the start tile.',
        won: (moves, par) => moves <= par ? `Cleared in ${moves} moves — at par or better!` : `Cleared in ${moves} moves (par ${par}).`,
        hintShown: dir => `Hint: roll ${dir}.`,
        inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current level and start a new one?',
        confirmMode: 'Switching mode discards the current level. Continue?',
        status: (moves, falls) => `${moves} moves, ${falls} falls.`,
        recordLine: (moves, seconds) => `${moves} moves · ${formatTime(seconds)}`,
        dirNames: { up: 'up', down: 'down', left: 'left', right: 'right' },
        htpRollTitle: 'Roll —',
        htpRoll: 'One move is one roll. Swipe, tap the arrow buttons, or use the arrow keys / WASD. Stand the 1x1x2 block upright on the orange goal hole to clear the level. Lying across the hole does not count.',
        htpFallTitle: 'Falling —',
        htpFall: 'If any part of the block hangs over empty space it falls, and the block resets to the green start tile. The fall counts as a move and the timer keeps running, so falling is costly. Restart resets the same level completely.',
        htpRecordTitle: 'Records —',
        htpRecord: 'Records rank by fewest moves, then fastest time. Par is the optimal solution length for the dealt level; every level is generated and then verified by a solver, so par is always reachable.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: 6x8 board, par 8-14 moves. Hard: 9x11 board, par 16-26 moves.',
        htpAssistTitle: 'Note —',
        htpAssist: 'The Hint button (H) shows an optimal next roll. Your game is saved automatically. Keys: arrows/WASD roll, H hint, R restart, N new game.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.',
        webglFail: 'WebGL is not available in this browser, so the 3D board cannot be drawn.'
    },
    ko: {
        moves: '이동', par: '파', time: '시간', falls: '낙하',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        newGame: '새 게임', restart: '다시 시작', hint: '힌트',
        records: '기록 보기', leaderboard: '리더보드',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '블록소르즈 보드', dpadLabel: '블록 굴리기',
        rollUp: '위로 굴리기', rollDown: '아래로 굴리기', rollLeft: '왼쪽으로 굴리기', rollRight: '오른쪽으로 굴리기',
        ready: par => `블록을 주황색 구멍 위에 세우세요. 파 ${par}수!`,
        fell: '떨어졌습니다! 시작 타일로 돌아갑니다.',
        won: (moves, par) => moves <= par ? `${moves}수로 클리어 — 파 이하입니다!` : `${moves}수로 클리어 (파 ${par}수).`,
        hintShown: dir => `힌트: ${dir}으로 굴리세요.`,
        inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 레벨을 버리고 새 레벨을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 레벨이 사라집니다. 계속할까요?',
        status: (moves, falls) => `${moves}수 이동, 낙하 ${falls}회.`,
        recordLine: (moves, seconds) => `${moves}수 · ${formatTime(seconds)}`,
        dirNames: { up: '위쪽', down: '아래쪽', left: '왼쪽', right: '오른쪽' },
        htpRollTitle: '굴리기 —',
        htpRoll: '1수는 블록을 한 번 굴리는 것입니다. 스와이프, 화살표 버튼, 방향키/WASD로 굴리세요. 1x1x2 블록을 주황색 목표 구멍 위에 세우면 클리어입니다. 구멍 위에 누워 있는 건 인정되지 않습니다.',
        htpFallTitle: '낙하 —',
        htpFall: '블록 일부라도 빈 공간 위에 걸치면 떨어지고, 블록은 초록색 시작 타일로 돌아갑니다. 떨어진 굴리기도 1수로 세고 타이머도 계속 가므로 낙하는 비쌉니다. 다시 시작은 같은 레벨을 완전히 초기화합니다.',
        htpRecordTitle: '기록 —',
        htpRecord: '기록은 이동 수가 적은 순, 그다음 시간이 빠른 순입니다. 파는 나눠준 레벨의 최적 해법 길이로, 모든 레벨은 생성 후 솔버로 검증하므로 파는 항상 달성 가능합니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 6x8 보드, 파 8~14수. 어려움: 9x11 보드, 파 16~26수.',
        htpAssistTitle: '참고 —',
        htpAssist: '힌트 버튼(H)은 최적의 다음 굴리기를 보여줍니다. 게임은 자동 저장됩니다. 키: 방향키/WASD 굴리기, H 힌트, R 다시 시작, N 새 게임.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.',
        webglFail: '이 브라우저에서는 WebGL을 쓸 수 없어 3D 보드를 그릴 수 없습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function formatTime(totalSeconds) {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, moves, seconds }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, moves, seconds })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, moves, seconds) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, moves, seconds,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

// --- three.js board -------------------------------------------------------
// World: tile (x,y) centre at (x-(cols-1)/2, 0, y-(rows-1)/2), tile tops at
// y=0. The block mesh is a unit cube scaled to its orientation, so its top
// face is always +y. Roll animations rotate a pivot group around the bottom
// edge in the roll direction; logical state applies immediately and the
// animation queue just catches up visually, never blocking input.
const TILE_COLORS = [0xf7fbff, 0xa9d6f5];
const START_COLOR = 0xa5d6a7;
const GOAL_COLOR = 0xfb8c00;

class Board3D {
    constructor(container, onWebglFail) {
        this.container = container;
        this.level = null;
        this.queue = [];
        this.animating = false;
        this.hintArrow = null;
        this.hintUntil = 0;
        try {
            this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch (error) {
            console.warn('WebGL unavailable.', error);
            onWebglFail();
            this.renderer = null;
            return;
        }
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(this.renderer.domElement);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
        const hemi = new THREE.HemisphereLight(0xffffff, 0xbbdefb, 1.15);
        this.scene.add(hemi);
        const sun = new THREE.DirectionalLight(0xffffff, 2.0);
        sun.position.set(6, 12, 5);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.left = -9;
        sun.shadow.camera.right = 9;
        sun.shadow.camera.top = 9;
        sun.shadow.camera.bottom = -9;
        this.scene.add(sun);

        this.tileGroup = new THREE.Group();
        this.scene.add(this.tileGroup);

        const side = new THREE.MeshStandardMaterial({ color: 0xf57c00, roughness: 0.55 });
        const top = new THREE.MeshStandardMaterial({ color: 0xffb74d, roughness: 0.45 });
        const bottom = new THREE.MeshStandardMaterial({ color: 0xbf360c, roughness: 0.7 });
        this.blockMesh = new THREE.Mesh(
            new THREE.BoxGeometry(1, 1, 1),
            [side, side, top, bottom, side, side]
        );
        this.blockMesh.castShadow = true;
        const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(this.blockMesh.geometry),
            new THREE.LineBasicMaterial({ color: 0xbf360c })
        );
        this.blockMesh.add(edges);
        this.scene.add(this.blockMesh);

        this.goalRing = new THREE.Mesh(
            new THREE.RingGeometry(0.34, 0.46, 40),
            new THREE.MeshBasicMaterial({ color: 0xe65100, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
        );
        this.goalRing.rotation.x = -Math.PI / 2;
        this.scene.add(this.goalRing);

        this.resize();
        if (window.ResizeObserver) {
            new ResizeObserver(() => this.resize()).observe(container);
        }
        this.lastFrame = performance.now();
        const frame = now => {
            requestAnimationFrame(frame);
            const dt = Math.min(100, now - this.lastFrame);
            this.lastFrame = now;
            this.stepAnimation(dt);
            if (this.goalRing.visible) {
                const pulse = 1 + 0.12 * Math.sin(now / 280);
                this.goalRing.scale.set(pulse, pulse, 1);
            }
            if (this.hintArrow && now > this.hintUntil) this.hideHint();
            this.renderer.render(this.scene, this.camera);
        };
        requestAnimationFrame(frame);
    }

    get available() { return Boolean(this.renderer); }

    resize() {
        if (!this.renderer) return;
        const width = this.container.clientWidth || 300;
        const height = this.container.clientHeight || 300;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.fitCamera();
    }

    fitCamera() {
        if (!this.level) return;
        const { cols, rows } = this.level;
        // Project the board bounding box (including a standing block's height)
        // and scale the distance until it fills the frame, whatever the aspect.
        const corners = [];
        for (const x of [-cols / 2, cols / 2]) {
            for (const y of [-0.3, 2.0]) {
                for (const z of [-rows / 2, rows / 2]) corners.push(new THREE.Vector3(x, y, z));
            }
        }
        let dist = Math.hypot(cols, rows) * 1.6;
        for (let i = 0; i < 4; i++) {
            this.camera.position.set(0, dist * 0.92, dist * 0.72);
            this.camera.lookAt(0, -0.4, 0.4);
            this.camera.updateProjectionMatrix();
            this.camera.updateMatrixWorld();
            let maxNdc = 0;
            for (const corner of corners) {
                const projected = corner.clone().project(this.camera);
                maxNdc = Math.max(maxNdc, Math.abs(projected.x), Math.abs(projected.y));
            }
            dist *= maxNdc / 0.94;
        }
        this.camera.position.set(0, dist * 0.92, dist * 0.72);
        this.camera.lookAt(0, -0.4, 0.4);
        this.camera.updateProjectionMatrix();
    }

    cellToWorld(x, y) {
        return {
            x: x - (this.level.cols - 1) / 2,
            z: y - (this.level.rows - 1) / 2
        };
    }

    // Centre + size of the block mesh for a logical block state.
    blockTransform(block) {
        const a = this.cellToWorld(block.x, block.y);
        if (block.o === 0) return { pos: [a.x, 0.92, a.z], size: [0.92, 1.84, 0.92] };
        if (block.o === 1) return { pos: [a.x + 0.5, 0.46, a.z], size: [1.84, 0.92, 0.92] };
        return { pos: [a.x, 0.46, a.z + 0.5], size: [0.92, 0.92, 1.84] };
    }

    setLevel(level, block) {
        this.level = level;
        this.queue = [];
        this.animating = false;
        this.hideHint();
        while (this.tileGroup.children.length) {
            const child = this.tileGroup.children.pop();
            this.tileGroup.remove(child);
            if (child.geometry) child.geometry.dispose();
        }
        const tileGeo = new THREE.BoxGeometry(0.94, 0.28, 0.94);
        const mats = TILE_COLORS.map(color =>
            new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
        const startMat = new THREE.MeshStandardMaterial({ color: START_COLOR, roughness: 0.8 });
        const goalMat = new THREE.MeshStandardMaterial({ color: GOAL_COLOR, roughness: 0.7 });
        const holeMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 1 });
        for (let y = 0; y < level.rows; y++) {
            for (let x = 0; x < level.cols; x++) {
                if (!level.tiles[y * level.cols + x]) continue;
                const isStart = x === level.start.x && y === level.start.y;
                const isGoal = x === level.goal.x && y === level.goal.y;
                const tile = new THREE.Mesh(tileGeo,
                    isGoal ? goalMat : isStart ? startMat : mats[(x + y) % 2]);
                const w = this.cellToWorld(x, y);
                tile.position.set(w.x, -0.14, w.z);
                tile.receiveShadow = true;
                this.tileGroup.add(tile);
                if (isGoal) {
                    const hole = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.3, 0.64), holeMat);
                    hole.position.set(w.x, -0.11, w.z); // top just above tile top so the dark hole reads
                    this.tileGroup.add(hole);
                    this.goalRing.position.set(w.x, 0.06, w.z);
                }
            }
        }
        // Soft shadow catcher under the board.
        const catcher = new THREE.Mesh(
            new THREE.PlaneGeometry(level.cols + 6, level.rows + 6),
            new THREE.ShadowMaterial({ opacity: 0.16 })
        );
        catcher.rotation.x = -Math.PI / 2;
        catcher.position.y = -0.3;
        catcher.receiveShadow = true;
        this.tileGroup.add(catcher);
        this.snapBlock(block);
        this.fitCamera();
    }

    snapBlock(block) {
        if (!this.available) return;
        this.scene.attach(this.blockMesh);
        const { pos, size } = this.blockTransform(block);
        this.blockMesh.position.set(...pos);
        this.blockMesh.scale.set(...size);
        this.blockMesh.quaternion.identity();
        this.blockMesh.visible = true;
    }

    // Queue a roll segment from one logical block state towards dir. The end
    // state is computed here (it may be unsupported, for falls).
    queueRoll(fromBlock, dir, rollBlockFn) {
        if (!this.available) return;
        this.queue.push({ type: 'roll', from: { ...fromBlock }, dir, to: rollBlockFn(fromBlock, dir) });
    }
    queueFall() { if (this.available) this.queue.push({ type: 'fall' }); }
    queueRespawn(block) { if (this.available) this.queue.push({ type: 'respawn', block: { ...block } }); }
    queueSink(block) { if (this.available) this.queue.push({ type: 'sink', block: { ...block } }); }

    startSegment(segment) {
        const fast = this.queue.length > 1;
        if (segment.type === 'roll') {
            const { pos, size } = this.blockTransform(segment.from);
            const halfX = size[0] / 2, halfZ = size[2] / 2;
            let pivot, axis, angle;
            if (segment.dir === 'right') { pivot = [pos[0] + halfX + 0.04, 0, pos[2]]; axis = new THREE.Vector3(0, 0, 1); angle = -Math.PI / 2; }
            else if (segment.dir === 'left') { pivot = [pos[0] - halfX - 0.04, 0, pos[2]]; axis = new THREE.Vector3(0, 0, 1); angle = Math.PI / 2; }
            else if (segment.dir === 'down') { pivot = [pos[0], 0, pos[2] + halfZ + 0.04]; axis = new THREE.Vector3(1, 0, 0); angle = Math.PI / 2; }
            else { pivot = [pos[0], 0, pos[2] - halfZ - 0.04]; axis = new THREE.Vector3(1, 0, 0); angle = -Math.PI / 2; }
            this.pivotGroup = new THREE.Group();
            this.pivotGroup.position.set(...pivot);
            this.scene.add(this.pivotGroup);
            this.snapBlock(segment.from);
            this.pivotGroup.attach(this.blockMesh);
            segment.axis = axis;
            segment.angle = angle;
            segment.duration = fast ? 95 : 175;
        } else if (segment.type === 'fall') {
            segment.fromY = this.blockMesh.position.y;
            segment.duration = 380;
        } else if (segment.type === 'respawn') {
            this.snapBlock(segment.block);
            segment.duration = 260;
        } else if (segment.type === 'sink') {
            this.snapBlock(segment.block);
            segment.fromY = this.blockMesh.position.y;
            segment.duration = 450;
        }
        segment.elapsed = 0;
        this.current = segment;
        this.animating = true;
    }

    finishSegment(segment) {
        if (segment.type === 'roll') {
            this.snapBlock(segment.to);
            if (this.pivotGroup) {
                this.scene.remove(this.pivotGroup);
                this.pivotGroup = null;
            }
        } else if (segment.type === 'fall') {
            this.blockMesh.visible = false;
        } else if (segment.type === 'respawn') {
            this.snapBlock(segment.block);
        } else if (segment.type === 'sink') {
            this.blockMesh.position.y = segment.fromY - 1.7;
        }
        this.current = null;
        this.animating = false;
    }

    stepAnimation(dt) {
        if (!this.current) {
            if (!this.queue.length) return;
            this.startSegment(this.queue.shift());
        }
        const segment = this.current;
        segment.elapsed += dt;
        const p = Math.min(1, segment.elapsed / segment.duration);
        if (segment.type === 'roll') {
            const eased = 1 - Math.pow(1 - p, 2);
            this.pivotGroup.quaternion.setFromAxisAngle(segment.axis, segment.angle * eased);
        } else if (segment.type === 'fall') {
            this.blockMesh.position.y = segment.fromY - 4.5 * p * p;
            this.blockMesh.rotation.z = 0.6 * p;
        } else if (segment.type === 'respawn') {
            const s = 0.3 + 0.7 * (1 - Math.pow(1 - p, 3));
            const { size } = this.blockTransform(segment.block);
            this.blockMesh.scale.set(size[0] * s, size[1] * s, size[2] * s);
        } else if (segment.type === 'sink') {
            this.blockMesh.position.y = segment.fromY - 1.7 * p * p;
        }
        if (p >= 1) {
            this.blockMesh.rotation.set(0, 0, 0);
            this.finishSegment(segment);
        }
    }

    showHint(block, dir) {
        if (!this.available) return;
        this.hideHint();
        const { pos, size } = this.blockTransform(block);
        const vectors = {
            up: new THREE.Vector3(0, 0, -1), down: new THREE.Vector3(0, 0, 1),
            left: new THREE.Vector3(-1, 0, 0), right: new THREE.Vector3(1, 0, 0)
        };
        const origin = new THREE.Vector3(pos[0], size[1] + 0.55, pos[2]);
        this.hintArrow = new THREE.ArrowHelper(vectors[dir], origin, 1.35, 0x1e88e5, 0.42, 0.26);
        this.scene.add(this.hintArrow);
        this.hintUntil = performance.now() + 2600;
    }

    hideHint() {
        if (this.hintArrow) {
            this.scene.remove(this.hintArrow);
            this.hintArrow = null;
        }
    }
}

class BloxorzGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.state = null;
        this.elapsedMs = 0;
        this.timerStarted = false;
        this.submitted = true;
        this.generation = 0;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.BLOXORZ_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.initElements();
        this.board3d = new Board3D(this.boardElement, () => {
            this.noticeElement.textContent = t('webglFail');
        });
        this.initLanguage();
        const save = readStorage('save');
        if (isValidSavedGame(save)) this.restore(save);
        else this.deal(DEFAULT_MODE);
        this.syncModeButtons();
        this.render();
        this.loadRemoteLeaderboard();
        this.lastTick = performance.now();
        setInterval(() => this.tick(), 250);
    }

    get phase() { return this.state ? this.state.phase : 'playing'; }
    get seconds() { return Math.round(this.elapsedMs / 1000); }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.movesElement = $('movesCount');
        this.parElement = $('parCount');
        this.timeElement = $('timeCount');
        this.fallsElement = $('fallsCount');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalMoves = $('finalMoves');
        this.finalTime = $('finalTime');
        this.finalFalls = $('finalFalls');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.restartBtn = $('restartBtn');
        this.hintBtn = $('hintBtn');

        $('newGameBtn2').addEventListener('click', () => this.confirmNewGame());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.restartBtn.addEventListener('click', () => this.restart());
        this.hintBtn.addEventListener('click', () => this.showHint());
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        document.querySelectorAll('.dpad-btn').forEach(button => {
            button.addEventListener('pointerdown', event => {
                event.preventDefault();
                this.roll(button.dataset.dir);
            });
        });

        // Swipe on the board: dominant axis past a small threshold.
        let swipeStart = null;
        this.boardElement.addEventListener('pointerdown', event => {
            swipeStart = { x: event.clientX, y: event.clientY };
        });
        this.boardElement.addEventListener('pointerup', event => {
            if (!swipeStart) return;
            const dx = event.clientX - swipeStart.x;
            const dy = event.clientY - swipeStart.y;
            swipeStart = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            this.roll(Math.abs(dx) > Math.abs(dy)
                ? (dx > 0 ? 'right' : 'left')
                : (dy > 0 ? 'down' : 'up'));
        });
        this.boardElement.addEventListener('contextmenu', event => event.preventDefault());

        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            const keyDirs = {
                ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
                w: 'up', s: 'down', a: 'left', d: 'right',
                W: 'up', S: 'down', A: 'left', D: 'right'
            };
            if (keyDirs[event.key]) {
                event.preventDefault();
                this.roll(keyDirs[event.key]);
            } else if (event.key === 'h' || event.key === 'H') this.showHint();
            else if (event.key === 'r' || event.key === 'R') this.restart();
            else if (event.key === 'n' || event.key === 'N') this.confirmNewGame();
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) this.howToPlayDialog.showModal();
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (this.state && this.phase === 'playing' && this.state.moves === 0) {
            this.noticeElement.textContent = t('ready', this.state.level.optimal);
        }
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        this.mode = mode;
        this.generation++;
        this.submitted = true;
        this.elapsedMs = 0;
        this.timerStarted = false;
        this.state = newGame(mode);
        this.board3d.setLevel(this.state.level, this.state.block);
        this.save();
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready', this.state.level.optimal);
        this.render();
        this.loadRemoteLeaderboard();
    }

    restore(save) {
        this.mode = save.mode;
        this.generation++;
        this.state = {
            mode: save.mode,
            level: save.level,
            block: { ...save.block },
            moves: save.moves,
            falls: save.falls,
            phase: save.phase,
            lastDir: save.lastDir
        };
        this.elapsedMs = save.elapsedMs;
        this.timerStarted = save.moves > 0 && save.phase === 'playing';
        this.submitted = save.submitted !== false;
        this.board3d.setLevel(this.state.level, this.state.block);
        this.noticeElement.textContent = this.phase === 'won'
            ? t('won', this.state.moves, this.state.level.optimal)
            : this.state.moves === 0 ? t('ready', this.state.level.optimal) : '';
    }

    save() {
        if (!this.state) return;
        writeStorage('save', {
            version: 1,
            mode: this.state.mode,
            level: this.state.level,
            block: { ...this.state.block },
            moves: this.state.moves,
            falls: this.state.falls,
            phase: this.state.phase,
            lastDir: this.state.lastDir,
            elapsedMs: Math.round(this.elapsedMs),
            submitted: this.submitted
        });
    }

    tick() {
        const now = performance.now();
        const dt = now - this.lastTick;
        this.lastTick = now;
        if (this.timerStarted && this.phase === 'playing'
            && !this.gameScreen.classList.contains('hidden') && !document.hidden) {
            this.elapsedMs += dt;
            this.timeElement.textContent = formatTime(this.seconds);
        }
    }

    isInProgress() {
        return this.state && this.phase === 'playing' && this.state.moves > 0;
    }
    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) return;
        this.deal(this.mode);
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    restart() {
        if (this.phase !== 'playing') return;
        this.generation++;
        this.state = {
            ...this.state,
            block: { x: this.state.level.start.x, y: this.state.level.start.y, o: 0 },
            moves: 0, falls: 0, phase: 'playing', lastDir: null
        };
        this.elapsedMs = 0;
        this.timerStarted = false;
        this.board3d.setLevel(this.state.level, this.state.block);
        this.noticeElement.textContent = t('ready', this.state.level.optimal);
        this.save();
        this.render();
    }

    roll(dir) {
        if (this.phase !== 'playing' || !DIRS.includes(dir)) return;
        this.board3d.hideHint();
        const fromBlock = { ...this.state.block };
        const { state, event } = applyRoll(this.state, dir);
        if (event === 'ignored') return;
        this.state = state;
        this.timerStarted = true;
        // Visuals catch up with the already-applied logical state.
        this.board3d.queueRoll(fromBlock, dir, BloxorzLogic.rollBlock);
        if (event === 'fell') {
            this.board3d.queueFall();
            this.board3d.queueRespawn(this.state.block);
            this.noticeElement.textContent = t('fell');
        } else if (event === 'won') {
            this.board3d.queueSink(this.state.block);
            this.noticeElement.textContent = t('won', this.state.moves, this.state.level.optimal);
            this.submitted = false;
        } else {
            this.noticeElement.textContent = '';
        }
        this.save();
        this.render();
        if (event === 'won') {
            const gen = this.generation;
            delay(1100).then(() => { if (gen === this.generation) this.showResult(); });
        }
    }

    showHint() {
        if (this.phase !== 'playing') return;
        const dir = hint(this.state);
        if (!dir) return;
        this.board3d.showHint(this.state.block, dir);
        this.noticeElement.textContent = t('hintShown', t('dirNames')[dir]);
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
    }

    showResult() {
        const won = this.phase === 'won';
        this.resultTitle.textContent = won
            ? t('won', this.state.moves, this.state.level.optimal) : t('inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalMoves.textContent = this.state ? this.state.moves : 0;
        this.finalTime.textContent = formatTime(this.seconds);
        this.finalFalls.textContent = this.state ? this.state.falls : 0;
        this.renderLeaderboard();

        const awaitingName = won && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', won);
        if (awaitingName) this.playerNameInput.focus();
        else (won ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.phase !== 'won' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            moves: this.state.moves, seconds: this.seconds
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.moves, result.seconds);
        this.save();
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) this.renderLeaderboard();
    }

    renderLeaderboard() {
        if (!this.leaderboardEntries) return;
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', entry.moves, entry.seconds);
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
        this.board3d.resize();
    }

    render() {
        if (!this.state) return; // language init renders before the first deal
        this.movesElement.textContent = this.state.moves;
        this.parElement.textContent = this.state.level.optimal;
        this.timeElement.textContent = formatTime(this.seconds);
        this.fallsElement.textContent = this.state.falls;
        this.restartBtn.disabled = this.phase !== 'playing';
        this.hintBtn.disabled = this.phase !== 'playing';
        this.statusElement.textContent = t('status', this.state.moves, this.state.falls);
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new BloxorzGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
