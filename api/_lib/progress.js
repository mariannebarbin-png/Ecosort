/**
 * Builds the progress answer sent to the game.
 *
 * The unlocked level is CALCULATED here from saved, server-checked runs.
 * The browser can never just say "unlock level 3": it has to pass level 2,
 * and that run has to survive validate-run.js first.
 */
export function unlockedLevelFrom(progressRows, levelCount) {
  const passed = new Set(progressRows.filter((row) => row.passed).map((row) => row.level));
  let unlocked = 1;
  while (unlocked < levelCount && passed.has(unlocked)) unlocked += 1;
  return unlocked;
}

export function buildProgressPayload(player, progressRows, levels) {
  const byLevel = {};
  let totalScore = 0;
  for (const row of progressRows) {
    byLevel[row.level] = { bestScore: row.bestScore, bestAccuracy: row.bestAccuracy, passed: row.passed };
    totalScore += row.bestScore;
  }
  return {
    nickname: player.nickname,
    unlockedLevel: unlockedLevelFrom(progressRows, levels.length),
    levels: byLevel,
    totalScore,
    discovered: player.discovered || []
  };
}
