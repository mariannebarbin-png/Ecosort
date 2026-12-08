/**
 * game.js - the game's rules and flow (a small state machine).
 *
 *   title -> levels -> intro -> playing <-> feedback -> report
 *                                  \-> menu (paused)
 *
 * The clock only runs in "playing". Opening any card or panel changes the
 * state, so the timer and speed-bonus clock pause automatically.
 */
import { CONFIG } from './config.js';
import { t } from './strings.js';
import { on } from './bus.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { api } from './api-client.js';
import { binInfo, binPosition, BIN_IDS } from './bins.js';
import { pickLevelItems, indexById } from './items.js';
import { needed, halfSize, scatterItems } from './levels.js';
import { setClockHandler } from './components/game-clock.js';
import {
  storage,
  loadPlayer,
  loadPlayerByNickname,
  savePlayer,
  forgetPlayer,
  loadLocalProgress,
  saveLocalProgress
} from './storage.js';
import { scoreDrop, comboMultiplier, allowedMistakes, isPassed } from '../shared/scoring.js';

const THREE = AFRAME.THREE;

// Cleanliness "stage" each level covers: the village gets brighter through
// Level 1 (0 -> 0.4), Level 2 (0.4 -> 0.7) and Level 3 (0.7 -> 1).
const STAGES = [[0, 0.4], [0.4, 0.7], [0.7, 1]];

// Client-side nickname check for instant feedback. The SERVER makes the
// final decision (see api/_lib/nickname.js); this only saves a round trip.
function quickNicknameCheck(raw) {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (!value) return { code: 'empty' };
  if (value.length > 12) return { code: 'tooLong' };
  if (!/^[A-Za-z0-9 _-]+$/.test(value)) return { code: 'badChars' };
  return { value };
}

