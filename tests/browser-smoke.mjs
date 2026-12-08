/**
 * Browser smoke test: plays Level 1 in a real (headless) Chrome with real
 * mouse clicks, takes screenshots, and fails on console errors.
 *
 *   CHROME_PATH=/path/to/chrome node tests/browser-smoke.mjs
 *
 * Optional: needs a local Chrome/Chromium. Not part of `npm test`.
 * Screenshots go to test-output/.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 4100;
const BASE = `http://localhost:${PORT}`;
const OUT = new URL('../test-output/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ['scripts/dev-server.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: String(PORT), SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SCORE_COOLDOWN_MS: '0' },
  stdio: 'pipe'
});
await new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('dev server') && resolve()));

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`[pageerror] ${err.message}`));
page.on('requestfailed', (req) => problems.push(`[requestfailed] ${req.url()} ${req.failure()?.errorText}`));

const step = (name) => console.log(`- ${name}`);
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const wait = (ms) => page.waitForTimeout(ms);
let failures = 0;
const check = (ok, message) => {
  console.log(`  ${ok ? 'ok ' : 'FAIL'} ${message}`);
  if (!ok) failures += 1;
};

try {
  step('load title screen');
  await page.goto(`${BASE}/?debug`);
  await page.waitForSelector('#screen-start:not([hidden])', { timeout: 45000 });
  await wait(1500);
  await shot('01-title');

  step('claim a nickname and open Level 1');
  await page.fill('#nickname', 'TestKai');
  await page.click('#btn-play');
  await page.waitForSelector('#screen-levels:not([hidden])');
  await shot('02-levels');
  await page.click('#level-list .level-card:first-child button');
  await page.waitForSelector('#card-intro:not([hidden])');
  await shot('03-intro');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#hud:not([hidden])');
  await wait(1200);
  await shot('04-playing');

  step('WASD walks the player; Esc pauses');
  const before = await page.evaluate(() => ({ ...EcoSortDebug.game.camera.object3D.position }));
  await page.keyboard.down('KeyW');
  await wait(700);
  await page.keyboard.up('KeyW');
  await wait(300);
  const after = await page.evaluate(() => ({ ...EcoSortDebug.game.camera.object3D.position }));
  check(before.z - after.z > 0.4, `pressing W moved the player forward ${(before.z - after.z).toFixed(2)} m`);
  await page.keyboard.press('Escape');
  await wait(200);
  check(await page.isVisible('#panel-menu'), 'Esc opens the pause menu');
  const clockBefore = await page.evaluate(() => EcoSortDebug.game.run.clockMs);
  await wait(600);
  check(clockBefore === await page.evaluate(() => EcoSortDebug.game.run.clockMs), 'the game clock is paused while the menu is open');
  await page.keyboard.press('Escape');
  await wait(200);
  check(!(await page.isVisible('#panel-menu')), 'Esc again resumes');

  step('Sound button switches sound off and on (and remembers it)');
  check((await page.textContent('#btn-sound')) === 'Sound: On', 'sound starts on');
  await page.click('#btn-sound');
  check((await page.textContent('#btn-sound')) === 'Sound: Off', 'sound off');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ecosort.settings')).sound === false), 'setting saved on this device');
  await page.click('#btn-sound');
  check((await page.textContent('#btn-sound')) === 'Sound: On', 'sound back on');

  step('Trash-pedia opens with Tab and pauses the game');
  await page.keyboard.press('Tab');
  await page.waitForSelector('#panel-pedia:not([hidden])');
  check((await page.textContent('#pedia-count')) === '0 of 32 discovered', `fresh player: "${await page.textContent('#pedia-count')}"`);
  check((await page.$$eval('#pedia-body .pedia-separate .pedia-entry', (e) => e.length)) === 3, 'Handled separately section lists 3 waste types');
  const pausedAt = await page.evaluate(() => EcoSortDebug.game.run.clockMs);
  await wait(500);
  check(pausedAt === await page.evaluate(() => EcoSortDebug.game.run.clockMs), 'game clock is paused while the Trash-pedia is open');
  await page.keyboard.press('Tab');
  await wait(200);
  check(!(await page.isVisible('#panel-pedia')) && await page.evaluate(() => EcoSortDebug.game.state === 'playing'), 'Tab again closes it and play resumes');

  const items = await page.evaluate(() => EcoSortDebug.game.run.items.map((i) => {
    const el = EcoSortDebug.game.run.itemEls.get(i.id);
    return { id: i.id, name: i.name, bin: i.bin, x: el.object3D.position.x, z: el.object3D.position.z };
  }));
  check(items.length === 5, `Level 1 has 5 items: ${items.map((i) => i.id).join(', ')}`);
  const bins = new Set(items.map((i) => i.bin));
  check(bins.size >= 3, `items come from at least 3 bins (${[...bins].join(', ')})`);

  step('a drag must not pick anything up (tried on every item)');
  // Regression test: A-Frame's synthetic mouse events once made a drag that
  // ended on a big flat item (like clean paper) count as a click.
  const first = items[0];
  let pt;
  let dragPickups = 0;
  for (const item of items) {
    await page.evaluate(({ x, z }) => {
      const len = Math.hypot(x, z) || 1;
      EcoSortDebug.standAndLook(x - (x / len) * 1.6, z - (z / len) * 1.6, { x, y: 0.2, z });
    }, item);
    await wait(300);
    pt = await page.evaluate((id) => EcoSortDebug.project(EcoSortDebug.game.run.itemEls.get(id)), item.id);
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    await page.mouse.move(pt.x + 60, pt.y + 10, { steps: 6 });
    await page.mouse.up();
    await wait(200);
    if (await page.evaluate(() => !!EcoSortDebug.game.run.carrying)) {
      dragPickups += 1;
      await page.evaluate(() => EcoSortDebug.game.putBack());
    }
  }
  check(dragPickups === 0, `dragging never picked up an item (${dragPickups} of ${items.length})`);

  step('walking distance is enforced (too far to pick up)');
  await page.evaluate(({ x, z }) => EcoSortDebug.standAndLook(x, z + 5, { x, y: 0.2, z }), first);
  await wait(300);
  const far = await page.evaluate(() => EcoSortDebug.game.distanceTo(EcoSortDebug.game.run.itemEls.get(EcoSortDebug.game.run.items[0].id)));
  if (far > 3.05) {
    pt = await page.evaluate((id) => EcoSortDebug.project(EcoSortDebug.game.run.itemEls.get(id)), first.id);
    await page.mouse.click(pt.x, pt.y);
    await wait(200);
    check(!(await page.evaluate(() => !!EcoSortDebug.game.run.carrying)), `item ${far.toFixed(1)} m away was not picked up`);
  } else {
    console.log('  (skipped: area edge kept the camera within reach)');
  }

  let feedbackShots = 0;
  for (const [index, item] of items.entries()) {
    step(`sort ${item.name} (${index === 3 ? 'WRONG bin on purpose' : 'correct bin'})`);
    // Stand 1.4 m from the item on the side facing the village center, so a
    // fence near the item can never push the test camera out of reach.
    await page.evaluate(({ x, z }) => {
      const len = Math.hypot(x, z) || 1;
      EcoSortDebug.standAndLook(x - (x / len) * 1.4, z - (z / len) * 1.4, { x, y: 0.2, z });
    }, item);
    await wait(350);
    pt = await page.evaluate((id) => EcoSortDebug.project(EcoSortDebug.game.run.itemEls.get(id)), item.id);
    await page.mouse.move(pt.x, pt.y);
    await wait(150);
    await page.mouse.click(pt.x, pt.y);
    await wait(250);
    const carrying = await page.evaluate(() => EcoSortDebug.game.run.carrying?.item.id);
    check(carrying === item.id, `picked up ${item.name}`);
    if (index === 0) await shot('05-carrying');

    if (index === 1) {
      step('Trash-pedia: the sorted item is unlocked, the held item stays hidden');
      await page.keyboard.press('Tab');
      await page.waitForSelector('#panel-pedia:not([hidden])');
      check((await page.textContent('#pedia-count')) === '1 of 32 discovered', `after one sort: "${await page.textContent('#pedia-count')}"`);
      const pediaText = await page.textContent('#pedia-body');
      check(pediaText.includes(items[0].name), `${items[0].name} is now in the Trash-pedia`);
      check(await page.isVisible('#pedia-holding'), 'a note says you are holding something');
      check(!pediaText.includes(items[1].name), `the held ${items[1].name} is not revealed anywhere`);
      const heldBin = await page.evaluate(() => EcoSortDebug.game.run.carrying.item.bin);
      check(!(await page.$$eval('#pedia-body .pedia-entry.holding', (e) => e.length)), `no highlighted card hints at the ${heldBin} section`);
      await shot('05b-trash-pedia');
      await page.keyboard.press('Tab');
      await wait(200);

      step('hint makes the right bin glow');
      await page.keyboard.press('KeyH');
      await wait(300);
      const hinting = await page.evaluate((bin) => performance.now() < document.getElementById(`bin-${bin}`).components['eco-bin'].hintUntil, item.bin);
      check(hinting, 'hint is active on the correct bin');
    }

    const order = ['biodegradable', 'recyclable', 'residual', 'hazardous'];
    const targetBin = index === 3 ? order[(order.indexOf(item.bin) + 1) % 4] : item.bin;
    await page.evaluate((bin) => {
      const b = document.getElementById(`bin-${bin}`).object3D.position;
      EcoSortDebug.standAndLook(b.x, b.z + 2.2, { x: b.x, y: 0.7, z: b.z });
    }, targetBin);
    await wait(400);
    pt = await page.evaluate((bin) => EcoSortDebug.project(document.getElementById(`bin-${bin}`)), targetBin);
    await page.mouse.move(pt.x, pt.y + 30);
    await wait(250);
    if (index === 0) await shot('06-aiming-bin');
    await page.mouse.click(pt.x, pt.y + 30);
    await page.waitForSelector('#card-feedback:not([hidden])', { timeout: 5000 });
    await wait(300);
    if (feedbackShots < 2 && (index === 0 || index === 3)) {
      await shot(`07-feedback-${index === 3 ? 'wrong' : 'correct'}`);
      feedbackShots += 1;
    }
    const title = await page.textContent('#fb-title');
    check(index === 3 ? title.includes('Not quite') : title.includes('Correct'), `feedback says "${title}"`);
    await page.keyboard.press('Enter');
    await wait(300);
  }

  step('level report and server save');
  await page.waitForSelector('#screen-report:not([hidden])', { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('report-save').textContent.includes('saved'), null, { timeout: 8000 });
  await wait(300);
  await shot('08-report');
  const report = await page.evaluate(() => ({
    title: document.getElementById('report-title').textContent,
    accuracy: document.getElementById('report-accuracy').textContent,
    save: document.getElementById('report-save').textContent,
    localScore: EcoSortDebug.game.run.score
  }));
  check(report.title === 'Area cleaned!' && report.accuracy === '80%', `report: ${report.title} ${report.accuracy}`);
  check(report.save.includes('leaderboard'), `save status: ${report.save}`);

  const board = await (await fetch(`${BASE}/api/leaderboard`)).json();
  check(board.players[0]?.nickname === 'TestKai' && board.players[0].totalScore === report.localScore,
    `leaderboard has TestKai with the same score the game showed (${report.localScore})`);

  // ---------------------------------------------------------------- Levels 2 and 3
  // Level 1 used real mouse clicks. Here the test stands next to things and
  // calls the same game actions directly, to keep the run short.
  const ORDER = ['biodegradable', 'recyclable', 'residual', 'hazardous'];
  const runItems = () => page.evaluate(() => EcoSortDebug.game.run.items.map((i) => ({ id: i.id, name: i.name, bin: i.bin })));
  async function sortDirect(item, rightBin) {
    const bin = rightBin ? item.bin : ORDER[(ORDER.indexOf(item.bin) + 1) % 4];
    const picked = await page.evaluate((id) => {
      const g = EcoSortDebug.game;
      const el = g.run.itemEls.get(id);
      const p = el.object3D.position;
      const len = Math.hypot(p.x, p.z) || 1;
      EcoSortDebug.standAndLook(p.x - (p.x / len) * 1.4, p.z - (p.z / len) * 1.4, { x: p.x, y: 0.2, z: p.z });
      g.tryPickUp(id, el);
      return g.run.carrying?.item.id === id;
    }, item.id);
    if (!picked) throw new Error(`could not pick up ${item.id}`);
    await page.evaluate((b) => {
      const pos = document.getElementById(`bin-${b}`).object3D.position;
      EcoSortDebug.standAndLook(pos.x, pos.z + 2.2, { x: pos.x, y: 0.7, z: pos.z });
      EcoSortDebug.game.tryDrop(b);
    }, bin);
    await page.waitForSelector('#card-feedback:not([hidden])', { timeout: 5000 });
  }
  const continueCard = async () => {
    await page.keyboard.press('Enter');
    await wait(250);
  };

  step('Level 2 opens from the report and shows its story');
  await page.click('#btn-next');
  await page.waitForSelector('#card-intro:not([hidden])');
  const intro2 = await page.textContent('#intro-text');
  check(intro2.includes('10') && intro2.includes('8'), `Level 2 story: "${intro2.slice(0, 70)}..."`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#hud:not([hidden])');
  await wait(800);
  check(await page.isVisible('#hud-time-wrap'), `timer is shown (${await page.textContent('#hud-time')})`);
  await shot('11-level2-start');

  step('optional mouse lock can be switched on and off');
  await page.evaluate(() => EcoSortDebug.game.openMenu());
  await page.click('#btn-mouselock');
  check((await page.textContent('#btn-mouselock')).includes('On'), 'menu button says Mouse lock: On');
  await page.click('#btn-resume');
  await wait(200);
  const lockState = await page.evaluate(() => ({
    rayOrigin: EcoSortDebug.game.camera.getAttribute('cursor').rayOrigin,
    crosshair: !document.getElementById('crosshair').hidden
  }));
  check(lockState.rayOrigin === 'entity' && lockState.crosshair, 'aiming switches to the screen-center crosshair');
  await page.mouse.click(640, 150); // aim at the sky so nothing gets picked up
  await wait(400);
  const locked = await page.evaluate(() => !!document.pointerLockElement);
  const stillOn = await page.evaluate(() => EcoSortDebug.game.settings.mouseLock);
  check(locked || !stillOn, locked ? 'browser granted mouse lock' : 'browser refused mouse lock; game fell back to drag-to-look');
  await page.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); EcoSortDebug.game.openMenu(); });
  if (await page.evaluate(() => EcoSortDebug.game.settings.mouseLock)) await page.click('#btn-mouselock');
  await page.click('#btn-resume');
  await wait(200);
  check(await page.evaluate(() => EcoSortDebug.game.camera.getAttribute('cursor').rayOrigin === 'mouse'), 'mouse lock off: aiming with the pointer again');
  await page.evaluate(() => { if (EcoSortDebug.game.run.carrying) EcoSortDebug.game.putBack(); });

  step('Level 2: 8 of 10 correct (2 mistakes) passes');
  const items2 = await runItems();
  check(items2.length === 10, `Level 2 has 10 items, tiers up to 2 (${items2.map((i) => i.id).join(', ')})`);
  for (const [n, item] of items2.entries()) {
    await sortDirect(item, n >= 2);
    if (n === 0) await shot('12-level2-feedback');
    await continueCard();
  }
  await page.waitForSelector('#screen-report:not([hidden])');
  await page.waitForFunction(() => document.getElementById('report-save').textContent.includes('saved'), null, { timeout: 8000 });
  check((await page.textContent('#report-title')) === 'Area cleaned!' && (await page.textContent('#report-correct')) === '8 / 10', 'Level 2 report: cleaned with 8 / 10');
  await shot('13-level2-report');

  step('Level 3: three mistakes use up all hearts and end the level');
  await page.click('#btn-next');
  await page.waitForSelector('#card-intro:not([hidden])');
  const intro3 = await page.textContent('#intro-text');
  check(intro3.includes('15') && intro3.includes('13') && intro3.includes('3 hearts'), `Level 3 story: "${intro3.slice(0, 80)}..."`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#hud:not([hidden])');
  await wait(800);
  check(await page.isDisabled('#btn-hint'), 'hint button is off in Level 3');
  await shot('14-level3-start');
  let items3 = await runItems();
  check(items3.length === 15, `Level 3 has 15 items (${new Set(items3.map((i) => i.bin)).size} bins)`);
  for (let n = 0; n < 3; n += 1) {
    await sortDirect(items3[n], false);
    if (n === 0) {
      check(await page.isVisible('#fb-heart'), 'feedback says a heart was lost');
      await shot('15-level3-heart-lost');
    }
    await continueCard();
  }
  await page.waitForSelector('#screen-report:not([hidden])');
  check((await page.textContent('#report-reason')).includes('hearts'), `ended early: "${await page.textContent('#report-reason')}"`);
  check(!(await page.isVisible('#btn-next')), 'no Next button after failing');

  step('Level 3 retry: 13 of 15 correct passes');
  await page.click('#btn-retry');
  await page.waitForSelector('#hud:not([hidden])');
  await wait(600);
  await page.evaluate(() => {
    // Look around the bigger area for a screenshot (creek, bridge, hall).
    EcoSortDebug.standAndLook(-2, -6, { x: -5, y: 1.2, z: -12 });
  });
  await wait(600);
  await shot('16-level3-creek-bridge');
  items3 = await runItems();
  for (const [n, item] of items3.entries()) {
    await sortDirect(item, n >= 2);
    await continueCard();
  }
  await page.waitForSelector('#screen-report:not([hidden])');
  await page.waitForFunction(() => document.getElementById('report-save').textContent.includes('saved'), null, { timeout: 8000 });
  check((await page.textContent('#report-correct')) === '13 / 15' && (await page.textContent('#report-title')) === 'Area cleaned!', 'Level 3 report: cleaned with 13 / 15');
  check(!(await page.isVisible('#btn-next')), 'last area has no Next button');
  await wait(1500);
  await shot('17-level3-report');

  step('Village Hero ending: the truck comes back');
  check(await page.isVisible('#btn-hero'), 'report offers "Bring the truck back!"');
  await page.click('#btn-hero');
  await wait(3300);
  await shot('18-truck-arriving');
  await page.waitForSelector('#screen-hero:not([hidden])', { timeout: 8000 });
  await wait(400);
  await shot('19-village-hero');
  const hero = await page.evaluate(() => ({
    score: document.getElementById('hero-score').textContent,
    accuracy: document.getElementById('hero-accuracy').textContent,
    tipTitle: document.getElementById('hero-tip-title').textContent,
    tip: document.getElementById('hero-tip-text').textContent,
    discovered: document.getElementById('hero-discovered').textContent
  }));
  check(hero.accuracy.endsWith('%') && Number(hero.score) > 0, `hero stats: score ${hero.score}, accuracy ${hero.accuracy}, Trash-pedia ${hero.discovered}`);
  check(hero.tipTitle.includes('mixed up') && hero.tip.startsWith('Remember'), `mixed-up tip: "${hero.tip}"`);
  await page.click('#btn-hero-pedia');
  await page.waitForSelector('#panel-pedia:not([hidden])');
  await wait(300);
  await shot('20-trash-pedia-full');
  await page.keyboard.press('Escape');
  await wait(200);
  check(await page.isVisible('#screen-hero') && !(await page.isVisible('#panel-pedia')), 'Esc closes the Trash-pedia back to the hero screen');
  await page.click('#btn-hero-again');
  await page.waitForSelector('#screen-levels:not([hidden])');
  check(await page.isVisible('#btn-levels-hero'), 'level select now offers the Village Hero award');

  step('time running out ends the level and lists unsorted items');
  const unlockedButtons = await page.$$eval('#level-list button', (bs) => bs.filter((b) => !b.disabled).length);
  check(unlockedButtons === 3, `all 3 areas unlocked on the level select (${unlockedButtons})`);
  await page.click('#level-list .level-card:nth-child(2) button');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#hud:not([hidden])');
  await page.evaluate(() => { EcoSortDebug.game.run.clockMs = (EcoSortDebug.game.run.level.timeLimitSec - 0.5) * 1000; });
  await page.waitForSelector('#screen-report:not([hidden])', { timeout: 5000 });
  check((await page.textContent('#report-reason')).includes('Time is up'), 'report says time is up');
  check((await page.$$eval('#report-lists .lesson-list li', (li) => li.length)) === 10, 'all 10 unsorted items are listed with their rule');

  const finalBoard = await (await fetch(`${BASE}/api/leaderboard`)).json();
  const kai = finalBoard.players.find((p) => p.nickname === 'TestKai');
  check(kai && kai.levelsCleared === 3, `leaderboard: TestKai cleared ${kai?.levelsCleared} areas, total ${kai?.totalScore}`);

  step('returning player is recognized after a reload');
  await page.reload();
  await page.waitForSelector('#screen-start:not([hidden])', { timeout: 45000 });
  check(await page.isVisible('#welcome-back'), `welcome back shown: "${await page.textContent('#welcome-text')}"`);
  await page.click('#btn-play');
  await page.waitForSelector('#screen-levels:not([hidden])');
  const bestText = await page.textContent('#level-list .level-card:first-child .level-meta');
  check(bestText.includes(String(report.localScore)), `level card shows best score (${bestText.trim()})`);
  check(!(await page.isDisabled('#level-list .level-card:nth-child(3) button')), 'Level 3 stays unlocked after a reload (progress came from the server)');

  step('model gallery: all 32 items in a clean village');
  await page.evaluate(() => {
    const game = EcoSortDebug.game;
    game.state = 'gallery';
    document.querySelectorAll('.overlay').forEach((o) => { o.hidden = true; });
    game.village.setCleanliness(1, { instant: true });
    game.village.buildFence(10);
    game.village.addFlowers(25, 6);
    const root = document.createElement('a-entity');
    game.items.forEach((item, i) => {
      const node = document.createElement('a-entity');
      node.setAttribute('position', `${(i % 8) * 0.95 - 3.3} 0 ${3.6 - Math.floor(i / 8) * 1.0}`);
      node.setAttribute('trash-item', { itemId: item.id });
      root.appendChild(node);
    });
    game.sceneEl.appendChild(root);
    EcoSortDebug.standAndLook(0, 7.2, { x: 0, y: 0, z: 2.0 });
  });
  await wait(1500);
  await shot('09-item-gallery');
  await page.evaluate(() => EcoSortDebug.standAndLook(0, 5.6, { x: 0, y: 1.2, z: -6 }));
  await wait(400);
  await shot('10-clean-village');
} catch (err) {
  failures += 1;
  console.error('Test crashed:', err);
  await shot('99-crash').catch(() => {});
} finally {
  // The A-Frame CDN is blocked in some test sandboxes; the local fallback
  // copy then loads instead, which is exactly what we want to prove.
  // Also ignore software-GPU notes caused by taking screenshots (ReadPixels).
  const isCdn = (p) => p.includes('cdn.jsdelivr.net') || p.includes('ERR_TUNNEL_CONNECTION_FAILED');
  const real = problems.filter((p) => !isCdn(p) && !p.includes('GPU stall due to ReadPixels'));
  console.log(`\nConsole problems (${real.length}):`);
  for (const p of real) console.log(`  ${p}`);
  const cdn = problems.filter(isCdn);
  if (cdn.length) console.log(`(Ignored ${cdn.length} message(s) about the blocked CDN; local A-Frame copy was used.)`);
  await browser.close();
  server.kill();
  const total = failures + real.filter((p) => p.startsWith('[error]') || p.startsWith('[pageerror]')).length;
  console.log(total ? `\n${total} problem(s).` : '\nAll browser checks passed.');
  process.exit(total ? 1 : 0);
}
