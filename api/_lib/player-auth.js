/**
 * Nickname ownership without accounts.
 *
 * The first device to use a nickname receives a random "player key". The
 * browser keeps it in localStorage and sends it in the X-Player-Key header.
 * The database stores only a SHA-256 hash of the key, so even someone who
 * reads the database cannot pretend to be a player.
 *
 * This collects no personal data. Trade-off: clearing browser data loses the
 * key, and the player has to pick a new nickname.
 */
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.js';

export function newPlayerKey() {
  return randomBytes(24).toString('base64url'); // 32 characters, ~192 bits
}

export function hashKey(key) {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

export function keyMatches(key, storedHash) {
  if (typeof key !== 'string' || key.length < 20 || key.length > 100 || !storedHash) return false;
  const a = Buffer.from(hashKey(key), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  // Constant-time compare so the answer time does not leak how close a guess was.
  return a.length === b.length && timingSafeEqual(a, b);
}

export function readPlayerKey(req) {
  const value = req.headers['x-player-key'];
  return Array.isArray(value) ? value[0] : value;
}

/** Finds the player and checks the key, or throws a friendly HTTP error. */
export async function requirePlayer(repo, nickname, key) {
  const player = await repo.findPlayerByNickname(nickname);
  if (!player) throw new HttpError(404, 'player_not_found', 'No player with that nickname yet.');
  if (!keyMatches(key, player.keyHash)) {
    throw new HttpError(403, 'wrong_key', 'This nickname belongs to another device.');
  }
  return player;
}
