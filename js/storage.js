/**
 * storage.js - localStorage as an OFFLINE FALLBACK only.
 *
 * Every call is wrapped in try/catch because localStorage can throw: it is
 * blocked in some embedded frames and private modes, and it can be full.
 * The game must keep working when that happens, just without saving.
 */
const PREFIX = 'ecosort.';

export const storage = {
  get(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      /* nothing to do: storage is unavailable */
    }
  }
};

/** The saved nickname + player key (see api/_lib/player-auth.js). */
export function loadPlayer() {
  const player = storage.get('player');
  return player && typeof player.nickname === 'string' && typeof player.key === 'string' ? player : null;
}

export function savePlayer(player) {
  storage.set('player', { nickname: player.nickname, key: player.key });
}

export function forgetPlayer() {
  storage.remove('player');
}

// stats = running sorting totals for the Village Hero screen.
const emptyProgress = () => ({
  unlockedLevel: 1,
  levels: {},
  discovered: [],
  stats: { sorted: 0, correct: 0, missed: {} }
});

function progressKey(nickname) {
  return nickname ? `progress.${nickname.toLowerCase()}` : 'progress.guest';
}

/** Local copy of progress for guests, or for players while offline. */
export function loadLocalProgress(nickname) {
  const saved = storage.get(progressKey(nickname));
  return saved && typeof saved === 'object' ? { ...emptyProgress(), ...saved } : emptyProgress();
}

export function saveLocalProgress(nickname, progress) {
  storage.set(progressKey(nickname), progress);
}
