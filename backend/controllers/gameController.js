const model = require('../models/gameModel');

function sendError(res, err) {
  const status = err.statusCode || 500;
  res.status(status).json({
    error: status === 503 ? 'MySQL database is unavailable. Use localStorage fallback.' : err.message || 'Internal server error',
  });
}

async function createOrGetPlayer(req, res) {
  try {
    const raw = String(req.body?.username || '').trim();
    if (!raw || raw.length > 50) {
      return res.status(400).json({ error: 'username must be between 1 and 50 characters.' });
    }
    const clean = raw.replace(/[<>]/g, '');
    const player = await model.findOrCreatePlayer(clean);
    return res.status(200).json({ player });
  } catch (err) {
    return sendError(res, err);
  }
}

async function getPlayer(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid player id.' });
    }
    const player = await model.getPlayerById(id);
    if (!player) return res.status(404).json({ error: 'Player not found.' });
    const progress = await model.getProgressByPlayer(id);
    return res.json({ player, progress });
  } catch (err) {
    return sendError(res, err);
  }
}

async function getPlayerProgress(req, res) {
  try {
    const playerId = Number(req.params.playerId);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      return res.status(400).json({ error: 'Invalid playerId.' });
    }
    const progress = await model.getProgressByPlayer(playerId);
    return res.json({ progress });
  } catch (err) {
    return sendError(res, err);
  }
}

async function saveLevelProgress(req, res) {
  try {
    const player_id = Number(req.body?.player_id);
    const level_id = Number(req.body?.level_id);
    const best_score = Math.max(0, Math.round(Number(req.body?.best_score) || 0));
    const completion_status = req.body?.completion_status === 'completed' ? 'completed' : 'in_progress';
    const completion_time = req.body?.completion_time != null
      ? Math.max(1, Math.round(Number(req.body.completion_time)))
      : null;

    if (!Number.isInteger(player_id) || player_id <= 0) {
      return res.status(400).json({ error: 'Valid player_id is required.' });
    }
    if (!Number.isInteger(level_id) || level_id < 1 || level_id > 20) {
      return res.status(400).json({ error: 'Valid level_id is required.' });
    }

    const progress = await model.upsertLevelProgress({
      player_id,
      level_id,
      completion_status,
      best_score,
      completion_time,
    });
    return res.status(200).json({ progress });
  } catch (err) {
    return sendError(res, err);
  }
}

async function saveScore(req, res) {
  try {
    const player_id = Number(req.body?.player_id);
    const level_id = Number(req.body?.level_id);
    const score = Math.round(Number(req.body?.score));

    if (!Number.isInteger(player_id) || player_id <= 0) {
      return res.status(400).json({ error: 'Valid player_id is required.' });
    }
    if (!Number.isInteger(level_id) || level_id < 1 || level_id > 20) {
      return res.status(400).json({ error: 'Valid level_id is required.' });
    }
    if (!Number.isFinite(score) || score < 0) {
      return res.status(400).json({ error: 'Valid non-negative score is required.' });
    }

    const saved = await model.insertScore({ player_id, level_id, score });
    return res.status(201).json({ score: saved });
  } catch (err) {
    return sendError(res, err);
  }
}

async function leaderboard(req, res) {
  try {
    const levelId = req.query.level_id ? Number(req.query.level_id) : null;
    if (levelId !== null && (!Number.isInteger(levelId) || levelId < 1)) {
      return res.status(400).json({ error: 'Invalid level_id filter.' });
    }
    const rows = await model.getLeaderboard(levelId, req.query.limit || 10);
    return res.json({ leaderboard: rows });
  } catch (err) {
    return sendError(res, err);
  }
}

module.exports = {
  createOrGetPlayer,
  getPlayer,
  getPlayerProgress,
  saveLevelProgress,
  saveScore,
  leaderboard,
};
