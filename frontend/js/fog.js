// Sea-fog refraction bands and rising coastal mist system.
// In Level 2, moving fog bands refract (bend) laser beams passing through them
// and fog intensity gradually rises toward a critical threshold.

import { clamp } from './collision.js';

export class FogBand {
  constructor(def) {
    this.id = def.id;
    this.baseX = def.x;
    this.x = def.x;
    this.width = def.width || 72;
    this.top = def.top ?? 120;
    this.bottom = def.bottom ?? 640;
    this.driftAmp = def.driftAmp ?? 24;
    this.driftSpeed = def.driftSpeed ?? 0.55;
    this.driftPhase = def.phase ?? 0;
    // Maximum refractive deflection angle (radians)
    this.baseRefraction = def.refraction ?? 0.16;
    this.refraction = this.baseRefraction;
    this.oscSpeed = def.oscSpeed ?? 0.8;
    this.time = 0;
  }

  update(dt, fogIntensity) {
    this.time += dt;
    this.x = this.baseX + Math.sin(this.time * this.driftSpeed + this.driftPhase) * this.driftAmp;
    // Refraction grows slightly stronger as fog intensity rises
    const intensityScale = 0.72 + fogIntensity * 0.65;
    this.refraction = Math.sin(this.time * this.oscSpeed + this.driftPhase * 1.7) * this.baseRefraction * intensityScale;
  }

  get left() {
    return this.x - this.width / 2;
  }

  get right() {
    return this.x + this.width / 2;
  }

  draw(ctx, fogIntensity = 0.35, spotlightFactor = 0.5) {
    const left = this.left;
    const w = this.width;
    const h = this.bottom - this.top;

    ctx.save();
    // Vertical misty column gradient
    const grad = ctx.createLinearGradient(left, this.top, left + w, this.top);
    const alpha = clamp(0.14 + fogIntensity * 0.24 + spotlightFactor * 0.14, 0.12, 0.48);
    grad.addColorStop(0, 'rgba(148, 210, 235, 0)');
    grad.addColorStop(0.25, `rgba(165, 224, 245, ${alpha * 0.8})`);
    grad.addColorStop(0.5, `rgba(207, 250, 254, ${alpha})`);
    grad.addColorStop(0.75, `rgba(165, 224, 245, ${alpha * 0.8})`);
    grad.addColorStop(1, 'rgba(148, 210, 235, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(left, this.top, w, h);

    // Subtle shimmering refraction ribbons inside band
    const lines = 4;
    for (let i = 0; i < lines; i++) {
      const lx = left + (w / (lines + 1)) * (i + 1);
      const wave = Math.sin(this.time * 1.8 + i * 1.4) * 5;
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.14 + spotlightFactor * 0.22})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let y = this.top; y <= this.bottom; y += 36) {
        const ox = Math.sin(y * 0.025 + this.time * 2.2 + i) * 6 + wave * 0.4;
        if (y === this.top) ctx.moveTo(lx + ox, y);
        else ctx.lineTo(lx + ox, y);
      }
      ctx.stroke();
    }

    // Small deflection indicator badge at top of band
    const deg = (this.refraction * 180 / Math.PI).toFixed(1);
    const arrow = this.refraction >= 0 ? '↘' : '↗';
    ctx.font = '600 10px "JetBrains Mono", "Segoe UI", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(207, 250, 254, ${0.48 + spotlightFactor * 0.45})`;
    ctx.fillText(`FOG ${arrow} ${Math.abs(Number(deg))}°`, this.x, this.top + 16);

    ctx.restore();
  }
}

export class FogSystem {
  constructor(levelDef) {
    this.active = Boolean(levelDef.fogEnabled);
    this.bands = (levelDef.fogBands || []).map((b) => new FogBand(b));
    this.intensity = levelDef.initialFog ?? (this.active ? 0.18 : 0);
    this.riseRate = levelDef.fogRiseRate ?? (this.active ? 0.0042 : 0); // per second
    this.wispPhase = 0;
  }

  update(dt, paused = false) {
    if (paused) return;
    this.wispPhase += dt;
    if (!this.active) return;

    this.intensity = clamp(this.intensity + this.riseRate * dt, 0, 1);
    for (const band of this.bands) {
      band.update(dt, this.intensity);
    }
  }

  get isCritical() {
    return this.active && this.intensity >= 1;
  }

  get percent() {
    return Math.round(this.intensity * 100);
  }

  drawBands(ctx, lighthouse) {
    if (!this.active) return;
    for (const band of this.bands) {
      // Brighten bands slightly when swept by lighthouse beam
      const dx = band.x - lighthouse.x;
      const dy = 360 - lighthouse.y;
      const ang = Math.atan2(dy, dx);
      let diff = Math.abs(ang - lighthouse.beamAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const spot = diff < lighthouse.beamHalfWidth + 0.25 ? 1 : 0.25;
      band.draw(ctx, this.intensity, spot);
    }
  }

  drawAmbientMist(ctx, worldW, worldH) {
    ctx.save();
    const mistAlpha = this.active ? 0.09 + this.intensity * 0.26 : 0.07;
    const baseY = worldH - 135;

    for (let i = 0; i < 4; i++) {
      const drift = Math.sin(this.wispPhase * (0.28 + i * 0.09) + i * 1.9) * 55;
      const y = baseY + i * 24;
      const g = ctx.createLinearGradient(0, y - 40, 0, worldH);
      g.addColorStop(0, 'rgba(186, 230, 253, 0)');
      g.addColorStop(0.5, `rgba(186, 230, 253, ${mistAlpha * (0.45 + i * 0.14)})`);
      g.addColorStop(1, `rgba(12, 30, 48, ${mistAlpha * 0.7})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-60 + drift, worldH);
      ctx.lineTo(-60 + drift, y);
      for (let x = 0; x <= worldW + 80; x += 160) {
        const wy = y + Math.sin(x * 0.008 + this.wispPhase * 0.7 + i) * 16;
        ctx.lineTo(x + drift, wy);
      }
      ctx.lineTo(worldW + 80 + drift, worldH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
