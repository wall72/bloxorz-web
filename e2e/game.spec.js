const { test, expect } = require('@playwright/test');
const L = require('../logic.js');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.BLOXORZ_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(async () => {
    expect(test.info().errors).toEqual([]);
});

function seedSave(state, overrides = {}) {
    return {
        version: 1, mode: state.mode, level: state.level, block: state.block,
        moves: state.moves, falls: state.falls, phase: state.phase,
        lastDir: state.lastDir, elapsedMs: 0, submitted: true, ...overrides
    };
}

async function seed(page, save) {
    await page.addInitScript(value => {
        localStorage.setItem('bloxorz-save', JSON.stringify(value));
    }, save);
}

const KEY_FOR_DIR = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

// Optimal direction sequence from the start, via the BFS hint.
function optimalSequence(state) {
    const dirs = [];
    let current = state;
    while (current.phase === 'playing') {
        const dir = L.hint(current);
        dirs.push(dir);
        current = L.applyRoll(current, dir).state;
    }
    return dirs;
}

test('deals a normal level: 3D canvas renders, stats and par shown, v1 shell cache', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(1));
    await seed(page, seedSave(state));
    await page.goto('/');
    await expect(page.locator('#board canvas')).toBeVisible();
    await expect(page.locator('#movesCount')).toHaveText('0');
    await expect(page.locator('#parCount')).toHaveText(String(state.level.optimal));
    await expect(page.locator('#fallsCount')).toHaveText('0');
    await expect(page.locator('#timeCount')).toHaveText('0:00');
    await expect(page.locator('.dpad-btn')).toHaveCount(4);
    // The WebGL canvas actually drew something (screenshot is not a blank panel).
    await page.waitForTimeout(600);
    const shot = await page.locator('#board').screenshot();
    expect(shot.length).toBeGreaterThan(8000);
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'bloxorz-v1'");
    expect(sw).toContain('three.min.js');
    expect(sw).toContain('apple-touch-icon.png');
});

test('arrow keys and d-pad roll the block; a fall resets and counts', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(2));
    await seed(page, seedSave(state));
    await page.goto('/');
    await expect(page.locator('#board canvas')).toBeVisible();

    // First optimal move by keyboard.
    const first = L.hint(state);
    await page.keyboard.press(KEY_FOR_DIR[first]);
    await expect(page.locator('#movesCount')).toHaveText('1');
    await expect(page.locator('#fallsCount')).toHaveText('0');

    // Restart, then roll off the board with the d-pad: find a falling direction.
    await page.locator('#restartBtn').click();
    await expect(page.locator('#movesCount')).toHaveText('0');
    const falling = L.DIRS.find(dir => L.applyRoll(state, dir).event === 'fell');
    expect(falling).toBeTruthy();
    await page.locator(`.dpad-btn[data-dir="${falling}"]`).dispatchEvent('pointerdown');
    await expect(page.locator('#movesCount')).toHaveText('1');
    await expect(page.locator('#fallsCount')).toHaveText('1');
    await expect(page.locator('#notice')).toContainText('fell');
});

test('hint button names an optimal direction', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(3));
    await seed(page, seedSave(state));
    await page.goto('/');
    await page.locator('#hintBtn').click();
    await expect(page.locator('#notice')).toContainText(`roll ${L.hint(state)}`);
});

test('hard mode deals a 9x11 level with par in band', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(4));
    await seed(page, seedSave(state));
    await page.goto('/');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    const par = Number(await page.locator('#parCount').textContent());
    expect(par).toBeGreaterThanOrEqual(16);
    expect(par).toBeLessThanOrEqual(26);
    await expect(page.locator('#movesCount')).toHaveText('0');
});

test('saved game restores, optimal play clears, record saves', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(5));
    // Seed mid-game: two optimal moves already played, 42s on the clock.
    let mid = state;
    for (let i = 0; i < 2; i++) mid = L.applyRoll(mid, L.hint(mid)).state;
    await seed(page, seedSave(mid, { elapsedMs: 42000, submitted: false }));
    await page.goto('/');
    await expect(page.locator('#movesCount')).toHaveText('2');
    await expect(page.locator('#timeCount')).toHaveText(/0:4\d/);

    for (const dir of optimalSequence(mid)) {
        await page.keyboard.press(KEY_FOR_DIR[dir]);
    }
    await expect(page.locator('#movesCount')).toHaveText(String(state.level.optimal));
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#finalMoves')).toHaveText(String(state.level.optimal));
    await expect(page.locator('#nameForm')).toBeVisible();

    await page.locator('#playerName').fill('민수');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('#leaderboardEntries')).toContainText('민수');
    await expect(page.locator('#leaderboardEntries'))
        .toContainText(`${state.level.optimal} moves`);
    const stored = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('bloxorz-leaderboard')));
    expect(stored[0].name).toBe('민수');
    expect(stored[0].moves).toBe(state.level.optimal);
});

test('records screen, language toggle and how-to-play dialog', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(6));
    await seed(page, seedSave(state));
    await page.goto('/');
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await expect(page.locator('#resultTitle')).toHaveText('In Progress');
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();

    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#newGameBtn2')).toHaveText('새 게임');
    await expect(page.locator('#hintBtn')).toHaveText('힌트');

    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await expect(page.locator('#howToPlayDialog')).toContainText('굴리기');
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});
