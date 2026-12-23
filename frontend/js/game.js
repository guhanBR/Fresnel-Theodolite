// Core 2D simulation engine for FRESNEL THEODOLITE – Beacon Prism Simulation.

import { Beacon } from './beacon.js';
import { getSpotlightVisibility } from './collision.js';
import { FogSystem } from './fog.js';
import { LaserSystem, ParticleSystem } from './laser.js';
import { LEVELS, WORLD_HEIGHT, WORLD_WIDTH } from './levels.js';
import { Theodolite } from './theodolite.js';

export const GAME_STATES = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  COMPLETED: 'COMPLETED',
  GAME_OVER: 'GAME_OVER',
};

export class FresnelGame {
  constructor(canvas, audio, storage, hud) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.storage = storage;
    this.hud = hud;

    // Offscreen darkness mask for Level 2 lighthouse spotlight cone visibility
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = WORLD_WIDTH;
    this.maskCanvas.height = WORLD_HEIGHT;
    this.maskCtx = this.maskCanvas.getContext('2d');

    this.state = GAME_STATES.MENU;
    this.currentLevelId = 1;
    this.level = LEVELS[1];

    this.beacons = [];
    this.selectedBeaconId = null;
    this.theodolite = null;
    this.fog = null;
    this.laser = new LaserSystem(WORLD_WIDTH, WORLD_HEIGHT);
    this.particles = new ParticleSystem();

    this.score = 0;
    this.timeLeft = 180;
    this.elapsedTime = 0;
    this.alignmentPct = 0;
    this.lastRay = { points: [], refractedCount: 0 };
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.fogHornPlayed = false;

    this.worldTime = 0;
    this.lighthouse = {
      x: 132,
      y: 196,
      beamAngle: 0.14,
      beamLength: 1080,
      beamHalfWidth: 0.22,
    };