function newRunId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // Fallback for older browsers: RFC 4122 version 4 from random bytes.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export class Game {
  constructor({ sceneEl, village, content, input }) {
    this.sceneEl = sceneEl;
    this.village = village;
    this.input = input;
    this.items = content.items;
    this.itemsById = indexById(content.items);
    this.levels = [...content.levels].sort((a, b) => a.number - b.number);
    this.contentSource = content.source;

    this.camera = document.getElementById('player');
    this.hold = document.getElementById('hold-point');
    this.binEls = new Map(BIN_IDS.map((id) => [id, document.getElementById(`bin-${id}`)]));

    this.state = 'title';
    this.session = { player: null, offline: false, progress: loadLocalProgress(null) };
    this.run = null;
    this.lastEdgeToast = 0;
    this.hovered = null;

    this.camera.components.bounds.setObstacles(village.obstacles);
    setClockHandler((dt) => this.tick(dt));
    on('pointer', (e) => this.onPointer(e));
    on('edge-reached', () => this.onEdge());
    this.bindUi();
    this.setControls(false);

    // Optional mouse lock (off by default: it can be blocked inside
    // embedded frames, and dragging to look always works).
    this.settings = { mouseLock: false, sound: true, ...storage.get('settings', {}) };
    this.applyMouseLock(this.settings.mouseLock, { quiet: true });
    this.applySound(this.settings.sound);
    // Browsers only allow audio after a click or key press.
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => audio.unlock(), true);
    document.addEventListener('pointerlockerror', () => {
      if (!this.settings.mouseLock) return;
      this.applyMouseLock(false, { quiet: true });
      ui.toast(t('tips.lockBlocked'), 3500);
    });
  }

  // ================================================================ wiring
  bindUi() {
    const click = (id, fn) => document.getElementById(id).addEventListener('click', fn);
    document.getElementById('name-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.startWithNickname();
    });
    click('btn-guest', () => this.startAsGuest());
    click('btn-change-name', () => {
      forgetPlayer();
      ui.showNameEntry();
    });
    click('btn-start-leaderboard', () => this.openLeaderboard());
    click('btn-start-help', () => ui.showHelp());
    click('btn-levels-back', () => this.showTitle());
    click('btn-begin', () => this.startLevel(this.pendingLevel));
    click('btn-continue', () => this.continueAfterFeedback());
    click('btn-put-back', () => this.putBack());
    click('btn-hint', () => this.useHint());
    click('btn-pedia', () => this.togglePedia());
    click('btn-sound', () => this.applySound(!this.settings.sound));
    click('btn-pedia-close', () => this.closePedia());
    click('btn-levels-pedia', () => this.openPedia());
    click('btn-levels-hero', () => this.showHero());
    click('btn-hero', () => this.showHero());
    click('btn-hero-pedia', () => this.openPedia());
    click('btn-hero-leaderboard', () => this.openLeaderboard());
    click('btn-hero-again', () => this.showLevelSelect());
    click('btn-hero-menu', () => this.showTitle());
    click('btn-menu', () => this.openMenu());
    click('btn-resume', () => this.closeMenu());
    click('btn-restart', () => this.startLevel(this.run.level.number));
    click('btn-mouselock', () => this.applyMouseLock(!this.settings.mouseLock));
    click('btn-menu-help', () => ui.showHelp());
    click('btn-menu-leaderboard', () => this.openLeaderboard());
    click('btn-quit', () => this.showTitle());
    click('btn-next', () => this.openIntro(this.run.level.number + 1));
    click('btn-retry', () => this.startLevel(this.run.level.number));
    click('btn-report-menu', () => this.showTitle());
    click('btn-lb-close', () => this.closePanel('panel-leaderboard'));
    click('btn-help-close', () => this.closePanel('panel-help'));
    window.addEventListener('mousemove', (e) => {
      if (this.hovered && !this.settings.mouseLock) ui.moveTooltip(e.clientX, e.clientY);
    });
  }

  /** Called by input.js for every key press not typed into a text box. */
  onKey(event) {
    const key = event.code;
    if (key === 'Tab' && (this.state === 'playing' || this.state === 'pedia')) {
      // During play, Tab opens/closes the Trash-pedia. On menus it keeps its
      // normal job (moving between buttons), which keyboard users rely on.
      event.preventDefault();
      this.togglePedia();
      return undefined;
    }
    if (key === 'Escape') {
      if (ui.isOpen('panel-pedia')) return this.closePedia();
      if (ui.isOpen('panel-help')) return this.closePanel('panel-help');
      if (ui.isOpen('panel-leaderboard')) return this.closePanel('panel-leaderboard');
      if (this.state === 'playing') return this.openMenu();
      if (this.state === 'menu') return this.closeMenu();
      return undefined;
    }
    if (key === 'KeyH' && this.state === 'playing') return this.useHint();
    if (key === 'Enter' || key === 'Space') {
      // A focused button already reacts to Enter/Space by itself.
      if (event.target instanceof HTMLButtonElement) return undefined;
      if (this.state === 'feedback' && ui.isOpen('card-feedback')) {
        event.preventDefault();
        return this.continueAfterFeedback();
      }
      if (this.state === 'intro') {
        event.preventDefault();
        return this.startLevel(this.pendingLevel);
      }
    }
    return undefined;
  }

  // ================================================================ title & login
  showTitle() {
    this.cleanupRun();
    this.state = 'title';
    this.setControls(false);
    ui.showHud(false);
    this.village.setCleanliness(0, { instant: true });
    this.village.clearFlowers();
    this.village.hideTruck();
    this.placeCamera({ x: 0, z: 5.5 }, 0, -0.12);
    ui.showStart(loadPlayer());
  }

  async startWithNickname() {
    const saved = loadPlayer();
    const raw = document.getElementById('name-entry').hidden && saved ? saved.nickname : document.getElementById('nickname').value;
    const check = quickNicknameCheck(raw);
    if (check.code) return ui.setNameError(t(`start.errors.${check.code}`));

    ui.setStartBusy(true);
    const remembered = loadPlayerByNickname(check.value);
    const key = remembered ? remembered.key : undefined;
    const res = await api.claimOrResume(check.value, key, loadLocalProgress(check.value).discovered);
    ui.setStartBusy(false);

    if (res.ok) {
      const player = { nickname: res.data.nickname, key: res.data.playerKey || key };
      savePlayer(player);
      this.session = { player, offline: false, progress: this.mergeProgress(res.data, loadLocalProgress(player.nickname)) };
      return this.showLevelSelect();
    }
    if (res.status === 409) return ui.setNameError(t('start.errors.taken'));
    if (res.status === 400) {
      const code = (res.data?.error?.code || '').replace('nickname_', '');
      return ui.setNameError(t(`start.errors.${['empty', 'tooLong', 'badChars', 'notAllowed'].includes(code) ? code : 'badChars'}`));
    }
    // Server unreachable or broken: play offline under this name.
    ui.setNameError(t('start.errors.offline'));
    this.session = { player: { nickname: check.value, key: key || null }, offline: true, progress: loadLocalProgress(check.value) };
    setTimeout(() => this.showLevelSelect(), 1200);
    return undefined;
  }

  startAsGuest() {
    this.session = { player: null, offline: false, progress: loadLocalProgress(null) };
    this.showLevelSelect();
  }

  /** Server progress wins, but keep local discoveries not yet uploaded. */
  mergeProgress(server, local) {
    return {
      unlockedLevel: server.unlockedLevel,
      levels: server.levels || {},
      discovered: [...new Set([...(server.discovered || []), ...(local.discovered || [])])],
      stats: local.stats // sorting stats live on this device (used by the Village Hero screen)
    };
  }

  showLevelSelect() {
    this.state = 'levels';
    ui.showLevelSelect({
      levels: this.levels,
      progress: this.session.progress,
      offline: this.session.offline || this.contentSource === 'local',
      allCleared: this.allAreasCleared(),
      onPick: (n) => this.openIntro(n)
    });
  }

  openIntro(levelNumber) {
    const level = this.levels.find((l) => l.number === levelNumber);
    if (!level) return;
    this.pendingLevel = levelNumber;
    this.state = 'intro';
    this.setControls(false);
    const vars = { count: level.itemCount, needed: needed(level), lives: level.lives, time: level.timeLimitSec };
    const rules = [
      level.timeLimitSec ? t('story.levelRules.timer', { time: `${Math.floor(level.timeLimitSec / 60)}:${String(level.timeLimitSec % 60).padStart(2, '0')}` }) : t('story.levelRules.noTimer'),
      level.hints ? t('story.levelRules.hints', { hints: level.hints }) : t('story.levelRules.noHints')
    ];
    if (level.lives) rules.push(t('story.levelRules.lives', { lives: level.lives }));
    ui.showHud(false);
    ui.showIntro({ level, text: t(`story.levels.${level.number}`, vars), rules });
  }

  // ================================================================ level start
  startLevel(levelNumber) {
    const level = this.levels.find((l) => l.number === levelNumber);
    const previous = this.levels.find((l) => l.number === levelNumber - 1);
    this.cleanupRun();

    const chosen = pickLevelItems(this.items, level);
    const spots = scatterItems(chosen.length, { level, previousLevel: previous, obstacles: this.village.scatterAvoid });
    const itemEls = new Map();
    const itemRoot = document.createElement('a-entity');
    itemRoot.id = 'level-items';
    chosen.forEach((item, i) => {
      const spot = spots[i] || { x: (i - 2) * 1.2, z: 2 }; // never lose an item if space ran out
      const node = document.createElement('a-entity');
      node.setAttribute('position', `${spot.x.toFixed(2)} 0 ${spot.z.toFixed(2)}`);
      node.setAttribute('trash-item', { itemId: item.id });
      node.setAttribute('interactive', { kind: 'item', ref: item.id });
      itemRoot.appendChild(node);
      itemEls.set(item.id, node);
    });
    this.sceneEl.appendChild(itemRoot);

    const stage = STAGES[Math.min(level.number, STAGES.length) - 1];
    this.run = {
      level,
      stage,
      runId: newRunId(),
      items: chosen,
      itemEls,
      itemRoot,
      remaining: new Set(chosen.map((i) => i.id)),
      drops: [],
      firstPickupMs: new Map(),
      hinted: new Set(),
      carrying: null,
      clockMs: 0,
      score: 0,
      streak: 0,
      correct: 0,
      wrong: 0,
      hintsLeft: level.hints,
      lives: level.lives,
      lastTimerSecond: null
    };

    this.camera.setAttribute('bounds', 'half', halfSize(level));
    this.village.buildFence(halfSize(level));
    this.village.hideTruck();
    this.village.clearFlowers();
    this.village.setCleanliness(stage[0], { instant: true });
    this.placeCamera(CONFIG.spawn, 0, -0.18);

    ui.hideAllOverlays();
    ui.showHud(true);
    this.refreshHud();
    ui.showControlsHint(t('help.lines').slice(0, 4).join('  |  '), CONFIG.controlsHintMs);
    this.resumePlay();
  }

  cleanupRun() {
    if (!this.run) return;
    for (const binEl of this.binEls.values()) binEl.components['eco-bin'].setAimed(false);
    // A carried item is attached to the camera; remove it from there too.
    if (this.run.carrying) this.run.carrying.el.object3D.removeFromParent();
    this.run.itemRoot.remove();
    this.run = null;
    this.hovered = null;
    ui.hideTooltip();
    ui.setCarry(null);
  }

  // ================================================================ per frame
  tick(dt) {
    this.village.tick(dt);
    if (this.state === 'title' || this.state === 'levels') {
      // Slow "attract mode" look around the village behind the menus.
      const look = this.camera.components['look-controls'];
      if (look) {
        look.yawObject.rotation.y += dt * 0.00006;
        look.updateOrientation(); // look-controls skips this itself while disabled
      }
      return;
    }
    if (this.state !== 'playing' || !this.run) return;
    const run = this.run;
    run.clockMs += dt;
    if (run.level.timeLimitSec) {
      const left = run.level.timeLimitSec - run.clockMs / 1000;
      const second = Math.ceil(left);
      if (second !== run.lastTimerSecond) {
        run.lastTimerSecond = second;
        ui.updateTimer(left);
        if (second > 0 && second <= 10) audio.play('tick');
      }
      if (left <= 0) this.endLevel('time-up');
    }
  }

  // ================================================================ pointer
  onPointer({ action, kind, ref, el }) {
    if (this.state !== 'playing' || !this.run) return;
    const { x, y } = this.pointerPosition();

    if (kind === 'item') {
      const comp = el.components['trash-item'];
      if (!comp || comp.mode !== 'ground') return;
      if (action === 'enter') {
        comp.setHover(true);
        this.hovered = el;
        const item = this.itemsById.get(ref);
        ui.showTooltip(item.name, this.distanceTo(el) > CONFIG.pickupReach ? t('tips.tooFarSuffix') : t('tips.pickUp'), x, y);
      } else if (action === 'leave') {
        comp.setHover(false);
        this.clearHover();
      } else if (action === 'click' && !this.input.wasDrag()) {
        this.tryPickUp(ref, el);
      }
      return;
    }

    if (kind === 'bin') {
      const bin = this.binEls.get(ref).components['eco-bin'];
      const info = binInfo(ref);
      if (action === 'enter') {
        this.hovered = el;
        if (this.run.carrying) {
          bin.setAimed(true);
          audio.play('aim');
          ui.showTooltip(t('tips.aimBin', { color: info.color }), info.name, x, y);
        } else {
          ui.showTooltip(`${info.color} bin`, info.name, x, y);
        }
      } else if (action === 'leave') {
        bin.setAimed(false);
        this.clearHover();
      } else if (action === 'click' && !this.input.wasDrag()) {
        this.tryDrop(ref);
      }
    }
  }

  clearHover() {
    this.hovered = null;
    ui.hideTooltip();
  }

  onEdge() {
    if (this.state !== 'playing') return;
    const now = performance.now();
    if (now - this.lastEdgeToast > CONFIG.edgeMessageCooldownMs) {
      this.lastEdgeToast = now;
      const isLastArea = this.run && this.run.level.number === this.levels.length;
      ui.toast(t(isLastArea ? 'tips.edgeFinal' : 'tips.edge'), 2800);
      audio.play('edge');
    }
  }

  /** Flat distance on the ground from the player to an entity. */
  distanceTo(el) {
    const p = new THREE.Vector3();
    el.object3D.getWorldPosition(p);
    const c = this.camera.object3D.position;
    return Math.hypot(p.x - c.x, p.z - c.z);
  }

  // ================================================================ actions
  tryPickUp(itemId, el) {
    const run = this.run;
    if (run.carrying) return ui.toast(t('tips.handsFull'));
    if (this.distanceTo(el) > CONFIG.pickupReach) return ui.toast(t('tips.walkCloser'));

    const comp = el.components['trash-item'];
    comp.setHover(false);
    el.removeAttribute('interactive'); // so it can't block clicks on the bins
    comp.carry(this.hold);
    if (!run.firstPickupMs.has(itemId)) run.firstPickupMs.set(itemId, run.clockMs);
    run.carrying = { item: this.itemsById.get(itemId), el };
    this.clearHover();
    ui.setCarry(run.carrying.item.name);
    audio.play('pickup');
    return undefined;
  }

  putBack() {
    const run = this.run;
    if (!run || !run.carrying || this.state !== 'playing') return;
    const { item, el } = run.carrying;
    el.components['trash-item'].putBack();
    el.setAttribute('interactive', { kind: 'item', ref: item.id });
    run.carrying = null;
    for (const binEl of this.binEls.values()) binEl.components['eco-bin'].setAimed(false);
    ui.setCarry(null);
    ui.toast(t('tips.putBack'));
    audio.play('putBack');
    ui.releaseFocus();
  }

  useHint() {
    const run = this.run;
    if (!run || this.state !== 'playing') return;
    if (run.level.hints === 0) return ui.toast(t('tips.hintsOff'));
    if (run.hintsLeft <= 0) return ui.toast(t('tips.noHintsLeft'));
    if (!run.carrying) return ui.toast(t('tips.pickFirst'));
    run.hintsLeft -= 1;
    run.hinted.add(run.carrying.item.id); // hint = no speed bonus for this item
    this.binEls.get(run.carrying.item.bin).components['eco-bin'].showHint(CONFIG.hintSeconds * 1000);
    ui.toast(t('tips.hintShown'));
    audio.play('hint');
    this.refreshHud();
    ui.releaseFocus();
    return undefined;
  }

  tryDrop(binId) {
    const run = this.run;
    if (!run.carrying) return ui.toast(t('tips.nothingHeld'));
    const binEl = this.binEls.get(binId);
    if (this.distanceTo(binEl) > CONFIG.binReach) return ui.toast(t('tips.binTooFar'));

    const { item, el } = run.carrying;
    const seconds = (run.clockMs - run.firstPickupMs.get(item.id)) / 1000;
    const hinted = run.hinted.has(item.id);
    const correct = item.bin === binId;
    const result = scoreDrop({ correct, seconds, hinted, streakBefore: run.streak });

    run.drops.push({ itemId: item.id, bin: binId, seconds: Math.round(seconds * 100) / 100, hinted });
    run.remaining.delete(item.id);
    run.score += result.points;
    run.streak = result.streak;
    if (correct) run.correct += 1;
    else run.wrong += 1;
    const heartLost = !correct && run.lives != null;
    if (heartLost) run.lives -= 1;
    run.carrying = null;
    this.rememberDiscovery(item.id);
    this.recordSortStat(item.bin, correct);

    // Freeze play while the item flies in and the card is read.
    this.state = 'feedback';
    this.setControls(false);
    this.clearHover();
    ui.setCarry(null);
    for (const b of this.binEls.values()) b.components['eco-bin'].setAimed(false);

    const target = new THREE.Vector3();
    binEl.object3D.getWorldPosition(target);
    target.y = 1.05;
    el.components['trash-item'].dropInto(target, () => {
      audio.play(correct ? 'correct' : 'wrong');
      if (heartLost) setTimeout(() => audio.play('heart'), 250);
      if (correct) {
        const [from, to] = run.stage;
        this.village.setCleanliness(from + (to - from) * (run.correct / run.level.itemCount));
        this.village.addFlowers(3, halfSize(run.level));
      }
      this.refreshHud();
      ui.showFeedback({
        correct, item, chosenBin: binId, heartLost, hinted,
        points: result.points, base: result.base, bonus: result.bonus, combo: result.multiplier
      });
    });
    return undefined;
  }

  continueAfterFeedback() {
    if (this.state !== 'feedback' || !this.run) return;
    ui.hide('card-feedback');
    const run = this.run;
    if (run.remaining.size === 0) return this.endLevel('cleared');
    if (run.lives != null && run.lives <= 0) return this.endLevel('lives');
    // One more mistake than allowed means passing is impossible: stop early.
    if (run.wrong > allowedMistakes(run.level.itemCount, run.level.passAccuracy)) return this.endLevel('no-chance');
    return this.resumePlay();
  }

  // ================================================================ end of level
  async endLevel(reason) {
    const run = this.run;
    this.state = 'report';
    this.setControls(false);
    if (run.carrying) {
      run.carrying.el.components['trash-item'].putBack();
      run.carrying = null;
    }
    const level = run.level;
    const passed = isPassed(run.correct, level.itemCount, level.passAccuracy);
    // Passing an area makes it fully clean (the reward kids can see).
    if (passed) this.village.setCleanliness(run.stage[1]);
    audio.play(passed ? 'pass' : 'fail');
    const local = this.recordLocally(level.number, run.score, run.correct / level.itemCount, passed);

    const wrongs = run.drops.filter((d) => this.itemsById.get(d.itemId).bin !== d.bin)
      .map((d) => ({ item: this.itemsById.get(d.itemId), chosenBin: d.bin }));
    const missed = [...run.remaining].map((id) => ({ item: this.itemsById.get(id) }));
    const nextLevel = this.levels.find((l) => l.number === level.number + 1);
    const player = this.session.player;
    const willSave = player && !this.session.offline && player.key;

    ui.showHud(false);
    ui.showReport({
      passed,
      reason,
      accuracy: run.correct / level.itemCount,
      correct: run.correct,
      total: level.itemCount,
      needed: needed(level),
      score: run.score,
      best: local.best,
      newBest: local.newBest,
      wrongs,
      missed,
      hasNextLevel: !!nextLevel,
      saveText: willSave ? t('report.saving') : t('report.savedLocal')
    });
    if (!willSave) return;

    const payload = {
      nickname: player.nickname,
      level: level.number,
      runId: run.runId,
      items: run.items.map((i) => i.id),
      drops: run.drops,
      durationSec: Math.round(run.clockMs / 100) / 10,
      endReason: reason
    };
    const res = await api.submitRun(payload, player.key);
    if (res.ok) {
      const p = this.session.progress;
      p.unlockedLevel = Math.max(p.unlockedLevel, res.data.unlockedLevel);
      p.levels[level.number] = { ...(p.levels[level.number] || {}), bestScore: res.data.bestScore, passed: res.data.passed || p.levels[level.number]?.passed };
      p.discovered = res.data.discovered || p.discovered;
      saveLocalProgress(player.nickname, p);
      if (res.data.score !== run.score) console.warn('[game] Server score differs from local score; server wins.', res.data.score, run.score);
      ui.setSaveStatus(t('report.saved'));
    } else {
      if (res.status !== 0) console.warn('[game] Score not accepted:', res.status, res.data?.error);
      ui.setSaveStatus(res.status === 0 || res.status >= 500 ? t('report.saveFailed') : t('report.savedLocal'));
    }
  }

  /** Update the device's own copy of progress (guests and offline play). */
  recordLocally(levelNumber, score, accuracy, passed) {
    const nickname = this.session.player?.nickname || null;
    const p = this.session.progress;
    const old = p.levels[levelNumber] || { bestScore: 0, bestAccuracy: 0, passed: false };
    const newBest = score > old.bestScore;
    p.levels[levelNumber] = {
      bestScore: Math.max(old.bestScore, score),
      bestAccuracy: Math.max(old.bestAccuracy, accuracy),
      passed: old.passed || passed
    };
    if (passed) p.unlockedLevel = Math.max(p.unlockedLevel, Math.min(levelNumber + 1, this.levels.length));
    saveLocalProgress(nickname, p);
    return { best: p.levels[levelNumber].bestScore, newBest: newBest && old.bestScore > 0 };
  }

  rememberDiscovery(itemId) {
    const p = this.session.progress;
    if (!p.discovered.includes(itemId)) p.discovered.push(itemId);
    // Save now, so the Trash-pedia keeps it even if the level is quit.
    saveLocalProgress(this.session.player?.nickname || null, p);
  }

  /** Running totals for the Village Hero screen (all sorting, retries included). */
  recordSortStat(correctBin, wasCorrect) {
    const p = this.session.progress;
    const stats = p.stats || (p.stats = { sorted: 0, correct: 0, missed: {} });
    stats.sorted += 1;
    if (wasCorrect) stats.correct += 1;
    else stats.missed[correctBin] = (stats.missed[correctBin] || 0) + 1;
    saveLocalProgress(this.session.player?.nickname || null, p);
  }

  allAreasCleared() {
    const done = this.session.progress.levels || {};
    return this.levels.every((l) => done[l.number]?.passed);
  }

  // ================================================================ Trash-pedia
  togglePedia() {
    if (ui.isOpen('panel-pedia')) this.closePedia();
    else this.openPedia();
  }

  /** Opening it during play pauses the game (the clock only runs in "playing"). */
  openPedia() {
    if (ui.isOpen('panel-pedia')) return;
    if (this.state === 'playing') {
      this.state = 'pedia';
      this.setControls(false);
      this.clearHover();
    }
    const discovered = new Set(this.session.progress.discovered || []);
    ui.showPedia({ items: this.items, discovered, heldId: this.run?.carrying?.item.id });
    audio.play('click');
  }

  closePedia() {
    ui.hide('panel-pedia');
    if (this.state === 'pedia') this.resumePlay();
    else this.closePanel('panel-pedia');
  }

  // ================================================================ Village Hero
  /**
   * The ending: fully clean village, the garbage truck drives back in and
   * honks, then the hero card shows the player's overall results.
   */
  showHero() {
    this.cleanupRun();
    this.state = 'hero';
    this.setControls(false);
    ui.hideAllOverlays();
    ui.showHud(false);
    this.camera.setAttribute('bounds', 'half', halfSize(this.levels[this.levels.length - 1]));
    this.village.hideFence();
    this.village.clearFlowers();
    this.village.setCleanliness(1);
    this.village.addFlowers(40, halfSize(this.levels[this.levels.length - 1]));
    // Stand south-west of the road, where no stall blocks the view, and aim
    // at the grass in front: the truck then shows in the top part of the
    // screen, above the hero card.
    this.aimCamera({ x: -1.5, z: 13.0 }, { x: 0.9, y: 0, z: 10.85 });
    this.village.driveTruck(() => {
      audio.play('horn');
      setTimeout(() => {
        if (this.state !== 'hero') return;
        audio.play('hero');
        ui.showHero(this.heroStats());
      }, 900);
    });
  }

  heroStats() {
    const p = this.session.progress;
    const stats = p.stats || { sorted: 0, correct: 0, missed: {} };
    let worstBin = null;
    let worstCount = 0;
    for (const bin of BIN_IDS) {
      const count = stats.missed[bin] || 0;
      if (count > worstCount) {
        worstBin = bin;
        worstCount = count;
      }
    }
    const known = new Set(this.items.map((i) => i.id));
    return {
      totalScore: Object.values(p.levels || {}).reduce((sum, l) => sum + (l.bestScore || 0), 0),
      sorted: stats.sorted,
      accuracy: stats.sorted ? stats.correct / stats.sorted : 0,
      worstBin,
      worstCount,
      discovered: (p.discovered || []).filter((id) => known.has(id)).length,
      totalItems: this.items.length
    };
  }

  // ================================================================ menu & panels
  openMenu() {
    if (this.state !== 'playing') return;
    this.state = 'menu';
    this.setControls(false);
    this.clearHover();
    ui.show('panel-menu', 'btn-resume');
  }

  closeMenu() {
    ui.hide('panel-menu');
    this.resumePlay();
  }

  async openLeaderboard() {
    ui.showLeaderboard('loading');
    const res = await api.leaderboard(10);
    if (!ui.isOpen('panel-leaderboard')) return;
    ui.showLeaderboard(res.ok ? res.data.players : 'offline');
  }

  closePanel(id) {
    ui.hide(id);
    const fallbackFocus = { menu: 'btn-resume', title: 'btn-play', levels: 'btn-levels-back', hero: 'btn-hero-pedia' }[this.state];
    if (fallbackFocus) document.getElementById(fallbackFocus)?.focus();
  }

  // ================================================================ helpers
  resumePlay() {
    this.state = 'playing';
    ui.releaseFocus();
    this.setControls(true);
  }

  setControls(enabled) {
    this.camera.setAttribute('look-controls', 'enabled', enabled);
    this.camera.setAttribute('wasd-controls', 'enabled', enabled);
    const wasd = this.camera.components['wasd-controls'];
    if (!enabled && wasd && wasd.velocity) wasd.velocity.set(0, 0, 0); // no sliding after a pause
    // A locked (hidden) mouse could not click the card's buttons, so free it.
    if (!enabled && document.pointerLockElement) document.exitPointerLock();
    document.getElementById('crosshair').hidden = !(enabled && this.settings?.mouseLock);
  }

  /**
   * Mouse lock ON:  the mouse is captured, moving it turns the view, and you
   *                 aim with the crosshair in the middle of the screen.
   * Mouse lock OFF: drag to look, and aim with the mouse pointer (default).
   */
  applyMouseLock(on, { quiet = false } = {}) {
    this.settings.mouseLock = on;
    storage.set('settings', this.settings);
    this.camera.setAttribute('look-controls', 'pointerLockEnabled', on);
    this.camera.setAttribute('cursor', 'rayOrigin', on ? 'entity' : 'mouse');
    const button = document.getElementById('btn-mouselock');
    button.textContent = t(on ? 'menu.mouseLockOn' : 'menu.mouseLockOff');
    button.setAttribute('aria-pressed', String(on));
    document.getElementById('crosshair').hidden = !(on && this.state === 'playing');
    if (!quiet) ui.toast(t(on ? 'tips.lockOn' : 'tips.lockOff'), 3500);
  }

  applySound(on) {
    this.settings.sound = on;
    storage.set('settings', this.settings);
    audio.setEnabled(on);
    document.getElementById('btn-sound').textContent = t(on ? 'hud.soundOn' : 'hud.soundOff');
    document.getElementById('btn-sound').setAttribute('aria-pressed', String(on));
    ui.releaseFocus();
  }

  /** Stand at a spot and look at a point (used by the ending and tests). */
  aimCamera(spot, target) {
    this.camera.object3D.position.set(spot.x, CONFIG.playerHeight, spot.z);
    const look = this.camera.components['look-controls'];
    const dx = target.x - spot.x;
    const dz = target.z - spot.z;
    look.yawObject.rotation.y = Math.atan2(-dx, -dz);
    look.pitchObject.rotation.x = Math.atan2((target.y ?? 0.2) - CONFIG.playerHeight, Math.hypot(dx, dz));
    look.updateOrientation();
  }

  /** Where to show the tooltip: next to the mouse, or by the crosshair. */
  pointerPosition() {
    if (this.settings.mouseLock) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    return this.input.mouse();
  }

  /** Put the camera somewhere and point it (yaw 0 = looking north at the bins). */
  placeCamera(spot, yaw, pitch) {
    this.camera.object3D.position.set(spot.x, CONFIG.playerHeight, spot.z);
    const look = this.camera.components['look-controls'];
    if (look) {
      look.yawObject.rotation.y = yaw;
      look.pitchObject.rotation.x = pitch;
      // Apply now: look-controls only does it itself while enabled.
      look.updateOrientation();
    }
  }

  refreshHud() {
    const run = this.run;
    const level = run.level;
    ui.updateHud({
      levelNumber: level.number,
      areaName: level.name,
      score: run.score,
      streak: run.streak,
      combo: comboMultiplier(run.streak),
      left: run.remaining.size,
      hintsLeft: run.hintsLeft,
      hintsMax: level.hints,
      timeLeft: level.timeLimitSec ? level.timeLimitSec - run.clockMs / 1000 : null,
      lives: run.lives,
      livesMax: level.lives,
      meter: run.correct / level.itemCount
    });
  }
}
