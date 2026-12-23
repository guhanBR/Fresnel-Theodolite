// Brass & Fresnel-lens Theodolite surveyor instrument.
// Supports rotation (A/D), fine pitch/aiming adjustment (W/S),
// mouse drag aiming, and repositioning across survey stations in Level 2.

import { clamp, lerp, normalizeAngle } from './collision.js';

export class Theodolite {
  constructor(stations, initialAngle = -0.25) {
    this.stations = stations.map((s, idx) => ({ ...s, index: idx }));
    this.stationIndex = 0;
    const start = this.stations[0];
    this.x = start.x;
    this.y = start.y;
    this.targetX = start.x;
    this.targetY = start.y;

    this.angle = initialAngle;       // Primary aiming angle (radians)
    this.fineOffset = 0;             // Fine pitch / vernier adjustment (radians)
    this.rotateSpeed = 1.45;         // rad/s for A/D
    this.fineSpeed = 0.42;           // rad/s for W/S
    this.recoil = 0;
    this.glowPulse = 0;
  }

  get totalAngle() {
    return normalizeAngle(this.angle + this.fineOffset);
  }

  get muzzle() {
    const a = this.totalAngle;
    const len = 34 - this.recoil * 5;
    return {
      x: this.x + Math.cos(a) * len,
      y: this.y - 16 + Math.sin(a) * len,
    };
  }

  get pivot() {
    return { x: this.x, y: this.y - 16 };
  }

  setStation(index) {
    if (index < 0 || index >= this.stations.length) return false;
    if (index === this.stationIndex) return false;
    this.stationIndex = index;
    const st = this.stations[index];
    this.targetX = st.x;
    this.targetY = st.y;
    return true;
  }

  cycleStation(dir = 1) {
    if (this.stations.length <= 1) return false;
    const next = (this.stationIndex + dir + this.stations.length) % this.stations.length;
    return this.setStation(next);
  }

  aimAt(wx, wy) {
    const pivot = this.pivot;
    const desired = Math.atan2(wy - pivot.y, wx - pivot.x);
    this.angle = normalizeAngle(desired);
    this.fineOffset = 0;
  }

  rotate(deltaRad) {
    this.angle = normalizeAngle(this.angle + deltaRad);
  }

  adjustFine(deltaRad) {
    this.fineOffset = clamp(this.fineOffset + deltaRad, -0.32, 0.32);
  }

  triggerRecoil() {
    this.recoil = 1;
  }

  update(dt) {
    // Smoothly slide between survey stations when repositioned
    this.x = lerp(this.x, this.targetX, Math.min(1, dt * 8));
    this.y = lerp(this.y, this.targetY, Math.min(1, dt * 8));
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 5);
    this.glowPulse += dt * 3.5;
  }

  drawStations(ctx) {
    if (this.stations.length <= 1) return;
    this.stations.forEach((st, idx) => {
      const isCurrent = idx === this.stationIndex;
      const pulse = 0.5 + 0.5 * Math.sin(this.glowPulse + idx);

      ctx.save();
      // Stone pad platform
      ctx.fillStyle = isCurrent ? 'rgba(217, 164, 65, 0.22)' : 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = isCurrent ? '#fbbf24' : `rgba(56, 189, 248, ${0.5 + pulse * 0.4})`;
      ctx.lineWidth = isCurrent ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.ellipse(st.x, st.y + 30, 32, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Station marker pill
      ctx.font = '700 10px "JetBrains Mono", "Segoe UI", monospace';
      ctx.fillStyle = isCurrent ? '#fef08a' : '#7dd3fc';
      ctx.textAlign = 'center';
      ctx.fillText(st.label || `PAD ${idx + 1}`, st.x, st.y + 52);
      ctx.restore();
    });
  }

  draw(ctx, alignmentPct = 0) {
    const px = this.x;
    const py = this.y - 16;
    const angle = this.totalAngle;
    const pulse = 0.5 + 0.5 * Math.sin(this.glowPulse);

    ctx.save();

    // Subtle brass compass arc around theodolite
    const compassR = 48;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, compassR, 0, Math.PI * 2);
    ctx.stroke();

    // Degree tick marks
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? compassR - 7 : compassR - 3;
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * inner, py + Math.sin(a) * inner);
      ctx.lineTo(px + Math.cos(a) * compassR, py + Math.sin(a) * compassR);
      ctx.stroke();
    }

    // Active alignment progress ring
    if (alignmentPct > 5) {
      const progColor = alignmentPct >= 85 ? '#34d399' : (alignmentPct >= 55 ? '#fbbf24' : '#38bdf8');
      ctx.strokeStyle = progColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, compassR + 5, angle - 0.65 * (alignmentPct / 100), angle + 0.65 * (alignmentPct / 100));
      ctx.stroke();
    }

    // Wooden/brass surveyor tripod legs
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 4, py + 8);
    ctx.lineTo(px - 22, this.y + 32);
    ctx.moveTo(px + 4, py + 8);
    ctx.lineTo(px + 22, this.y + 32);
    ctx.moveTo(px, py + 10);
    ctx.lineTo(px, this.y + 30);
    ctx.stroke();

    // Brass leg braces
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 14, this.y + 18);
    ctx.lineTo(px + 14, this.y + 18);
    ctx.stroke();

    // Leveling base plate
    const plateGrad = ctx.createLinearGradient(px - 16, py + 4, px + 16, py + 12);
    plateGrad.addColorStop(0, '#92400e');
    plateGrad.addColorStop(0.5, '#fbbf24');
    plateGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = plateGrad;
    ctx.fillRect(px - 15, py + 5, 30, 6);

    // Yoke arms
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(px - 12, py - 6, 4, 13);
    ctx.fillRect(px + 8, py - 6, 4, 13);

    // Rotating telescope barrel & Fresnel lens head
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    const rx = -this.recoil * 5;

    // Barrel body
    const barrelGrad = ctx.createLinearGradient(rx - 18, -9, rx - 18, 9);
    barrelGrad.addColorStop(0, '#fef08a');
    barrelGrad.addColorStop(0.4, '#d97706');
    barrelGrad.addColorStop(1, '#451a03');
    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(rx - 18, -7, 46, 14, 4) : ctx.rect(rx - 18, -7, 46, 14);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Flared brass hood
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(rx + 25, -8);
    ctx.lineTo(rx + 36, -11);
    ctx.lineTo(rx + 36, 11);
    ctx.lineTo(rx + 25, 8);
    ctx.closePath();
    ctx.fill();

    // Glowing Fresnel lens emitter
    const lensColor = alignmentPct >= 85 ? '#34d399' : '#38bdf8';
    const lensGlow = ctx.createRadialGradient(rx + 35, 0, 1, rx + 35, 0, 18 + pulse * 4);
    lensGlow.addColorStop(0, '#ffffff');
    lensGlow.addColorStop(0.35, lensColor);
    lensGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = lensGlow;
    ctx.beginPath();
    ctx.arc(rx + 35, 0, 18 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();

    // Eyepiece cap
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(rx - 22, -5, 5, 10);

    // Vernier dial bubble
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(rx - 2, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }
}
