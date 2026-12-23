// Player profile, progress tracking, leaderboard API client,
// and seamless localStorage fallback when backend/MySQL is unavailable.

const STORAGE_KEY = 'fresnel_theodolite_state_v1';

export class PlayerStorage {
  constructor() {
    this.apiBase = '/api';
    this.online = false;
    this.dbConnected = false;
    this.state = this.loadLocal();
  }

  defaultState() {
    return {
      playerId: null,
      username: 'Navigator',
      progress: {
        1: { completed: false, bestScore: 0, bestTime: null },
        2: { completed: false, bestScore: 0, bestTime: null },
      },
      scores: [],
    };
  }

  loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...this.defaultState(),
        ...parsed,
        progress: {
          1: { completed: false, bestScore: 0, bestTime: null, ...(parsed.progress?.[1] || {}) },
          2: { completed: false, bestScore: 0, bestTime: null, ...(parsed.progress?.[2] || {}) },
        },
      };
    } catch (_) {
      return this.defaultState();
    }
  }

  saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (_) {
      // Ignore quota errors
    }
  }

  get username() {
    return this.state.username || 'Navigator';
  }

  async checkHealth() {
    try {
      const res = await fetch(`${this.apiBase}/health`, { method: 'GET' });
      if (!res.ok) throw new Error('Offline');
      const data = await res.json();
      this.online = true;
      this.dbConnected = Boolean(data.database === 'connected');
      return data;
    } catch (_) {
      this.online = false;
      this.dbConnected = false;
      return { status: 'offline', database: 'localStorage' };
    }
  }

  async setUsername(name) {
    const clean = String(name || '').trim().slice(0, 28) || 'Navigator';
    this.state.username = clean;
    this.saveLocal();

    if (this.online && this.dbConnected) {
      try {
        const res = await fetch(`${this.apiBase}/players`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: clean }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.player?.player_id) {
            this.state.playerId = data.player.player_id;
            this.saveLocal();
            await this.syncProgressFromServer();
          }
        }
      } catch (_) {
        // Silently keep local profile
      }
    }
    return this.state;
  }

  async syncProgressFromServer() {
    if (!this.online || !this.dbConnected || !this.state.playerId) return;
    try {
      const res = await fetch(`${this.apiBase}/levels/${this.state.playerId}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.progress)) {
        for (const row of data.progress) {
          const lid = Number(row.level_id);
          if (lid === 1 || lid === 2) {
            const cur = this.state.progress[lid];
            this.state.progress[lid] = {
              completed: Boolean(cur.completed || row.completion_status === 'completed'),
              bestScore: Math.max(cur.bestScore || 0, Number(row.best_score) || 0),
              bestTime: row.completion_time != null
                ? (cur.bestTime != null ? Math.min(cur.bestTime, Number(row.completion_time)) : Number(row.completion_time))
                : cur.bestTime,
            };
          }
        }
        this.saveLocal();
      }
    } catch (_) {
      // Ignore network failure
    }
  }

  isLevelUnlocked(levelId) {
    if (levelId === 1) return true;
    return Boolean(this.state.progress[1]?.completed);
  }

  async recordLevelCompletion(levelId, score, completionTimeSec) {
    const lid = Number(levelId);
    const numScore = Math.max(0, Math.round(score));
    const numTime = Math.max(1, Math.round(completionTimeSec));

    const prev = this.state.progress[lid] || { completed: false, bestScore: 0, bestTime: null };
    this.state.progress[lid] = {
      completed: true,
      bestScore: Math.max(prev.bestScore, numScore),
      bestTime: prev.bestTime != null ? Math.min(prev.bestTime, numTime) : numTime,
    };

    this.state.scores.unshift({
      username: this.username,
      level_id: lid,
      score: numScore,
      played_at: new Date().toISOString(),
    });
    this.state.scores = this.state.scores.slice(0, 40);
    this.saveLocal();

    if (this.online && this.dbConnected) {
      try {
        if (!this.state.playerId) {
          await this.setUsername(this.username);
        }
        if (this.state.playerId) {
          await fetch(`${this.apiBase}/levels/progress`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              player_id: this.state.playerId,
              level_id: lid,
              completion_status: 'completed',
              best_score: numScore,
              completion_time: numTime,
            }),
          });
          await fetch(`${this.apiBase}/scores`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              player_id: this.state.playerId,
              level_id: lid,
              score: numScore,
            }),
          });
        }
      } catch (_) {
        // Fallback already saved locally
      }
    }
  }

  async getLeaderboard(levelId = null) {
    if (this.online && this.dbConnected) {
      try {
        const qs = levelId ? `?level_id=${encodeURIComponent(levelId)}` : '';
        const res = await fetch(`${this.apiBase}/scores/leaderboard${qs}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.leaderboard)) return { source: 'mysql', rows: data.leaderboard };
        }
      } catch (_) {
        // Fall through to localStorage
      }
    }
    const filtered = this.state.scores
      .filter((s) => !levelId || Number(s.level_id) === Number(levelId))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    return { source: 'local', rows: filtered };
  }
}
