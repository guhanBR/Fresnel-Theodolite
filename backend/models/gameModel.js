const { getPool } = require('../config/database');

function requirePool() {
  const pool = getPool();
  if (!pool) {
    const err = new Error('Database unavailable');
    err.statusCode = 503;
    throw err;
  }
  return pool;
}

async function findOrCreatePlayer(username) {
  const pool = requirePool();
  const [existing] = await pool.execute(
    'SELECT player_id, username, created_at FROM players WHERE username = ?',
    [username]
  );
  if (existing.length > 0) return existing[0];

  const [result] = await pool.execute(
    'INSERT INTO players (username) VALUES (?)',
    [username]
  );
  return {
    player_id: result.insertId,
    username,
    created_at: new Date().toISOString(),
  };
}

async function getPlayerById(playerId) {
  const pool = requirePool();
  const [rows] = await pool.execute(
    'SELECT player_id, username, created_at FROM players WHERE player_id = ?',
    [playerId]
  );
  return rows[0] || null;
}

async function getProgressByPlayer(playerId) {
  const pool = requirePool();
  const [rows] = await pool.execute(
    `SELECT progress_id, player_id, level_id, completion_status, best_score, completion_time
     FROM level_progress
     WHERE player_id = ?
     ORDER BY level_id ASC`,
    [playerId]
  );
  return rows;
}

async function upsertLevelProgress({ player_id, level_id, completion_status, best_score, completion_time }) {
  const pool = requirePool();
  await pool.execute(
    `INSERT INTO level_progress (player_id, level_id, completion_status, best_score, completion_time)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       completion_status = IF(VALUES(completion_status) = 'completed', 'completed', completion_status),
       best_score = GREATEST(best_score, VALUES(best_score)),
       completion_time = CASE
         WHEN VALUES(completion_time) IS NULL THEN completion_time
         WHEN completion_time IS NULL THEN VALUES(completion_time)
         ELSE LEAST(completion_time, VALUES(completion_time))
       END`,
    [player_id, level_id, completion_status, best_score, completion_time]
  );
  return getProgressByPlayer(player_id);
}

async function insertScore({ player_id, level_id, score }) {
  const pool = requirePool();
  const [result] = await pool.execute(
    'INSERT INTO game_scores (player_id, level_id, score) VALUES (?, ?, ?)',
    [player_id, level_id, score]
  );
  return {
    score_id: result.insertId,
    player_id,
    level_id,
    score,
  };
}

async function getLeaderboard(levelId = null, limit = 10) {
  const pool = requirePool();
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  if (levelId) {
    const [rows] = await pool.execute(
      `SELECT gs.score_id, p.username, gs.level_id, gs.score, gs.played_at
       FROM game_scores gs
       JOIN players p ON p.player_id = gs.player_id
       WHERE gs.level_id = ?
       ORDER BY gs.score DESC, gs.played_at ASC
       LIMIT ${safeLimit}`,
      [levelId]
    );
    return rows;
  }
  const [rows] = await pool.execute(
    `SELECT gs.score_id, p.username, gs.level_id, gs.score, gs.played_at
     FROM game_scores gs
     JOIN players p ON p.player_id = gs.player_id
     ORDER BY gs.score DESC, gs.played_at ASC
     LIMIT ${safeLimit}`
  );
  return rows;
}

module.exports = {
  findOrCreatePlayer,
  getPlayerById,
  getProgressByPlayer,
  upsertLevelProgress,
  insertScore,
  getLeaderboard,
};
