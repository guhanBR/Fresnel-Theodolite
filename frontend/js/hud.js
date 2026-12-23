// HUD & Menu overlay controller for FRESNEL THEODOLITE.

export class HUDController {
  constructor() {
    this.el = {
      hud: document.getElementById('game-hud'),
      levelBadge: document.getElementById('hud-level'),
      score: document.getElementById('hud-score'),
      timer: document.getElementById('hud-timer'),
      alignPct: document.getElementById('hud-align-pct'),
      alignFill: document.getElementById('hud-align-fill'),
      beacons: document.getElementById('hud-beacons'),
      viaducts: document.getElementById('hud-viaducts'),
      fogWrap: document.getElementById('hud-fog-wrap'),
      fogPct: document.getElementById('hud-fog-pct'),
      fogFill: document.getElementById('hud-fog-fill'),
      objective: document.getElementById('hud-objective'),
      stationBtn: document.getElementById('btn-station'),
      mobileControls: document.getElementById('mobile-controls'),
      toastContainer: document.getElementById('toast-container'),
      dbBadge: document.getElementById('db-status-badge'),

      // Overlays
      mainMenu: document.getElementById('menu-main'),
      levelSelect: document.getElementById('menu-levels'),
      howToPlay: document.getElementById('menu-howto'),
      soundMenu: document.getElementById('menu-sound'),
      leaderboardMenu: document.getElementById('menu-leaderboard'),
      pauseMenu: document.getElementById('menu-pause'),
      completeMenu: document.getElementById('menu-complete'),
      gameOverMenu: document.getElementById('menu-gameover'),

      // Dynamic containers
      completeBody: document.getElementById('complete-body'),
      btnNextLevel: document.getElementById('btn-next-level'),
      gameOverBody: document.getElementById('gameover-body'),
      levelCards: document.getElementById('level-cards'),
      leaderboardBody: document.getElementById('leaderboard-body'),
      usernameInput: document.getElementById('player-name-input'),
    };
  }

  hideAllOverlays() {
    [
      this.el.mainMenu,
      this.el.levelSelect,
      this.el.howToPlay,
      this.el.soundMenu,
      this.el.leaderboardMenu,
      this.el.pauseMenu,
      this.el.completeMenu,
      this.el.gameOverMenu,
    ].forEach((o) => o && o.classList.add('hidden'));
  }

  showGameplayHud(visible) {
    this.el.hud.classList.toggle('hidden', !visible);
    this.el.mobileControls.classList.toggle('hidden', !visible);
  }

  showMainMenu() {
    this.hideAllOverlays();
    this.el.mainMenu.classList.remove('hidden');
  }

  showPauseMenu() {
    this.hideAllOverlays();
    this.el.pauseMenu.classList.remove('hidden');
  }

  showOverlay(overlayEl) {
    this.hideAllOverlays();
    if (overlayEl) overlayEl.classList.remove('hidden');
  }

  setBackendStatus(online, dbConnected) {
    if (!this.el.dbBadge) return;
    if (online && dbConnected) {
      this.el.dbBadge.textContent = 'MySQL Connected';
      this.el.dbBadge.className = 'status-pill status-online';
    } else if (online) {
      this.el.dbBadge.textContent = 'API Live · Local Fallback';
      this.el.dbBadge.className = 'status-pill status-warn';
    } else {
      this.el.dbBadge.textContent = 'Offline · localStorage Mode';
      this.el.dbBadge.className = 'status-pill status-local';
    }
  }

  updateStats(s) {
    this.el.levelBadge.textContent = `LVL ${s.levelId} · ${s.levelName}`;
    this.el.score.textContent = String(s.score);

    const mins = Math.floor(s.timeLeft / 60);
    const secs = Math.floor(s.timeLeft % 60);
    this.el.timer.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.el.timer.classList.toggle('text-danger', s.timeLeft <= 25);

    this.el.alignPct.textContent = `${s.alignmentPct}%`;
    this.el.alignFill.style.width = `${s.alignmentPct}%`;
    this.el.alignFill.className = s.alignmentPct >= 85
      ? 'meter-fill meter-locked'
      : (s.alignmentPct >= 55 ? 'meter-fill meter-warm' : 'meter-fill');

    this.el.beacons.textContent = `${s.connectedBeacons}/${s.totalBeacons}`;
    this.el.viaducts.textContent = `${s.viaductCount}/${s.totalViaducts}`;
    this.el.objective.textContent = s.objective + (s.refracted ? ' [Refraction Active]' : '');

    if (this.el.fogWrap) {
      this.el.fogWrap.classList.toggle('hidden', !s.fogEnabled);
      if (s.fogEnabled) {
        this.el.fogPct.textContent = `${s.fogPct}%`;
        this.el.fogFill.style.width = `${s.fogPct}%`;
        this.el.fogFill.className = s.fogPct >= 75 ? 'meter-fill meter-danger' : 'meter-fill meter-fog';
      }
    }

    if (this.el.stationBtn) {
      this.el.stationBtn.classList.toggle('hidden', s.stationCount <= 1);
      if (s.stationCount > 1) {
        this.el.stationBtn.textContent = `PAD ${s.stationIndex + 1}/${s.stationCount} (E)`;
      }
    }
  }

