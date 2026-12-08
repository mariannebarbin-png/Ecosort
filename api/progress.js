/**
 * GET  /api/progress?nickname=Kai      (header X-Player-Key)
 *      -> this player's unlocked level, best scores and discovered items.
 *
 * POST /api/progress  { nickname, discovered?: [itemId...] }
 *      - New nickname: creates the player and returns a playerKey ONCE (201).
 *        The browser must keep it; the server only stores its hash.
 *      - Existing nickname + correct key: adds discovered items, returns progress.
 *      - Existing nickname + wrong/missing key: 409 "taken".
 *
 * Note: the unlocked level cannot be posted. It is worked out on the server
 * from runs that passed validation (see _lib/progress.js).
 */
import { allowMethods, getQuery, readJson, sendJson, sendError, withErrors } from './_lib/http.js';
import { getRepo } from './_lib/db.js';
import { cleanNickname } from './_lib/nickname.js';
import { newPlayerKey, hashKey, keyMatches, readPlayerKey, requirePlayer } from './_lib/player-auth.js';
import { buildProgressPayload } from './_lib/progress.js';
import { RepoError } from './_lib/repo-errors.js';

const MAX_DISCOVERED_PER_CALL = 64;

export default withErrors(async (req, res) => {
  if (!allowMethods(req, res, ['GET', 'POST'])) return;
  const repo = await getRepo();
  const levels = await repo.listLevels();

  if (req.method === 'GET') {
    const name = cleanNickname(getQuery(req).get('nickname'));
    if (!name.ok) return sendError(res, 400, `nickname_${name.code}`, 'That nickname is not valid.');
    const player = await requirePlayer(repo, name.value, readPlayerKey(req));
    const rows = await repo.getProgress(player.id);
    return sendJson(res, 200, buildProgressPayload(player, rows, levels));
  }

  // POST
  const body = await readJson(req);
  const name = cleanNickname(body.nickname);
  if (!name.ok) return sendError(res, 400, `nickname_${name.code}`, 'That nickname is not allowed.');
  const discovered = Array.isArray(body.discovered)
    ? body.discovered.filter((id) => typeof id === 'string').slice(0, MAX_DISCOVERED_PER_CALL)
    : [];

  let player = await repo.findPlayerByNickname(name.value);
  let playerKey = null;

  if (!player) {
    playerKey = newPlayerKey();
    try {
      player = await repo.createPlayer({ nickname: name.value, keyHash: hashKey(playerKey) });
    } catch (err) {
      // Two devices picked the same new name at the same moment.
      if (err instanceof RepoError && err.code === 'taken') {
        return sendError(res, 409, 'nickname_taken', 'That nickname is already taken.');
      }
      throw err;
    }
  } else if (!keyMatches(readPlayerKey(req), player.keyHash)) {
    return sendError(res, 409, 'nickname_taken', 'That nickname is already taken.');
  }

  if (discovered.length) player.discovered = await repo.addDiscoveries(player.id, discovered);
  const rows = await repo.getProgress(player.id);
  const payload = buildProgressPayload(player, rows, levels);
  return sendJson(res, playerKey ? 201 : 200, playerKey ? { ...payload, playerKey } : payload);
});
