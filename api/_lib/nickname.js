/**
 * Nickname cleaning and a basic kindness filter.
 *
 * Kids play this game, so the leaderboard only ever shows a nickname: no
 * login, no email, no real names. The server (not the browser) is the one
 * that decides what is allowed, because browser checks can be skipped.
 */

const ALLOWED = /^[A-Za-z0-9 _-]+$/;
const MAX_LENGTH = 12;

// Kept short on purpose: a "basic" filter for a school project. Words are
// matched inside the squashed name (spaces/_/- removed, look-alike digits
// turned into letters), so "B 1 t c h" is caught too. Words that are common
// inside innocent names are left out (e.g. "ass" in "Cassie", "rape" in
// "Grape", "fuk" in "Fukuda").
const BLOCKED = [
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'cunt', 'slut', 'whore',
  'nigg', 'fagg', 'retard', 'porn', 'penis', 'vagina', 'pussy', 'dildo',
  'boobs', 'sexy', 'hitler',
  // A few common Filipino swear words, since most players are in the PH.
  'putang', 'tangina', 'gago', 'pakyu'
];

const LOOK_ALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };

function squash(name) {
  return name
    .toLowerCase()
    .replace(/[0-9]/g, (d) => LOOK_ALIKES[d] || d)
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1'); // "fuuuck" -> "fuck"
}

function isKind(name) {
  const flat = squash(name);
  // Check the repeated-letter-collapsed version AND a version that keeps
  // doubles, so words with real double letters ("fagg") still match.
  const flatWithDoubles = name.toLowerCase().replace(/[0-9]/g, (d) => LOOK_ALIKES[d] || d).replace(/[^a-z]/g, '');
  return !BLOCKED.some((word) => flat.includes(squash(word)) || flatWithDoubles.includes(word));
}

/**
 * Returns { ok: true, value } with the cleaned nickname, or
 * { ok: false, code } where code matches a message in js/strings.js.
 */
export function cleanNickname(raw) {
  if (typeof raw !== 'string') return { ok: false, code: 'empty' };
  // Trim and collapse inner spaces so "  Kai   Ranger " becomes "Kai Ranger".
  const value = raw.trim().replace(/\s+/g, ' ');
  if (value.length === 0) return { ok: false, code: 'empty' };
  if (value.length > MAX_LENGTH) return { ok: false, code: 'tooLong' };
  if (!ALLOWED.test(value)) return { ok: false, code: 'badChars' };
  if (!isKind(value)) return { ok: false, code: 'notAllowed' };
  return { ok: true, value };
}
