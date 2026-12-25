// Bloxorz logic: pure functions shared by the browser game and the node tests.
// Classic Bloxorz: a 1x1x2 block rolls on a tile board; stand it upright on
// the goal hole to clear. Rolling so any part of the block hangs over empty
// space (or off the board) makes it fall: the block resets to the start tile,
// the fall is counted, and the move counter and timer keep running.
// One move = one roll, including a roll that falls.
//
// Fair levels, by construction + solver: a self-avoiding random walk of the
// block carves the tile corridor (rolls that would touch the existing path
// are heavily penalised, so the corridor stays thin and shortcuts stay rare),
// a few branch tiles are sprinkled on, and a BFS solver then verifies the
// level. A level is dealt only when the BFS optimal solution length lies in
// the mode band (normal 8-14 moves, hard 16-26), with a per-level target
// drawn uniformly from the band so dealt optima spread across it instead of
// piling up at the low end. Every dealt level is therefore solvable, and the
// leaderboard (fewest moves, then fastest time) compares like with like.
//
// v1 tiles: plain tiles + goal hole only. No fragile tiles, switches or
// split block (classic Bloxorz extras) yet; they can join later without
// changing the record format.
(function (root, factory) {
    const api = factory();
    root.BloxorzLogic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
    const MODES = {
        normal: { cols: 6, rows: 8, minOptimal: 8, maxOptimal: 14, extra: 0.14, minDist: 4 },
        hard: { cols: 9, rows: 11, minOptimal: 16, maxOptimal: 26, extra: 0.10, minDist: 7 }
    };
    const DIRS = ['up', 'down', 'left', 'right'];
    const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20; // per mode
    const MAX_MOVES = 100000;
    const MAX_SECONDS = 86400;

    function mulberry32(seed) {
        let a = seed | 0;
        return function () {
            a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    // Block state {x, y, o}: o=0 standing on (x,y); o=1 lying along x,
    // covering (x,y),(x+1,y); o=2 lying along y, covering (x,y),(x,y+1).
    // (x,y) is always the left/top cell. Board y grows downwards ('down'
    // rolls towards larger y), matching screen directions.
    function blockCells(block) {
        if (block.o === 0) return [[block.x, block.y]];
        if (block.o === 1) return [[block.x, block.y], [block.x + 1, block.y]];
        return [[block.x, block.y], [block.x, block.y + 1]];
    }

    function rollBlock(block, dir) {
        const { x, y, o } = block;
        if (o === 0) {
            if (dir === 'left') return { x: x - 2, y, o: 1 };
            if (dir === 'right') return { x: x + 1, y, o: 1 };
            if (dir === 'up') return { x, y: y - 2, o: 2 };
            return { x, y: y + 1, o: 2 };
        }
        if (o === 1) {
            if (dir === 'left') return { x: x - 1, y, o: 0 };
            if (dir === 'right') return { x: x + 2, y, o: 0 };
            if (dir === 'up') return { x, y: y - 1, o: 1 };
            return { x, y: y + 1, o: 1 };
        }
        if (dir === 'up') return { x, y: y - 1, o: 0 };
        if (dir === 'down') return { x, y: y + 2, o: 0 };
        if (dir === 'left') return { x: x - 1, y, o: 2 };
        return { x: x + 1, y, o: 2 };
    }

    function isSupported(level, block) {
        return blockCells(block).every(([cx, cy]) =>
            cx >= 0 && cy >= 0 && cx < level.cols && cy < level.rows
            && level.tiles[cy * level.cols + cx]);
    }

    function isGoal(level, block) {
        return block.o === 0 && block.x === level.goal.x && block.y === level.goal.y;
    }

    // BFS from a block position to standing on the goal. Returns the optimal
    // move count and one optimal first direction (for hints), or null.
    function solveFrom(level, block) {
        const key = b => (b.y * level.cols + b.x) * 3 + b.o;
        const start = { x: block.x, y: block.y, o: block.o };
        if (isGoal(level, start)) return { optimal: 0, firstDir: null };
        const dist = new Map([[key(start), 0]]);
        const first = new Map();
        const queue = [start];
        for (let qi = 0; qi < queue.length; qi++) {
            const cur = queue[qi];
            const d = dist.get(key(cur));
            for (const dir of DIRS) {
                const next = rollBlock(cur, dir);
                if (!isSupported(level, next) || dist.has(key(next))) continue;
                dist.set(key(next), d + 1);
                first.set(key(next), d === 0 ? dir : first.get(key(cur)));
                if (isGoal(level, next)) {
                    return { optimal: d + 1, firstDir: first.get(key(next)) };
                }
                queue.push(next);
            }
        }
        return null;
    }

    function solve(level) {
        return solveFrom(level, { x: level.start.x, y: level.start.y, o: 0 });
    }

    // One generation attempt: self-avoiding walk carving a corridor.
    // Returns a candidate level or null.
    function carveCandidate(spec, target, rng) {
        const sx = Math.floor(rng() * spec.cols);
        const sy = Math.floor(rng() * spec.rows);
        let block = { x: sx, y: sy, o: 0 };
        const tiles = new Array(spec.cols * spec.rows).fill(false);
        const mark = b => blockCells(b).forEach(([cx, cy]) => { tiles[cy * spec.cols + cx] = true; });
        mark(block);
        let steps = Math.round(target * (1.7 + rng() * 1.1));
        if (steps % 2) steps++; // even steps end standing, like the start
        let last = null;
        for (let i = 0; i < steps; i++) {
            const current = new Set(blockCells(block).map(([cx, cy]) => cy * spec.cols + cx));
            const options = [];
            for (const dir of DIRS) {
                const next = rollBlock(block, dir);
                const cells = blockCells(next);
                if (!cells.every(([cx, cy]) =>
                    cx >= 0 && cy >= 0 && cx < spec.cols && cy < spec.rows)) continue;
                const fresh = cells.filter(([cx, cy]) => !tiles[cy * spec.cols + cx]).length;
                // Touching the existing path (other than under the block) opens
                // shortcuts; penalise it hard so the corridor stays thin.
                let touch = 0;
                for (const [cx, cy] of cells) {
                    if (tiles[cy * spec.cols + cx]) continue;
                    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const nx = cx + dx, ny = cy + dy;
                        if (nx >= 0 && ny >= 0 && nx < spec.cols && ny < spec.rows
                            && tiles[ny * spec.cols + nx] && !current.has(ny * spec.cols + nx)) touch++;
                    }
                }
                const reverse = last && dir === OPPOSITE[last];
                options.push({ dir, weight: (reverse ? 0.05 : 1) * (1 + fresh * 1.5) * Math.pow(0.18, touch) });
            }
            if (!options.length) return null;
            let total = options.reduce((sum, o) => sum + o.weight, 0);
            let r = rng() * total;
            let pick = options[0].dir;
            for (const option of options) {
                r -= option.weight;
                if (r <= 0) { pick = option.dir; break; }
            }
            block = rollBlock(block, pick);
            last = pick;
            mark(block);
        }
        if (block.o !== 0) return null;
        const goal = { x: block.x, y: block.y };
        if (Math.abs(goal.x - sx) + Math.abs(goal.y - sy) < spec.minDist) return null;
        // Sprinkle branch tiles next to the corridor for manoeuvring room.
        const snapshot = tiles.slice();
        for (let y = 0; y < spec.rows; y++) {
            for (let x = 0; x < spec.cols; x++) {
                if (snapshot[y * spec.cols + x]) continue;
                const adjacent = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
                    const nx = x + dx, ny = y + dy;
                    return nx >= 0 && ny >= 0 && nx < spec.cols && ny < spec.rows
                        && snapshot[ny * spec.cols + nx];
                });
                if (adjacent && rng() < spec.extra) tiles[y * spec.cols + x] = true;
            }
        }
        return { cols: spec.cols, rows: spec.rows, tiles, start: { x: sx, y: sy }, goal };
    }

    // Deals a level whose BFS optimum is in the mode band, aiming at a target
    // drawn uniformly from the band. Keeps the closest in-band candidate seen
    // and returns it once the attempt budget is spent, so generation is fast
    // (a few ms) and effectively never fails; the fallback loop only guards
    // against a pathological rng stream.
    function generateLevel(mode, rng = Math.random) {
        const spec = MODES[mode];
        if (!spec) throw new Error(`unknown mode: ${mode}`);
        const target = spec.minOptimal
            + Math.floor(rng() * (spec.maxOptimal - spec.minOptimal + 1));
        let best = null;
        for (let attempt = 0; attempt < 2000; attempt++) {
            const level = carveCandidate(spec, target, rng);
            if (!level) continue;
            const solved = solve(level);
            if (!solved) continue; // cannot happen by construction, belt and braces
            const optimal = solved.optimal;
            if (optimal < spec.minOptimal || optimal > spec.maxOptimal) continue;
            level.optimal = optimal;
            if (Math.abs(optimal - target) <= 1) return level;
            if (!best || Math.abs(optimal - target) < Math.abs(best.optimal - target)) best = level;
            if (attempt > 120) return best;
        }
        if (best) return best;
        throw new Error(`could not generate a ${mode} level`);
    }

    function newGame(mode, rng = Math.random) {
        const level = generateLevel(mode, rng);
        return {
            mode,
            level,
            block: { x: level.start.x, y: level.start.y, o: 0 },
            moves: 0,
            falls: 0,
            phase: 'playing', // 'playing' | 'won'
            lastDir: null
        };
    }

    // Applies one roll immediately. Events: 'moved', 'fell' (block reset to
    // start), 'won', 'ignored' (game already over / bad direction).
    function applyRoll(state, dir) {
        if (state.phase !== 'playing' || !DIRS.includes(dir)) {
            return { state, event: 'ignored' };
        }
        const next = {
            ...state,
            block: rollBlock(state.block, dir),
            moves: state.moves + 1,
            lastDir: dir
        };
        if (!isSupported(state.level, next.block)) {
            next.block = { x: state.level.start.x, y: state.level.start.y, o: 0 };
            next.falls = state.falls + 1;
            return { state: next, event: 'fell' };
        }
        if (isGoal(state.level, next.block)) {
            next.phase = 'won';
            return { state: next, event: 'won' };
        }
        return { state: next, event: 'moved' };
    }

    // BFS hint: an optimal next direction from the current position.
    function hint(state) {
        if (state.phase !== 'playing') return null;
        const solved = solveFrom(state.level, state.block);
        return solved ? solved.firstDir : null;
    }

    function isValidLevel(level, mode) {
        const spec = MODES[mode];
        if (!spec || !level || typeof level !== 'object') return false;
        if (level.cols !== spec.cols || level.rows !== spec.rows) return false;
        if (!Array.isArray(level.tiles) || level.tiles.length !== spec.cols * spec.rows
            || !level.tiles.every(tile => typeof tile === 'boolean')) return false;
        const inBounds = p => p && Number.isInteger(p.x) && Number.isInteger(p.y)
            && p.x >= 0 && p.y >= 0 && p.x < spec.cols && p.y < spec.rows;
        if (!inBounds(level.start) || !inBounds(level.goal)) return false;
        if (level.start.x === level.goal.x && level.start.y === level.goal.y) return false;
        if (!level.tiles[level.start.y * spec.cols + level.start.x]
            || !level.tiles[level.goal.y * spec.cols + level.goal.x]) return false;
        if (!Number.isInteger(level.optimal)
            || level.optimal < spec.minOptimal || level.optimal > spec.maxOptimal) return false;
        const solved = solve(level);
        return Boolean(solved) && solved.optimal === level.optimal;
    }

    // Saved games are validated hard (including re-solving the level) so a
    // corrupt or hand-edited save can never wedge the game.
    function isValidSavedGame(save) {
        if (!save || typeof save !== 'object' || save.version !== 1) return false;
        if (!Object.prototype.hasOwnProperty.call(MODES, save.mode)) return false;
        if (!isValidLevel(save.level, save.mode)) return false;
        const block = save.block;
        if (!block || !Number.isInteger(block.x) || !Number.isInteger(block.y)
            || ![0, 1, 2].includes(block.o)) return false;
        if (!isSupported(save.level, block)) return false;
        if (!Number.isInteger(save.moves) || save.moves < 0 || save.moves > MAX_MOVES) return false;
        if (!Number.isInteger(save.falls) || save.falls < 0 || save.falls > MAX_MOVES) return false;
        if (!Number.isFinite(save.elapsedMs) || save.elapsedMs < 0
            || save.elapsedMs > MAX_SECONDS * 1000) return false;
        if (!['playing', 'won'].includes(save.phase)) return false;
        if ((save.phase === 'won') !== isGoal(save.level, block)) return false;
        if (save.lastDir !== null && !DIRS.includes(save.lastDir)) return false;
        return true;
    }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }

    function isValidEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.moves) && entry.moves >= 1 && entry.moves <= MAX_MOVES
            && Number.isInteger(entry.seconds) && entry.seconds >= 0 && entry.seconds <= MAX_SECONDS
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }

    // Fewest moves first, then fastest time, then newest.
    function compareEntries(a, b) {
        return (a.moves - b.moves) || (a.seconds - b.seconds) || (b.timestamp - a.timestamp);
    }

    function normalizeEntries(entries) {
        const clean = (Array.isArray(entries) ? entries : []).filter(isValidEntry)
            .map(entry => ({
                name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME,
                mode: entry.mode, moves: entry.moves, seconds: entry.seconds,
                date: typeof entry.date === 'string' ? entry.date : new Date(entry.timestamp).toISOString(),
                timestamp: entry.timestamp
            })).sort(compareEntries);
        const result = [];
        for (const mode of Object.keys(MODES)) {
            result.push(...clean.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return result;
    }

    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(entry => entry.mode === mode);
    }

    function addLeaderboardEntry(entries, entry) {
        return normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
    }

    return {
        MODES, DIRS, DEFAULT_PLAYER_NAME, NAME_MAX, LEADERBOARD_LIMIT,
        MAX_MOVES, MAX_SECONDS, mulberry32, blockCells, rollBlock,
        isSupported, isGoal, solveFrom, solve, generateLevel, newGame,
        applyRoll, hint, isValidLevel, isValidSavedGame,
        sanitizePlayerName, isValidEntry, compareEntries, normalizeEntries,
        entriesForMode, addLeaderboardEntry
    };
});