    // Ambient background stars
    this.stars = Array.from({ length: 72 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * 340,
      r: 0.7 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 2.1,
    }));

    // Input state
    this.keys = new Set();
    this.mobileControls = { left: false, right: false, up: false, down: false };
    this.dragging = false;
    this.pointerWorld = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };

    // Viewport transform cache
    this.viewScale = 1;
    this.viewOffsetX = 0;
    this.viewOffsetY = 0;
    this.lastFrame = 0;
    this.rafId = null;
    this.hudTimer = 0;

    this.loadLevel(1, { stayInMenu: true });
    this.bindEvents();
    this.handleResize();
  }

  startLoop() {
    this.lastFrame = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.handleResize());

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        if (this.state === GAME_STATES.PLAYING) e.preventDefault();
      }
      // Don't hijack typing inside username input
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

      this.keys.add(e.code);

      if (e.code === 'Escape') {
        if (this.state === GAME_STATES.PLAYING) this.pause();
        else if (this.state === GAME_STATES.PAUSED) this.resume();
        return;
      }

      if (this.state !== GAME_STATES.PLAYING) return;

      if (e.code === 'Space') {
        this.activateLaser();
      } else if (e.code === 'KeyR') {
        this.restartLevel();
      } else if (e.code === 'KeyQ') {
        this.cycleStation(-1);
      } else if (e.code === 'KeyE' || e.code === 'Tab') {
        this.cycleStation(1);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== GAME_STATES.PLAYING) return;
      this.audio.unlock();
      const pt = this.screenToWorld(e.clientX, e.clientY);
      this.pointerWorld = pt;

      // 1) Check if clicking a beacon node
      const clickedBeacon = this.beacons.find((b) => b.containsPoint(pt.x, pt.y, 18));
      if (clickedBeacon) {
        this.selectBeacon(clickedBeacon.id);
        this.theodolite.aimAt(clickedBeacon.x, clickedBeacon.y);
        this.audio.playSelectBeacon();
        this.particles.burst(clickedBeacon.x, clickedBeacon.y, '#38bdf8', 8, 60);
        this.pushHud();
        return;
      }

      // 2) Check if clicking a survey station pad in Level 2
      if (this.theodolite.stations.length > 1) {
        const hitIdx = this.theodolite.stations.findIndex((s) => (
          Math.hypot(pt.x - s.x, pt.y - (s.y + 18)) <= 48
        ));
        if (hitIdx !== -1 && hitIdx !== this.theodolite.stationIndex) {
          this.theodolite.setStation(hitIdx);
          this.audio.playMoveStation();
          this.hud.showToast(`Moved to ${this.theodolite.stations[hitIdx].label}`, 'info');
          this.particles.burst(this.theodolite.stations[hitIdx].x, this.theodolite.stations[hitIdx].y + 18, '#fbbf24', 12, 85);
          this.pushHud();
          return;
        }
      }

      // 3) Otherwise drag to aim theodolite
      this.dragging = true;
      this.theodolite.aimAt(pt.x, pt.y);
      this.audio.playDialTick();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pt = this.screenToWorld(e.clientX, e.clientY);
      this.pointerWorld = pt;

      for (const b of this.beacons) {
        b.hover = this.state === GAME_STATES.PLAYING && b.containsPoint(pt.x, pt.y, 16);
      }

      if (this.dragging && this.state === GAME_STATES.PLAYING) {
        this.theodolite.aimAt(pt.x, pt.y);
        this.audio.playDialTick();
      }
    });

    const endDrag = () => {
      this.dragging = false;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  handleResize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, rect.width);
    const h = Math.max(240, rect.height);

    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    // Cover-fit virtual 1280x720 keeping entire gameplay area visible (contain-fit centered)
    const scaleX = w / WORLD_WIDTH;
    const scaleY = h / WORLD_HEIGHT;
    this.viewScale = Math.min(scaleX, scaleY);
    this.viewOffsetX = (w - WORLD_WIDTH * this.viewScale) / 2;
    this.viewOffsetY = (h - WORLD_HEIGHT * this.viewScale) / 2;
    this.dpr = dpr;
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.viewOffsetX) / this.viewScale,
      y: (sy - this.viewOffsetY) / this.viewScale,
    };
  }

  loadLevel(levelId, { stayInMenu = false } = {}) {
    const def = LEVELS[levelId] || LEVELS[1];
    this.currentLevelId = def.id;
    this.level = def;

    this.beacons = def.beacons.map((b) => new Beacon(b));
    this.selectBeacon(this.beacons[0]?.id || null);

    this.theodolite = new Theodolite(def.stations, def.initialAngle ?? -0.25);
    this.fog = new FogSystem(def);
    this.laser.reset();
    this.particles = new ParticleSystem();

    this.lighthouse = {
      ...def.lighthouse,
      beamAngle: def.lighthouse.baseAngle,
    };

    this.score = 0;
    this.timeLeft = def.timeLimit;
    this.elapsedTime = 0;
    this.alignmentPct = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.fogHornPlayed = false;

    this.state = stayInMenu ? GAME_STATES.MENU : GAME_STATES.PLAYING;
    this.pushHud();
  }

  startLevel(levelId) {
    this.audio.unlock();
    this.audio.playClick();
    this.loadLevel(levelId, { stayInMenu: false });
    this.hud.hideAllOverlays();
    this.hud.showGameplayHud(true);
    this.hud.showToast(`${this.level.subtitle}: ${this.level.name}`, 'info');
  }

  restartLevel() {
    this.audio.playClick();
    this.loadLevel(this.currentLevelId, { stayInMenu: false });
    this.hud.hideAllOverlays();
    this.hud.showGameplayHud(true);
    this.hud.showToast('Level reset', 'info');
  }

  pause() {
    if (this.state !== GAME_STATES.PLAYING) return;
    this.state = GAME_STATES.PAUSED;
    this.hud.showPauseMenu();
  }

  resume() {
    if (this.state !== GAME_STATES.PAUSED) return;
    this.state = GAME_STATES.PLAYING;
    this.hud.hideAllOverlays();
  }

  returnToMenu() {
    this.state = GAME_STATES.MENU;
    this.loadLevel(1, { stayInMenu: true });
    this.hud.showGameplayHud(false);
    this.hud.showMainMenu();
  }

  selectBeacon(id) {
    this.selectedBeaconId = id;
    for (const b of this.beacons) {
      b.selected = b.id === id;
    }
  }

  getSelectedBeacon() {
    return this.beacons.find((b) => b.id === this.selectedBeaconId) || this.beacons.find((b) => !b.connected) || null;
  }

  cycleStation(dir = 1) {
    if (this.theodolite.cycleStation(dir)) {
      this.audio.playMoveStation();
      const st = this.theodolite.stations[this.theodolite.stationIndex];
      this.hud.showToast(`Station: ${st.label}`, 'info');
      this.particles.burst(st.x, st.y + 16, '#fbbf24', 10, 80);
      this.pushHud();
    }
  }

  setMobileControl(name, active) {
    this.mobileControls[name] = Boolean(active);
  }

  activateLaser() {
    if (this.state !== GAME_STATES.PLAYING) return;
    this.audio.unlock();
    this.shotsFired++;
    this.theodolite.triggerRecoil();

    const target = this.getSelectedBeacon();
    const muzzle = this.theodolite.muzzle;
    const ray = this.laser.traceRay(muzzle.x, muzzle.y, this.theodolite.totalAngle, this.fog.bands);
    this.lastRay = ray;

    // Evaluate against selected beacon, or any unconnected beacon if the ray clearly hits it
    let evalTarget = target;
    let bestEval = this.laser.evaluateAlignment(ray.points, evalTarget);
    if (!bestEval.locked) {
      for (const b of this.beacons) {
        if (b.connected) continue;
        const alt = this.laser.evaluateAlignment(ray.points, b);
        if (alt.locked && alt.percent >= bestEval.percent) {
          evalTarget = b;
          bestEval = alt;
        }
      }
    }

    if (evalTarget && bestEval.locked && !evalTarget.connected) {
      this.shotsHit++;
      evalTarget.triggerLockFlash();
      this.laser.fireBeam(ray.points, true);
      this.particles.burst(evalTarget.x, evalTarget.y, '#34d399', 26, 175);
      this.particles.burst(evalTarget.x, evalTarget.y, '#fef08a', 14, 120);
      this.audio.playLaserLock();

      const precisionBonus = Math.round(bestEval.percent * 1.5);
      this.score += 500 + precisionBonus;

      // Build any required laser viaducts whose endpoints are now both connected
      let newViaducts = 0;
      for (const [idA, idB] of this.level.requiredConnections) {
        const bA = this.beacons.find((b) => b.id === idA);
        const bB = this.beacons.find((b) => b.id === idB);
        if (bA && bB && bA.connected && bB.connected) {
          if (this.laser.addViaduct(bA, bB)) {
            newViaducts++;
            this.score += 300;
            this.particles.burst((bA.x + bB.x) / 2, (bA.y + bB.y) / 2, '#6ee7b7', 22, 140);
          }
        }
      }

      if (newViaducts > 0) {
        this.hud.showToast(`Laser viaduct formed! (+${500 + precisionBonus + newViaducts * 300})`, 'success');
      } else {
        this.hud.showToast(`${evalTarget.label} locked! (+${500 + precisionBonus})`, 'success');
      }

      // Auto-select next unconnected beacon
      const next = this.beacons.find((b) => !b.connected);
      if (next) {
        this.selectBeacon(next.id);
      }

      // Check victory condition
      if (this.laser.viaducts.length >= this.level.requiredConnections.length) {
        this.handleLevelComplete();
      }
    } else if (evalTarget && evalTarget.connected && bestEval.locked) {
      this.laser.fireBeam(ray.points, true);
      this.audio.playClick();
      this.hud.showToast(`${evalTarget.label} is already locked`, 'info');
    } else {
      // Misaligned shot feedback
      this.laser.fireBeam(ray.points, false);
      this.audio.playMiss();
      this.score = Math.max(0, this.score - 25);
      const endPt = ray.points[ray.points.length - 1] || muzzle;
      this.particles.burst(Math.min(WORLD_WIDTH - 20, Math.max(20, endPt.x)), Math.min(WORLD_HEIGHT - 20, Math.max(20, endPt.y)), '#f87171', 12, 95);
      this.hud.showToast(`Misaligned (${bestEval.percent}%) — adjust aim & try again`, 'warn');
    }

    this.pushHud();
  }

  handleLevelComplete() {
    this.state = GAME_STATES.COMPLETED;
    const timeBonus = Math.round(this.timeLeft) * 10;
    const fogBonus = this.fog.active ? Math.max(0, (100 - this.fog.percent) * 5) : 0;
    this.score += timeBonus + fogBonus;

    this.audio.playLevelComplete();
    this.storage.recordLevelCompletion(this.currentLevelId, this.score, this.elapsedTime);

    this.hud.showLevelComplete({
      levelId: this.currentLevelId,
      levelName: this.level.name,
      score: this.score,
      timeBonus,
      fogBonus,
      elapsedTime: Math.round(this.elapsedTime),
      accuracy: this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 100,
      hasNextLevel: Boolean(LEVELS[this.currentLevelId + 1]),
    });
  }

  handleGameOver(reason) {
    this.state = GAME_STATES.GAME_OVER;
    this.audio.playGameOver();
    this.hud.showGameOver({
      levelId: this.currentLevelId,
      levelName: this.level.name,
      reason,
      score: this.score,
      connectedCount: this.beacons.filter((b) => b.connected).length,
      totalBeacons: this.beacons.length,
    });
  }

  update(dt) {
    this.worldTime += dt;

    // Lighthouse always sweeps gently even in menu for atmospheric background
    const lh = this.level.lighthouse;
    this.lighthouse.beamAngle = lh.baseAngle + Math.sin(this.worldTime * lh.sweepSpeed) * lh.sweepAmp;

    // Update beacons & particles always
    for (const b of this.beacons) b.update(dt);
    this.particles.update(dt);
    this.laser.update(dt);
    this.theodolite.update(dt);

    if (this.state === GAME_STATES.MENU) {
      this.fog.update(dt, false);
      return;
    }

    if (this.state !== GAME_STATES.PLAYING) return;

    // Keyboard & mobile aiming
    const rotLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.mobileControls.left;
    const rotRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.mobileControls.right;
    const fineUp = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.mobileControls.up;
    const fineDown = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.mobileControls.down;

    if (rotLeft) {
      this.theodolite.rotate(-this.theodolite.rotateSpeed * dt);
      this.audio.playDialTick();
    }
    if (rotRight) {
      this.theodolite.rotate(this.theodolite.rotateSpeed * dt);
      this.audio.playDialTick();
    }
    if (fineUp) {
      this.theodolite.adjustFine(-this.theodolite.fineSpeed * dt);
      this.audio.playDialTick();
    }
    if (fineDown) {
      this.theodolite.adjustFine(this.theodolite.fineSpeed * dt);
      this.audio.playDialTick();
    }

    // Countdown timer
    this.elapsedTime += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.handleGameOver('Time expired before all laser viaducts were calibrated.');
      return;
    }

    // Fog dynamics
    this.fog.update(dt, false);
    if (this.fog.active && this.fog.percent >= 80 && !this.fogHornPlayed) {
      this.fogHornPlayed = true;
      this.audio.playFogHorn();
      this.hud.showToast('WARNING: Sea-fog approaching critical density!', 'warn');
    }
    if (this.fog.isCritical) {
      this.handleGameOver('Sea-fog reached critical density and obscured the beacons.');
      return;
    }

    // Live refracted sighting ray & alignment calculation
    const muzzle = this.theodolite.muzzle;
    this.lastRay = this.laser.traceRay(muzzle.x, muzzle.y, this.theodolite.totalAngle, this.fog.bands);
    const target = this.getSelectedBeacon();
    const evalRes = this.laser.evaluateAlignment(this.lastRay.points, target);
    this.alignmentPct = evalRes.percent;

    // Throttle HUD DOM updates to ~15Hz for smooth performance
    this.hudTimer += dt;
    if (this.hudTimer >= 0.066) {
      this.hudTimer = 0;
      this.pushHud();
    }
  }

  pushHud() {
    this.hud.updateStats({
      levelId: this.currentLevelId,
      levelName: this.level.name,
      score: this.score,
      timeLeft: this.timeLeft,
      alignmentPct: this.alignmentPct,
      connectedBeacons: this.beacons.filter((b) => b.connected).length,
      totalBeacons: this.beacons.length,
      viaductCount: this.laser.viaducts.length,
      totalViaducts: this.level.requiredConnections.length,
      fogPct: this.fog.percent,
      fogEnabled: this.fog.active,
      objective: this.level.objective,
      stationCount: this.theodolite.stations.length,
      stationIndex: this.theodolite.stationIndex,
      refracted: (this.lastRay.refractedCount || 0) > 0,
    });
  }

  // ---------------- RENDER PIPELINE ----------------
  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Outer letterbox background
    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, this.canvas.width / this.dpr, this.canvas.height / this.dpr);

    // Virtual world transform
    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.clip();

    this.drawSky(ctx);
    this.drawOcean(ctx);
    this.drawLighthouse(ctx);
    this.drawCliffs(ctx);
    this.drawChasmLabels(ctx);
    this.drawSpotlightBeam(ctx);
    this.fog.drawBands(ctx, this.lighthouse);
    this.theodolite.drawStations(ctx);
    this.laser.drawViaducts(ctx);

    if (this.state === GAME_STATES.PLAYING || this.state === GAME_STATES.PAUSED) {
      this.laser.drawSightingRay(ctx, this.lastRay.points, this.alignmentPct, (this.lastRay.refractedCount || 0) > 0);
    }
    this.laser.drawFiredBeam(ctx);

    // Draw beacons with lighthouse visibility factor
    for (const b of this.beacons) {
      const vis = this.level.fogEnabled
        ? getSpotlightVisibility(b.x, b.y, this.lighthouse, 0.32)
        : 1;
      b.draw(ctx, vis);
    }

    this.theodolite.draw(ctx, this.alignmentPct);
    this.particles.draw(ctx);
    this.fog.drawAmbientMist(ctx, WORLD_WIDTH, WORLD_HEIGHT);

    // Level 2 darkness veil with lighthouse spotlight cutout
    if (this.level.spotlightDarkness > 0.15) {
      this.drawSpotlightVisibilityMask(ctx, this.level.spotlightDarkness);
    }

    if (this.state === GAME_STATES.PLAYING) {
      this.drawWorldHints(ctx);
    }

    ctx.restore();
  }

  drawSky(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 560);
    grad.addColorStop(0, '#040b18');
    grad.addColorStop(0.55, '#0b1e38');
    grad.addColorStop(1, '#12314f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Twinkling stars
    for (const s of this.stars) {
      const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(this.worldTime * s.speed + s.phase));
      ctx.fillStyle = `rgba(226, 242, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moon & atmospheric halo
    const mx = 1045;
    const my = 122;
    const halo = ctx.createRadialGradient(mx, my, 12, mx, my, 140);
    halo.addColorStop(0, 'rgba(254, 243, 199, 0.42)');
    halo.addColorStop(0.4, 'rgba(125, 211, 252, 0.12)');
    halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 140, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(mx, my, 32, 0, Math.PI * 2);
    ctx.fill();

    // Distant coastal mountain silhouettes
    ctx.fillStyle = 'rgba(7, 20, 38, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, 490);
    ctx.lineTo(220, 405);
    ctx.lineTo(410, 468);
    ctx.lineTo(660, 420);
    ctx.lineTo(890, 470);
    ctx.lineTo(1110, 388);
    ctx.lineTo(1280, 442);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
  }

  drawOcean(ctx) {
    const horizonY = 550;
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, WORLD_HEIGHT);
    seaGrad.addColorStop(0, '#0c3554');
    seaGrad.addColorStop(0.45, '#07243d');
    seaGrad.addColorStop(1, '#02101d');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, WORLD_WIDTH, WORLD_HEIGHT - horizonY);

    // Moon shimmer on the water
    ctx.fillStyle = 'rgba(254, 243, 199, 0.12)';
    for (let i = 0; i < 8; i++) {
      const y = horizonY + 14 + i * 18;
      const sway = Math.sin(this.worldTime * 1.4 + i) * 14;
      const w = 120 - i * 8;
      ctx.fillRect(1045 - w / 2 + sway, y, w, 3.5);
    }

    // Layered animated ocean waves
    const waveLayers = [
      { y: 585, amp: 6, freq: 0.014, speed: 1.3, color: 'rgba(14, 116, 144, 0.45)' },
      { y: 622, amp: 9, freq: 0.011, speed: 1.7, color: 'rgba(2, 132, 199, 0.35)' },
      { y: 662, amp: 11, freq: 0.009, speed: 2.0, color: 'rgba(56, 189, 248, 0.2)' },
    ];
    for (const wl of waveLayers) {
      ctx.fillStyle = wl.color;
      ctx.beginPath();
      ctx.moveTo(0, WORLD_HEIGHT);
      for (let x = 0; x <= WORLD_WIDTH; x += 24) {
        const y = wl.y + Math.sin(x * wl.freq + this.worldTime * wl.speed) * wl.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawLighthouse(ctx) {
    const lx = this.lighthouse.x;
    const ly = this.lighthouse.y;
    const baseY = 468;

    ctx.save();
    // Tower shadow body (classic tapered lighthouse)
    const bodyGrad = ctx.createLinearGradient(lx - 40, ly, lx + 40, ly);
    bodyGrad.addColorStop(0, '#64748b');
    bodyGrad.addColorStop(0.38, '#f1f5f9');
    bodyGrad.addColorStop(0.75, '#cbd5e1');
    bodyGrad.addColorStop(1, '#334155');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(lx - 26, ly + 22);
    ctx.lineTo(lx + 26, ly + 22);
    ctx.lineTo(lx + 44, baseY);
    ctx.lineTo(lx - 44, baseY);
    ctx.closePath();
    ctx.fill();

    // Red maritime warning bands
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lx - 26, ly + 22);
    ctx.lineTo(lx + 26, ly + 22);
    ctx.lineTo(lx + 44, baseY);
    ctx.lineTo(lx - 44, baseY);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = 'rgba(190, 18, 60, 0.85)';
    ctx.fillRect(lx - 50, ly + 72, 100, 44);
    ctx.fillRect(lx - 50, ly + 170, 100, 50);
    ctx.restore();

    // Gallery balcony
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx - 34, ly + 16, 68, 9);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(lx - 34, ly + 8, 68, 8);

    // Lantern glass housing
    const lensGlow = ctx.createRadialGradient(lx, ly, 3, lx, ly, 36);
    lensGlow.addColorStop(0, '#ffffff');
    lensGlow.addColorStop(0.45, '#fde047');
    lensGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = lensGlow;
    ctx.beginPath();
    ctx.arc(lx, ly, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(254, 249, 195, 0.92)';
    ctx.fillRect(lx - 18, ly - 16, 36, 32);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - 18, ly - 16, 36, 32);

    // Brass Fresnel cupola roof
    ctx.fillStyle = '#9f1239';
    ctx.beginPath();
    ctx.moveTo(lx - 24, ly - 16);
    ctx.quadraticCurveTo(lx, ly - 48, lx + 24, ly - 16);
    ctx.closePath();
    ctx.fill();

    // Lightning spire
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 32);
    ctx.lineTo(lx, ly - 52);
    ctx.stroke();

    // Small warm tower windows
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(lx - 4, ly + 128, 8, 12);
    ctx.fillRect(lx - 4, ly + 235, 8, 12);

    ctx.restore();
  }

  drawSpotlightBeam(ctx) {
    const lh = this.lighthouse;
    const len = lh.beamLength;
    const a1 = lh.beamAngle - lh.beamHalfWidth;
    const a2 = lh.beamAngle + lh.beamHalfWidth;

    ctx.save();
    const grad = ctx.createRadialGradient(lh.x, lh.y, 18, lh.x, lh.y, len);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    grad.addColorStop(0.35, 'rgba(253, 224, 71, 0.14)');
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(lh.x, lh.y);
    ctx.lineTo(lh.x + Math.cos(a1) * len, lh.y + Math.sin(a1) * len);
    ctx.lineTo(lh.x + Math.cos(a2) * len, lh.y + Math.sin(a2) * len);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawSpotlightVisibilityMask(ctx, darkness) {
    const mctx = this.maskCtx;
    mctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Fill darkness veil
    mctx.fillStyle = `rgba(3, 9, 20, ${darkness})`;
    mctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Punch out visibility cone from lighthouse
    mctx.save();
    mctx.globalCompositeOperation = 'destination-out';
    const lh = this.lighthouse;
    const len = lh.beamLength * 1.1;
    const a1 = lh.beamAngle - lh.beamHalfWidth - 0.1;
    const a2 = lh.beamAngle + lh.beamHalfWidth + 0.1;

    const coneGrad = mctx.createRadialGradient(lh.x, lh.y, 15, lh.x, lh.y, len);
    coneGrad.addColorStop(0, 'rgba(0,0,0,1)');
    coneGrad.addColorStop(0.75, 'rgba(0,0,0,0.88)');
    coneGrad.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = coneGrad;
    mctx.beginPath();
    mctx.moveTo(lh.x, lh.y);
    mctx.lineTo(lh.x + Math.cos(a1) * len, lh.y + Math.sin(a1) * len);
    mctx.lineTo(lh.x + Math.cos(a2) * len, lh.y + Math.sin(a2) * len);
    mctx.closePath();
    mctx.fill();

    // Small local visibility halo around the theodolite & active beacons
    const haloPts = [
      { x: this.theodolite.x, y: this.theodolite.y - 16, r: 175 },
      ...this.beacons.filter((b) => b.connected).map((b) => ({ x: b.x, y: b.y, r: 110 })),
    ];
    for (const h of haloPts) {
      const hg = mctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      hg.addColorStop(0, 'rgba(0,0,0,0.92)');
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = hg;
      mctx.beginPath();
      mctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      mctx.fill();
    }
    mctx.restore();

    ctx.drawImage(this.maskCanvas, 0, 0);
  }

  drawCliffs(ctx) {
    for (const poly of this.level.cliffs) {
      if (poly.length < 3) continue;
      ctx.save();

      // Main rock fill
      const g = ctx.createLinearGradient(0, 400, 0, WORLD_HEIGHT);
      g.addColorStop(0, '#334155');
      g.addColorStop(0.28, '#1e293b');
      g.addColorStop(1, '#09101d');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
      ctx.fill();

      // Highlighted cliff ridge rim
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      const topEdges = Math.max(2, Math.floor(poly.length / 2));
      for (let i = 1; i < topEdges; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.stroke();

      ctx.restore();
    }
  }

  drawChasmLabels(ctx) {
    ctx.save();
    ctx.font = '700 10px "JetBrains Mono", "Segoe UI", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
    for (const ch of this.level.chasms) {
      ctx.fillText(ch.label, ch.x + ch.width / 2, ch.y);
    }
    ctx.restore();
  }

  drawWorldHints(ctx) {
    const connected = this.beacons.filter((b) => b.connected).length;
    const hint = this.currentLevelId === 1
      ? this.level.hints[Math.min(connected, this.level.hints.length - 1)]
      : (this.fog.active ? this.level.hints[connected < 2 ? 0 : 1] : '');
    if (!hint) return;

    ctx.save();
    ctx.font = '600 13px "Inter", "Segoe UI", sans-serif';
    const w = ctx.measureText(hint).width + 32;
    const x = WORLD_WIDTH / 2 - w / 2;
    const y = WORLD_HEIGHT - 44;

    ctx.fillStyle = 'rgba(7, 19, 34, 0.8)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y - 14, w, 28, 14) : ctx.rect(x, y - 14, w, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, WORLD_WIDTH / 2, y);
    ctx.restore();
  }
}
