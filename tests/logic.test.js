const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const quantile = (values, p) => values.slice().sort((a, b) => a - b)[Math.floor(p * values.length)];

// Hand-built level: full 5x5 floor, start (0,2), goal (4,2).
function openLevel() {
    return {
        cols: 5, rows: 5,
        tiles: new Array(25).fill(true),
        start: { x: 0, y: 2 }, goal: { x: 4, y: 2 }, optimal: 5
    };
}

test('modes: normal 6x8 par 8-14, hard 9x11 par 16-26', () => {
    assert.deepEqual({ ...L.MODES.normal },
        { cols: 6, rows: 8, minOptimal: 8, maxOptimal: 14, extra: 0.14, minDist: 4 });
    assert.deepEqual({ ...L.MODES.hard },
        { cols: 9, rows: 11, minOptimal: 16, maxOptimal: 26, extra: 0.10, minDist: 7 });
});

test('roll transitions: standing to lying and back, all four directions', () => {
    const stand = { x: 3, y: 3, o: 0 };
    assert.deepEqual(L.rollBlock(stand, 'right'), { x: 4, y: 3, o: 1 });
    assert.deepEqual(L.rollBlock(stand, 'left'), { x: 1, y: 3, o: 1 });
    assert.deepEqual(L.rollBlock(stand, 'down'), { x: 3, y: 4, o: 2 });
    assert.deepEqual(L.rollBlock(stand, 'up'), { x: 3, y: 1, o: 2 });
    // Lying along x: roll along the axis stands it up, sideways stays lying.
    const lieX = { x: 3, y: 3, o: 1 };
    assert.deepEqual(L.rollBlock(lieX, 'right'), { x: 5, y: 3, o: 0 });
    assert.deepEqual(L.rollBlock(lieX, 'left'), { x: 2, y: 3, o: 0 });
    assert.deepEqual(L.rollBlock(lieX, 'down'), { x: 3, y: 4, o: 1 });
    assert.deepEqual(L.rollBlock(lieX, 'up'), { x: 3, y: 2, o: 1 });
    // Lying along y.
    const lieY = { x: 3, y: 3, o: 2 };
    assert.deepEqual(L.rollBlock(lieY, 'down'), { x: 3, y: 5, o: 0 });
    assert.deepEqual(L.rollBlock(lieY, 'up'), { x: 3, y: 2, o: 0 });
    assert.deepEqual(L.rollBlock(lieY, 'right'), { x: 4, y: 3, o: 2 });
    assert.deepEqual(L.rollBlock(lieY, 'left'), { x: 2, y: 3, o: 2 });
    // Every roll is undone by the opposite roll.
    for (const block of [stand, lieX, lieY]) {
        for (const dir of L.DIRS) {
            const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' }[dir];
            assert.deepEqual(L.rollBlock(L.rollBlock(block, dir), opposite), block);
        }
    }
});

test('support and goal: every covered cell needs a tile, goal needs standing', () => {
    const level = openLevel();
    assert.ok(L.isSupported(level, { x: 0, y: 2, o: 0 }));
    assert.ok(!L.isSupported(level, { x: 4, y: 2, o: 1 })); // hangs off the edge
    level.tiles[2 * 5 + 2] = false;
    assert.ok(!L.isSupported(level, { x: 2, y: 2, o: 0 }));
    assert.ok(!L.isSupported(level, { x: 1, y: 2, o: 1 })); // covers the hole
    assert.ok(L.isGoal(openLevel(), { x: 4, y: 2, o: 0 }));
    assert.ok(!L.isGoal(openLevel(), { x: 3, y: 2, o: 1 })); // lying across the goal
});

test('solver: optimal count and hint direction on an open floor', () => {
    const level = openLevel();
    const solved = L.solve(level);
    // Straight right x3 ends lying across the goal, so the optimum detours:
    // e.g. R,R,U,R,D stands on (4,2) in 5. Verify by replaying hints.
    let state = { mode: 'normal', level, block: { x: 0, y: 2, o: 0 }, moves: 0, falls: 0, phase: 'playing', lastDir: null };
    for (let i = 0; i < solved.optimal; i++) {
        const dir = L.hint(state);
        assert.ok(L.DIRS.includes(dir));
        const result = L.applyRoll(state, dir);
        assert.notEqual(result.event, 'fell');
        state = result.state;
    }
    assert.equal(state.phase, 'won');
    assert.equal(state.moves, solved.optimal);
});

test('applyRoll: fall resets to start and counts move + fall; win ends the game', () => {
    const level = openLevel();
    let state = { mode: 'normal', level, block: { x: 0, y: 2, o: 0 }, moves: 0, falls: 0, phase: 'playing', lastDir: null };
    let result = L.applyRoll(state, 'left'); // off the board
    assert.equal(result.event, 'fell');
    assert.deepEqual(result.state.block, { x: 0, y: 2, o: 0 });
    assert.equal(result.state.moves, 1);
    assert.equal(result.state.falls, 1);
    assert.equal(result.state.phase, 'playing');

    state = { ...state, block: { x: 3, y: 1, o: 2 } }; // lying above the goal column
    result = L.applyRoll(state, 'right'); // lying (4,1)-(4,2): covers goal, not standing
    assert.equal(result.event, 'moved');
    result = L.applyRoll(result.state, 'down'); // stands on (4,3)? no: o=2 down -> (4,3) standing
    assert.equal(result.event, 'moved');

    state = { ...state, block: { x: 4, y: 0, o: 2 } };
    result = L.applyRoll(state, 'down'); // stands on (4,2) = goal
    assert.equal(result.event, 'won');
    assert.equal(result.state.phase, 'won');
    assert.equal(L.applyRoll(result.state, 'left').event, 'ignored');
    assert.equal(L.applyRoll(state, 'north').event, 'ignored');
});

