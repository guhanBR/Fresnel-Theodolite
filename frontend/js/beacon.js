// Beacon Prism Node entity — represents a crystalline lighthouse relay tower.

export class Beacon {
  constructor(data) {
    this.id = data.id;
    this.label = data.label;
    this.x = data.x;
    this.y = data.y;
    this.radius = data.radius || 22;
    this.baseColor = data.color || '#38bdf8';
    this.plinthHeight = data.plinthHeight || 42;
    this.selected = false;
    this.activated = false;
    this.connected = false;
    this.hover = false;
    this.pulsePhase = Math.random() * Math.PI * 2;
    this.lockFlash = 0;
  }

  update(dt) {
    this.pulsePhase += dt * (this.connected ? 4.2 : 2.6);
    if (this.lockFlash > 0) {
      this.lockFlash = Math.max(0, this.lockFlash - dt * 1.8);
    }
  }

  triggerLockFlash() {
    this.lockFlash = 1;
    this.activated = true;
    this.connected = true;
  }

  containsPoint(px, py, extra = 14) {
    return Math.hypot(px - this.x, py - this.y) <= this.radius + extra;
  }

  draw(ctx, visibility = 1) {
    const x = this.x;
    const y = this.y;
    const pulse = 0.5 + 0.5 * Math.sin(this.pulsePhase);
    const active = this.connected || this.activated;

    ctx.save();

    // Stone plinth beneath the prism
    const plinthTop = y + 14;
    const plinthGrad = ctx.createLinearGradient(x - 20, plinthTop, x + 20, plinthTop + this.plinthHeight);
    plinthGrad.addColorStop(0, '#475569');
    plinthGrad.addColorStop(0.45, '#1e293b');
    plinthGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = plinthGrad;
    ctx.beginPath();
    ctx.moveTo(x - 16, plinthTop);
    ctx.lineTo(x + 16, plinthTop);
    ctx.lineTo(x + 24, plinthTop + this.plinthHeight);
    ctx.lineTo(x - 24, plinthTop + this.plinthHeight);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Plinth brass collar
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(x - 19, plinthTop - 4, 38, 6);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(x - 15, plinthTop - 3, 30, 2);

    // Visibility dimming for unlit beacons in Level 2
    const alpha = Math.max(0.28, active ? 1 : visibility);
    ctx.globalAlpha = alpha;

    // Outer ambient glow
    const glowRadius = this.radius * (active ? 3.2 + pulse * 0.55 : 2.1 + pulse * 0.35);
    const glow = ctx.createRadialGradient(x, y, 2, x, y, glowRadius);
    if (active) {
      glow.addColorStop(0, 'rgba(255, 232, 145, 0.92)');
      glow.addColorStop(0.35, 'rgba(52, 211, 153, 0.42)');
      glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    } else if (this.selected) {
      glow.addColorStop(0, 'rgba(125, 211, 252, 0.85)');
      glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.34)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    } else {
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.5)');
      glow.addColorStop(0.5, 'rgba(14, 165, 233, 0.16)');
      glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Lock flash ring
    if (this.lockFlash > 0) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${this.lockFlash})`;
      ctx.lineWidth = 4 * this.lockFlash;
      ctx.beginPath();
      ctx.arc(x, y, this.radius + (1 - this.lockFlash) * 56, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Selected target reticle
    if (this.selected || this.hover) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(this.pulsePhase * 0.25);
      ctx.strokeStyle = active ? 'rgba(52, 211, 153, 0.9)' : 'rgba(253, 224, 71, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 11 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Brass cradle frame
    ctx.strokeStyle = active ? '#fcd34d' : '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, this.radius - 2, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    // Crystal Fresnel Prism diamond
    const r = this.radius;
    const prismGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    if (active) {
      prismGrad.addColorStop(0, '#fef9c3');
      prismGrad.addColorStop(0.5, '#34d399');
      prismGrad.addColorStop(1, '#059669');
    } else if (this.selected) {
      prismGrad.addColorStop(0, '#e0f2fe');
      prismGrad.addColorStop(0.5, '#38bdf8');
      prismGrad.addColorStop(1, '#0284c7');
    } else {
      prismGrad.addColorStop(0, '#bae6fd');
      prismGrad.addColorStop(0.5, '#0ea5e9');
      prismGrad.addColorStop(1, '#1e3a5f');
    }

    ctx.fillStyle = prismGrad;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.78, y - r * 0.18);
    ctx.lineTo(x + r * 0.56, y + r * 0.65);
    ctx.lineTo(x - r * 0.56, y + r * 0.65);
    ctx.lineTo(x - r * 0.78, y - r * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = active ? '#fef08a' : '#e0f2fe';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Internal Fresnel facet lines
    ctx.strokeStyle = active ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r * 0.65);
    ctx.moveTo(x - r * 0.78, y - r * 0.18);
    ctx.lineTo(x + r * 0.78, y - r * 0.18);
    ctx.stroke();

    // Core specular dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - 2, active ? 5.5 + pulse * 1.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Label pill above prism
    ctx.globalAlpha = Math.max(0.5, alpha);
    const pillY = y - r - 20;
    ctx.font = '700 12px "JetBrains Mono", "Segoe UI", monospace';
    const textW = ctx.measureText(this.label).width;
    const pw = textW + 14;
    ctx.fillStyle = active ? 'rgba(6, 78, 59, 0.88)' : 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = active ? '#34d399' : (this.selected ? '#fde047' : 'rgba(148,163,184,0.45)');
    ctx.lineWidth = 1.2;
    roundRect(ctx, x - pw / 2, pillY - 9, pw, 18, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = active ? '#a7f3d0' : (this.selected ? '#fef08a' : '#e2e8f0');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.label, x, pillY + 0.5);

    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
