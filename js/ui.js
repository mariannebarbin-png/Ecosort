/**
 * ui.js - everything on the HTML layer: HUD, cards, screens, tooltip, toast.
 *
 * Rules followed here:
 *  - All words come from strings.js (t()).
 *  - Text from the server or player (nicknames, item text) is set with
 *    textContent, never innerHTML, so it can never inject code.
 *  - Cards move keyboard focus to their main button, so Enter/Space work
 *    the way kids expect.
 */
import { t } from './strings.js';
import { binInfo, binShortLabel, BIN_IDS } from './bins.js';

const $ = (id) => document.getElementById(id);

const OVERLAYS = [
  'screen-loading', 'screen-start', 'screen-levels', 'card-intro', 'card-feedback',
  'screen-report', 'screen-hero', 'panel-menu', 'panel-leaderboard', 'panel-help', 'panel-pedia'
];

const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="#E5484D" stroke="#1B2B45" stroke-width="2"/></svg>';
const HEART_EMPTY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="#D9D3C2" stroke="#1B2B45" stroke-width="2"/></svg>';

function setText(id, text) {
  $(id).textContent = text;
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let toastTimer = null;

export const ui = {
  /** Fill every element that has data-i18n="key" with its text. */
  applyStaticText() {
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  },

  show(id, focusId) {
    $(id).hidden = false;
    // preventScroll: focusing a button must not scroll a long card to its end.
    if (focusId) requestAnimationFrame(() => $(focusId)?.focus({ preventScroll: true }));
  },

  hide(id) {
    $(id).hidden = true;
  },

  isOpen(id) {
    return !$(id).hidden;
  },

  hideAllOverlays() {
    for (const id of OVERLAYS) $(id).hidden = true;
  },

  anyOverlayOpen() {
    return OVERLAYS.some((id) => !$(id).hidden);
  },

  /** Give keyboard focus back to the page so WASD reaches A-Frame again. */
  releaseFocus() {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  },

  // ------------------------------------------------------------ loading
  setLoadingText(text) {
    setText('loading-text', text);
  },

  // ------------------------------------------------------------ start screen
  showStart(savedPlayer) {
    this.hideAllOverlays();
    setText('story-title', t('story.introTitle'));
    const story = $('story-text');
    story.replaceChildren(...t('story.intro').map((line) => make('p', '', line)));
    const returning = !!savedPlayer;
    $('welcome-back').hidden = !returning;
    $('name-entry').hidden = returning;
    if (returning) setText('welcome-text', t('start.welcomeBack', { name: savedPlayer.nickname }));
    else $('nickname').value = '';
    this.setNameError('');
    this.setStartBusy(false);
    this.show('screen-start', returning ? 'btn-play' : 'nickname');
  },

  showNameEntry() {
    $('welcome-back').hidden = true;
    $('name-entry').hidden = false;
    $('nickname').value = '';
    $('nickname').focus();
  },

  setNameError(message) {
    setText('name-error', message);
  },

  setStartBusy(busy) {
    $('btn-play').disabled = busy;
    $('btn-guest').disabled = busy;
    if (busy) this.setNameError(t('start.checking'));
  },

  // ------------------------------------------------------------ level select
  showLevelSelect({ levels, progress, offline, allCleared, onPick }) {
    this.hideAllOverlays();
    const list = $('level-list');
    list.replaceChildren();
    for (const level of levels) {
      const unlocked = level.number <= progress.unlockedLevel;
      const card = make('div', `level-card${unlocked ? '' : ' locked'}`);
      card.append(make('span', 'level-num', t('hud.level', { n: level.number })), make('h3', '', level.name));
      const best = progress.levels?.[level.number]?.bestScore;
      const meta = unlocked
        ? (best ? t('levelSelect.best', { score: best }) : ' ')
        : t('levelSelect.needs', { n: level.number - 1 });
      card.append(make('p', 'level-meta', meta));
      const button = make('button', 'btn btn-small', t('levelSelect.play'));
      button.type = 'button';
      if (!unlocked) {
        button.disabled = true;
        button.textContent = t('levelSelect.locked');
      } else {
        button.addEventListener('click', () => onPick(level.number));
      }
      card.append(button);
      list.append(card);
    }
    $('offline-note').hidden = !offline;
    $('btn-levels-hero').hidden = !allCleared;
    this.show('screen-levels', list.querySelector('button:not([disabled])')?.id || undefined);
    requestAnimationFrame(() => list.querySelector('button:not([disabled])')?.focus());
  },

  // ------------------------------------------------------------ level intro
  showIntro({ level, text, rules }) {
    this.hideAllOverlays();
    setText('intro-level', t('hud.level', { n: level.number }));
    setText('intro-title', level.name);
    setText('intro-text', text);
    $('intro-rules').replaceChildren(...rules.map((rule) => make('li', '', rule)));
    this.show('card-intro', 'btn-begin');
  },

  // ------------------------------------------------------------ HUD
  showHud(on) {
    $('hud').hidden = !on;
    if (!on) {
      this.setCarry(null);
      this.hideTooltip();
      $('controls-hint').hidden = true;
    }
  },

  updateHud(s) {
    setText('hud-level', t('hud.level', { n: s.levelNumber }));
    setText('hud-area', s.areaName);
    setText('hud-score', String(s.score));
    setText('hud-streak', String(s.streak));
    setText('hud-combo', `x${s.combo}`);
    setText('hud-left', String(s.left));
    setText('hud-hints', String(s.hintsLeft));
    $('btn-hint').disabled = s.hintsMax === 0;
    $('hud-time-wrap').hidden = s.timeLeft == null;
    if (s.timeLeft != null) {
      setText('hud-time', formatTime(s.timeLeft));
      $('hud-time').classList.toggle('warn', s.timeLeft <= 20);
    }
    $('hud-lives-wrap').hidden = s.livesMax == null;
    if (s.livesMax != null) {
      // Static SVG markup only (no player data), so innerHTML is safe here.
      $('hud-lives').innerHTML = HEART_SVG.repeat(s.lives) + HEART_EMPTY_SVG.repeat(Math.max(0, s.livesMax - s.lives));
    }
    $('hud-meter').style.width = `${Math.round(s.meter * 100)}%`;
  },

  updateTimer(timeLeft) {
    setText('hud-time', formatTime(timeLeft));
    $('hud-time').classList.toggle('warn', timeLeft <= 20);
  },

  showControlsHint(text, ms) {
    const hint = $('controls-hint');
    hint.textContent = text;
    hint.hidden = false;
    hint.style.opacity = '1';
    setTimeout(() => { hint.style.opacity = '0'; }, ms);
    setTimeout(() => { hint.hidden = true; }, ms + 900);
  },

  setCarry(name) {
    $('carry-panel').hidden = !name;
    if (name) setText('carry-name', name);
  },

  // ------------------------------------------------------------ tooltip & toast
  showTooltip(text, subText, x, y) {
    const tip = $('tooltip');
    tip.replaceChildren(document.createTextNode(text));
    if (subText) tip.append(make('small', '', subText));
    tip.hidden = false;
    this.moveTooltip(x, y);
  },

  moveTooltip(x, y) {
    const tip = $('tooltip');
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  },

  hideTooltip() {
    $('tooltip').hidden = true;
  },

  toast(text, ms = 2200) {
    const node = $('toast');
    node.textContent = text;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), ms);
  },

  // ------------------------------------------------------------ feedback card
  showFeedback(f) {
    const right = binInfo(f.item.bin);
    const card = $('fb-card');
    card.classList.toggle('is-correct', f.correct);
    card.classList.toggle('is-wrong', !f.correct);
    setText('fb-title', f.correct ? t('feedback.correct') : t('feedback.wrong'));
    setText('fb-item', f.item.name);
    $('fb-chip').style.background = right.hex;
    setText('fb-goes', t('feedback.goesIn', { color: right.color, bin: right.name }));
    $('fb-chose').hidden = f.correct;
    if (!f.correct) setText('fb-chose', t('feedback.youChose', { color: binInfo(f.chosenBin).color }));
    setText('fb-why', f.item.why);
    // Every hazardous item gets the same safety line, so it is never forgotten.
    $('fb-safety').hidden = f.item.bin !== 'hazardous';
    setText('fb-fact', f.item.funFact);
    const basis = t(`basis.${f.item.basis}`);
    setText('fb-basis', f.item.basisRef ? `${basis} (${f.item.basisRef})` : basis);
    if (f.correct) {
      setText('fb-points', t('feedback.points', { points: f.points }));
      setText('fb-points-detail', f.hinted
        ? t('feedback.pointsHinted', { base: f.base, combo: f.combo })
        : t('feedback.pointsDetail', { base: f.base, bonus: f.bonus, combo: f.combo }));
    } else {
      setText('fb-points', t('feedback.noPoints'));
      setText('fb-points-detail', '');
    }
    $('fb-heart').hidden = !f.heartLost;
    this.show('card-feedback', 'btn-continue');
  },

  // ------------------------------------------------------------ level report
  showReport(r) {
    this.hideAllOverlays();
    setText('report-title', r.passed ? t('report.passed') : t('report.failed'));
    setText('report-reason', t(`report.endReasons.${r.reason}`));
    $('report-reason').hidden = !t(`report.endReasons.${r.reason}`);
    setText('report-accuracy', `${Math.round(r.accuracy * 100)}%`);
    setText('report-correct', `${r.correct} / ${r.total}`);
    setText('report-score', String(r.score));
    setText('report-needed', t('report.needed', { needed: r.needed, total: r.total }));
    setText('report-best', r.newBest ? t('report.newBest') : t('report.best', { best: r.best }));

    const lists = $('report-lists');
    lists.replaceChildren();
    if (r.wrongs.length) {
      lists.append(make('h3', '', t('report.wrongTitle')), this.lessonList(r.wrongs, true));
    }
    if (r.missed.length) {
      lists.append(make('h3', '', t('report.missedTitle')), this.lessonList(r.missed, false));
    }
    if (!r.wrongs.length && !r.missed.length) lists.append(make('p', 'report-best', t('report.allCorrect')));

    // "Next area" only appears after a pass: players cannot skip ahead.
    $('btn-next').hidden = !r.passed || !r.hasNextLevel;
    // Passing the last area unlocks the Village Hero ending instead.
    $('btn-hero').hidden = !r.passed || r.hasNextLevel;
    this.setSaveStatus(r.saveText);
    let primary = 'btn-retry';
    if (r.passed) primary = r.hasNextLevel ? 'btn-next' : 'btn-hero';
    this.show('screen-report', primary);
  },

  lessonList(entries, showChoice) {
    const list = make('ul', 'lesson-list');
    for (const entry of entries) {
      const li = make('li');
      li.style.borderLeftColor = binInfo(entry.item.bin).hex;
      li.append(make('strong', '', entry.item.name), document.createTextNode(' '));
      li.append(document.createTextNode(showChoice
        ? t('report.wrongLine', { chosen: binShortLabel(entry.chosenBin), correct: binShortLabel(entry.item.bin) })
        : t('report.missedLine', { correct: binShortLabel(entry.item.bin) })));
      li.append(make('span', 'lesson-why', `${binInfo(entry.item.bin).rule} ${entry.item.why}`));
      list.append(li);
    }
    return list;
  },

  setSaveStatus(text) {
    setText('report-save', text || '');
  },

  // ------------------------------------------------------------ panels
  showLeaderboard(state) {
    const body = $('lb-body');
    if (state === 'loading') {
      body.replaceChildren(make('p', '', t('leaderboard.loading')));
    } else if (state === 'offline') {
      body.replaceChildren(make('p', '', t('leaderboard.offline')));
    } else if (!state.length) {
      body.replaceChildren(make('p', '', t('leaderboard.empty')));
    } else {
      const table = make('table', 'lb-table');
      const head = make('tr');
      for (const key of ['rank', 'name', 'cleared', 'total']) head.append(make('th', '', t(`leaderboard.${key}`)));
      table.append(head);
      for (const row of state) {
        const tr = make('tr');
        tr.append(make('td', '', String(row.rank)), make('td', '', row.nickname),
          make('td', '', String(row.levelsCleared)), make('td', '', String(row.totalScore)));
        table.append(tr);
      }
      body.replaceChildren(table);
    }
    this.show('panel-leaderboard', 'btn-lb-close');
  },

  /**
   * Trash-pedia. `discovered` = item ids sorted at least once.
   * The item in the player's hands is treated as NOT discovered and shown as
   * an ordinary locked card, so neither its page, nor a highlighted card, nor
   * a bin's counter can give the answer away mid-sort.
   */
  showPedia({ items, discovered: allDiscovered, heldId }) {
    const discovered = new Set(allDiscovered);
    if (heldId) discovered.delete(heldId);
    $('pedia-holding').hidden = !heldId;
    const found = items.filter((i) => discovered.has(i.id)).length;
    setText('pedia-count', t('pedia.count', { found, total: items.length }));
    $('pedia-meter').style.width = `${Math.round((found / items.length) * 100)}%`;

    const body = $('pedia-body');
    body.replaceChildren();
    for (const binId of BIN_IDS) {
      const info = binInfo(binId);
      const binItems = items.filter((i) => i.bin === binId)
        .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
      const binFound = binItems.filter((i) => discovered.has(i.id)).length;

      const section = make('section', 'pedia-bin');
      const head = make('div', 'pedia-bin-head');
      const chip = make('span', 'bin-chip');
      chip.style.background = info.hex;
      head.append(chip, make('h3', '', `${info.color} bin: ${info.name}`),
        make('span', 'bin-count', t('pedia.binCount', { found: binFound, total: binItems.length })));
      section.append(head, make('p', 'pedia-rule', info.rule));

      const grid = make('div', 'pedia-grid');
      for (const item of binItems) grid.append(this.pediaEntry(item, info, discovered.has(item.id)));
      section.append(grid);
      body.append(section);
    }

    const separate = make('section', 'pedia-bin pedia-separate');
    const sepHead = make('div', 'pedia-bin-head');
    sepHead.append(make('h3', '', t('pedia.separateTitle')));
    separate.append(sepHead, make('p', 'pedia-rule', t('pedia.separateIntro')));
    const sepGrid = make('div', 'pedia-grid');
    for (const key of ['healthcare', 'bulky', 'construction']) {
      const entry = make('div', `pedia-entry${key === 'healthcare' ? ' yellow' : ''}`);
      entry.append(make('h4', '', t(`pedia.separate.${key}.name`)), make('p', '', t(`pedia.separate.${key}.text`)));
      sepGrid.append(entry);
    }
    separate.append(sepGrid);
    body.append(separate);
    this.show('panel-pedia', 'btn-pedia-close');
    $('panel-pedia').querySelector('.card').scrollTop = 0;
  },

  pediaEntry(item, info, isFound) {
    const entry = make('div', 'pedia-entry');
    entry.style.borderTopColor = info.hex;
    if (!isFound) {
      entry.classList.add('locked');
      entry.append(make('h4', '', t('pedia.locked')), make('p', '', t('pedia.lockedHint')));
      return entry;
    }
    entry.append(make('h4', '', item.name), make('p', '', item.why));
    if (item.bin === 'hazardous') entry.append(make('p', 'safety-mini', t('feedback.safety')));
    entry.append(make('p', 'fact', `${t('pedia.fact')} ${item.funFact}`));
    const basis = t(`basis.${item.basis}`);
    entry.append(make('p', 'tag', `${t('feedback.source')}: ${item.basisRef ? `${basis} (${item.basisRef})` : basis}`));
    return entry;
  },

  /** The Village Hero card shown after the truck arrives. */
  showHero(h) {
    setText('hero-story', t('hero.story'));
    setText('hero-score', String(h.totalScore));
    setText('hero-accuracy', h.sorted ? `${Math.round(h.accuracy * 100)}%` : '-');
    setText('hero-discovered', `${h.discovered} / ${h.totalItems}`);
    const tip = $('hero-tip');
    if (h.worstBin) {
      const info = binInfo(h.worstBin);
      setText('hero-tip-title', t('hero.mixedUp'));
      $('hero-chip').hidden = false;
      $('hero-chip').style.background = info.hex;
      setText('hero-mixed', t('hero.mixedLine', { color: info.color, bin: info.name, count: h.worstCount }));
      setText('hero-tip-text', t(`hero.tips.${h.worstBin}`));
    } else {
      setText('hero-tip-title', t('hero.perfect'));
      $('hero-chip').hidden = true;
      setText('hero-mixed', '');
      setText('hero-tip-text', '');
    }
    tip.hidden = false;
    this.show('screen-hero', 'btn-hero-pedia');
  },

  showHelp() {
    $('help-list').replaceChildren(...t('help.lines').map((line) => make('li', '', line)));
    this.show('panel-help', 'btn-help-close');
  }
};