  renderLevelSelect(storage, onSelectLevel) {
    const levels = [
      { id: 1, title: 'Level 1 – Lighthouse Calibration', desc: 'Tutorial coastal cliff. Two beacons, central theodolite, calm night.', diff: 'EASY' },
      { id: 2, title: 'Level 2 – Sea-Fog Navigation', desc: 'Three chasms, moving refraction fog bands, rotating spotlight darkness, and repositionable pads.', diff: 'MEDIUM' },
    ];

    this.el.levelCards.innerHTML = '';
    for (const lv of levels) {
      const prog = storage.state.progress[lv.id] || {};
      const unlocked = storage.isLevelUnlocked(lv.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card ${unlocked ? '' : 'locked'}`;
      card.innerHTML = `
        <div class="level-card-head">
          <span class="diff-tag diff-${lv.diff.toLowerCase()}">${lv.diff}</span>
          <span class="level-status">${prog.completed ? '✓ Completed' : (unlocked ? 'Unlocked' : 'Complete Lvl 1')}</span>
        </div>
        <h3>${lv.title}</h3>
        <p>${lv.desc}</p>
        <div class="level-meta">Best Score: <strong>${prog.bestScore || 0}</strong>${prog.bestTime ? ` · Best Time: <strong>${prog.bestTime}s</strong>` : ''}</div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast('Complete Level 1 to unlock Level 2 (or click again to practice)', 'info');
        }
        onSelectLevel(lv.id);
      });
      this.el.levelCards.appendChild(card);
    }
  }

  renderLeaderboard(result) {
    const { source, rows } = result;
    if (!rows.length) {
      this.el.leaderboardBody.innerHTML = `
        <tr><td colspan="4" class="empty-cell">No recorded runs yet. Complete a level to set the first score! (${source})</td></tr>
      `;
      return;
    }
    this.el.leaderboardBody.innerHTML = rows.map((row, idx) => `
      <tr>
        <td>#${idx + 1}</td>
        <td>${escapeHtml(row.username || 'Navigator')}</td>
        <td>LVL ${row.level_id}</td>
        <td class="score-cell">${row.score}</td>
      </tr>
    `).join('');
  }

  showLevelComplete(info) {
    this.el.completeBody.innerHTML = `
      <div class="summary-grid">
        <div class="summary-stat"><span>Final Score</span><strong>${info.score}</strong></div>
        <div class="summary-stat"><span>Completion Time</span><strong>${info.elapsedTime}s</strong></div>
        <div class="summary-stat"><span>Accuracy</span><strong>${info.accuracy}%</strong></div>
        <div class="summary-stat"><span>Time Bonus</span><strong>+${info.timeBonus}</strong></div>
        ${info.fogBonus ? `<div class="summary-stat"><span>Fog Margin Bonus</span><strong>+${info.fogBonus}</strong></div>` : ''}
      </div>
      <p class="summary-note">All laser viaducts calibrated across <strong>${escapeHtml(info.levelName)}</strong>!</p>
    `;
    this.el.btnNextLevel.classList.toggle('hidden', !info.hasNextLevel);
    this.showOverlay(this.el.completeMenu);
  }

  showGameOver(info) {
    this.el.gameOverBody.innerHTML = `
      <p class="summary-warn">${escapeHtml(info.reason)}</p>
      <div class="summary-grid">
        <div class="summary-stat"><span>Score Reached</span><strong>${info.score}</strong></div>
        <div class="summary-stat"><span>Beacons Locked</span><strong>${info.connectedCount}/${info.totalBeacons}</strong></div>
      </div>
    `;
    this.showOverlay(this.el.gameOverMenu);
  }

  showToast(message, type = 'info') {
    if (!this.el.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    this.el.toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 260);
    }, 2600);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