test('generated levels: 1000 per mode, all solvable with optimum in band', () => {
    for (const mode of ['normal', 'hard']) {
        const spec = L.MODES[mode];
        const rng = L.mulberry32(20261225);
        const optimals = [];
        const tileCounts = [];
        for (let i = 0; i < 1000; i++) {
            const level = L.generateLevel(mode, rng);
            assert.equal(level.cols, spec.cols);
            assert.equal(level.rows, spec.rows);
            assert.ok(level.optimal >= spec.minOptimal && level.optimal <= spec.maxOptimal,
                `${mode} optimal ${level.optimal} in band`);
            const solved = L.solve(level);
            assert.ok(solved, `${mode} level solvable`);
            assert.equal(solved.optimal, level.optimal);
            assert.ok(L.isValidLevel(level, mode));
            optimals.push(level.optimal);
            tileCounts.push(level.tiles.filter(Boolean).length);
        }
        // Bands fixed from the 2026-12-25 simulation; medians must stay central.
        const median = quantile(optimals, 0.5);
        if (mode === 'normal') {
            assert.ok(median >= 10 && median <= 12, `normal median ${median}`);
            assert.ok(quantile(tileCounts, 0.5) >= 28 && quantile(tileCounts, 0.5) <= 38);
        } else {
            assert.ok(median >= 19 && median <= 22, `hard median ${median}`);
            assert.ok(quantile(tileCounts, 0.5) >= 55 && quantile(tileCounts, 0.5) <= 70);
        }
        // Optima spread across the band, not piled at one end.
        assert.ok(new Set(optimals).size >= (mode === 'normal' ? 6 : 10));
    }
});

test('hint always makes optimal progress on generated levels', () => {
    for (const mode of ['normal', 'hard']) {
        const rng = L.mulberry32(99);
        for (let game = 0; game < 50; game++) {
            let state = L.newGame(mode, rng);
            const par = state.level.optimal;
            for (let i = 0; i < par; i++) {
                const result = L.applyRoll(state, L.hint(state));
                assert.notEqual(result.event, 'fell');
                state = result.state;
            }
            assert.equal(state.phase, 'won');
            assert.equal(state.moves, par);
            assert.equal(state.falls, 0);
        }
    }
});

test('saved game validation accepts a real save and rejects tampering', () => {
    const state = L.newGame('normal', L.mulberry32(5));
    const save = {
        version: 1, mode: state.mode, level: state.level, block: state.block,
        moves: 3, falls: 1, phase: 'playing', lastDir: 'right',
        elapsedMs: 42000, submitted: true
    };
    assert.ok(L.isValidSavedGame(save));
    assert.ok(!L.isValidSavedGame({ ...save, version: 2 }));
    assert.ok(!L.isValidSavedGame({ ...save, mode: 'hard' })); // level size mismatch
    assert.ok(!L.isValidSavedGame({ ...save, moves: -1 }));
    assert.ok(!L.isValidSavedGame({ ...save, elapsedMs: -5 }));
    assert.ok(!L.isValidSavedGame({ ...save, phase: 'won' })); // not standing on goal
    const lying = { ...save, block: { x: save.level.goal.x, y: save.level.goal.y, o: 1 } };
    assert.ok(!L.isValidSavedGame(lying) || L.isSupported(save.level, lying.block));
    const tampered = JSON.parse(JSON.stringify(save));
    tampered.level.optimal += 1;
    assert.ok(!L.isValidSavedGame(tampered)); // re-solve catches the lie
    const noGoalTile = JSON.parse(JSON.stringify(save));
    noGoalTile.level.tiles[noGoalTile.level.goal.y * noGoalTile.level.cols + noGoalTile.level.goal.x] = false;
    assert.ok(!L.isValidSavedGame(noGoalTile));
});

test('leaderboard: fewest moves, then fastest, per mode, capped at 20', () => {
    const entry = (name, mode, moves, seconds, timestamp) =>
        ({ name, mode, moves, seconds, date: new Date(timestamp).toISOString(), timestamp });
    const entries = L.normalizeEntries([
        entry('a', 'normal', 12, 60, 1),
        entry('b', 'normal', 10, 90, 2),
        entry('c', 'normal', 10, 45, 3),
        entry('d', 'normal', 10, 45, 4),
        entry('h', 'hard', 20, 120, 5),
        entry('x', 'easy', 1, 1, 6),
        entry('y', 'normal', 0, 10, 7),
        null, 'junk'
    ]);
    assert.deepEqual(entries.map(e => e.name), ['d', 'c', 'b', 'a', 'h']);
    assert.deepEqual(L.entriesForMode(entries, 'hard').map(e => e.name), ['h']);

    let many = [];
    for (let i = 0; i < 30; i++) many = L.addLeaderboardEntry(many, entry('p' + i, 'normal', 10 + i, 60, i + 1));
    assert.equal(L.entriesForMode(many, 'normal').length, 20);
    assert.equal(L.entriesForMode(many, 'normal')[0].moves, 10);
});

test('player names are sanitised like the server', () => {
    assert.equal(L.sanitizePlayerName('  민수  '), '민수');
    assert.equal(L.sanitizePlayerName('a\u0000b\nc'), 'a b c');
    assert.equal(L.sanitizePlayerName('x'.repeat(40)).length, 12);
    assert.equal(L.sanitizePlayerName(42), '');
    assert.equal(L.normalizeEntries([
        { name: '', mode: 'normal', moves: 9, seconds: 30, timestamp: 1 }
    ])[0].name, '익명');
});
