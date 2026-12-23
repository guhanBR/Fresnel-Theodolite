// Entry point bootstrapping AudioEngine, PlayerStorage, HUD, and FresnelGame.

import { AudioEngine } from './audio.js';
import { FresnelGame } from './game.js';
import { HUDController } from './hud.js';
import { PlayerStorage } from './player.js';

const canvas = document.getElementById('game-canvas');
const audio = new AudioEngine();
const storage = new PlayerStorage();
const hud = new HUDController();
const game = new FresnelGame(canvas, audio, storage, hud);

// Check backend & MySQL health gracefully (falls back to localStorage automatically)
storage.checkHealth().then(() => {
  hud.setBackendStatus(storage.online, storage.dbConnected);
});

// Restore username in menu
if (hud.el.usernameInput) {
  hud.el.usernameInput.value = storage.username;
  hud.el.usernameInput.addEventListener('change', (e) => {
    storage.setUsername(e.target.value);
    hud.showToast(`Navigator profile set: ${storage.username}`, 'info');
  });
}

// Main Menu buttons
document.getElementById('btn-start').addEventListener('click', () => {
  storage.setUsername(hud.el.usernameInput?.value || storage.username);
  game.startLevel(1);
});

document.getElementById('btn-levels').addEventListener('click', () => {
  audio.playClick();
  hud.renderLevelSelect(storage, (lvId) => game.startLevel(lvId));
  hud.showOverlay(hud.el.levelSelect);
});

document.getElementById('btn-howto').addEventListener('click', () => {
  audio.playClick();
  hud.showOverlay(hud.el.howToPlay);
});

document.getElementById('btn-sound').addEventListener('click', () => {
  audio.playClick();
  hud.showOverlay(hud.el.soundMenu);
});

document.getElementById('btn-leaderboard').addEventListener('click', async () => {
  audio.playClick();
  hud.showOverlay(hud.el.leaderboardMenu);
  const data = await storage.getLeaderboard();
  hud.renderLeaderboard(data);
});

document.getElementById('btn-exit').addEventListener('click', () => {
  audio.playClick();
  hud.showToast('Safe harbor, Navigator! Close this tab anytime to exit.', 'info');
});

// Back buttons returning to main menu
document.querySelectorAll('[data-back="main"]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.playClick();
    hud.showMainMenu();
  });
});

// Gameplay HUD buttons
document.getElementById('btn-pause').addEventListener('click', () => {
  audio.playClick();
  game.pause();
});

document.getElementById('btn-restart').addEventListener('click', () => {
  game.restartLevel();
});

document.getElementById('btn-fire-hud').addEventListener('click', () => {
  game.activateLaser();
});

document.getElementById('btn-station').addEventListener('click', () => {
  game.cycleStation(1);
});

// Pause overlay buttons
document.getElementById('btn-resume').addEventListener('click', () => {
  audio.playClick();
  game.resume();
});

document.getElementById('btn-pause-restart').addEventListener('click', () => {
  game.restartLevel();
});

document.getElementById('btn-pause-menu').addEventListener('click', () => {
  audio.playClick();
  game.returnToMenu();
});

// Level Complete buttons
document.getElementById('btn-next-level').addEventListener('click', () => {
  game.startLevel(game.currentLevelId + 1);
});

document.getElementById('btn-complete-replay').addEventListener('click', () => {
  game.restartLevel();
});

document.getElementById('btn-complete-menu').addEventListener('click', () => {
  audio.playClick();
  game.returnToMenu();
});

// Game Over buttons
document.getElementById('btn-gameover-retry').addEventListener('click', () => {
  game.restartLevel();
});

document.getElementById('btn-gameover-menu').addEventListener('click', () => {
  audio.playClick();
  game.returnToMenu();
});

// Sound settings controls
const soundToggle = document.getElementById('sound-toggle');
const soundVolume = document.getElementById('sound-volume');
const soundVal = document.getElementById('sound-volume-val');

soundToggle.checked = audio.enabled;
soundVolume.value = Math.round(audio.volume * 100);
soundVal.textContent = `${Math.round(audio.volume * 100)}%`;

soundToggle.addEventListener('change', (e) => {
  audio.unlock();
  audio.setEnabled(e.target.checked);
  if (e.target.checked) audio.playClick();
});

soundVolume.addEventListener('input', (e) => {
  const pct = Number(e.target.value);
  soundVal.textContent = `${pct}%`;
  audio.setVolume(pct / 100);
});

document.getElementById('btn-test-sound').addEventListener('click', () => {
  audio.unlock();
  audio.playLaserLock();
});

// Mobile touch hold buttons
const bindHold = (id, ctrl) => {
  const btn = document.getElementById(id);
  if (!btn) return;
  const on = (e) => { e.preventDefault(); audio.unlock(); game.setMobileControl(ctrl, true); };
  const off = () => game.setMobileControl(ctrl, false);
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
};
bindHold('mob-left', 'left');
bindHold('mob-right', 'right');
bindHold('mob-up', 'up');
bindHold('mob-down', 'down');

document.getElementById('mob-fire').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.activateLaser();
});

// Start simulation loop
hud.showMainMenu();
hud.showGameplayHud(false);
game.startLoop();
