
/**
 * storage.js - localStorage for player identities
 * and offline progress fallback.
 *
 * Player keys are stored separately for each nickname.
 * The active player can be changed without deleting
 * previously registered player identities.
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
      window.localStorage.setItem(
        PREFIX + key,
        JSON.stringify(value)
      );
      return true;
    } catch {
      return false;
    }
  },

  remove(key) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      /* Storage is unavailable. */
    }
  }
};

/**
 * Normalize nicknames for case-insensitive lookup.
 */
function normalizeNickname(nickname) {
  return nickname.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Check whether a saved player identity is valid.
 */
function validPlayer(player) {
  return player &&
    typeof player.nickname === 'string' &&
    player.nickname.trim().length > 0 &&
    typeof player.key === 'string' &&
    player.key.length > 0;
}

/**
 * Storage key for an individual player identity.
 */
function identityKey(nickname) {
  return `identity.${normalizeNickname(nickname)}`;
}

/**
 * Load the currently active player.
 *
 * Also migrates an existing player from the original
 * single-player storage system.
 */
export function loadPlayer() {
  const player = storage.get('player');

  if (!validPlayer(player)) {
    return null;
  }

  storage.set(identityKey(player.nickname), {
    nickname: player.nickname,
    key: player.key
  });

  return player;
}

/**
 * Retrieve a previously registered player by nickname.
 */
export function loadPlayerByNickname(nickname) {
  if (typeof nickname !== 'string' || !nickname.trim()) {
    return null;
  }

  // Preserve the active identity from older versions.
  const active = loadPlayer();

  if (
    active &&
    normalizeNickname(active.nickname) ===
      normalizeNickname(nickname)
  ) {
    return active;
  }

  const player = storage.get(identityKey(nickname));

  return validPlayer(player) ? player : null;
}

/**
 * Save the player's identity and mark them as active.
 */
export function savePlayer(player) {
  if (!validPlayer(player)) {
    return false;
  }

  const identity = {
    nickname: player.nickname,
    key: player.key
  };

  // Preserve any previously active player first.
  loadPlayer();

  const remembered = storage.set(
    identityKey(identity.nickname),
    identity
  );

  if (!remembered) {
    return false;
  }

  return storage.set('player', identity);
}

/**
 * Clear only the active player selection.
 * Keep the player's identity for future sessions.
 */
export function forgetPlayer() {
  const player = loadPlayer();

  if (player) {
    const remembered = storage.set(
      identityKey(player.nickname),
      {
        nickname: player.nickname,
        key: player.key
      }
    );

    // Do not delete the active identity if saving failed.
    if (!remembered) {
      return;
    }
  }

  storage.remove('player');
}

// stats = running sorting totals for the Village Hero screen.
const emptyProgress = () => ({
  unlockedLevel: 1,
  levels: {},
  discovered: [],
  stats: {
    sorted: 0,
    correct: 0,
    missed: {}
  }
});

function progressKey(nickname) {
  return nickname
    ? `progress.${nickname.toLowerCase()}`
    : 'progress.guest';
}

/**
 * Local copy of progress for guests,
 * or for players while offline.
 */
export function loadLocalProgress(nickname) {
  const saved = storage.get(progressKey(nickname));

  return saved && typeof saved === 'object'
    ? { ...emptyProgress(), ...saved }
    : emptyProgress();
}

export function saveLocalProgress(nickname, progress) {
  storage.set(progressKey(nickname), progress);
}
