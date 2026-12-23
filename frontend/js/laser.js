// Laser ray-tracer with sea-fog refraction, alignment scoring,
// glowing laser viaduct bridges, and particle feedback.

import {
  clamp,
  dist,
  pointToSegmentDistance,
  rayVerticalBandEnter,
} from './collision.js';

export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  burst(x, y, color = '#fde047', count = 18, speed = 130) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 20,
        life: 0.45 + Math.random() * 0.5,
        maxLife: 0.95,
        size: 1.8 + Math.random() * 3.2,
        color,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 65 * dt;
    }
  }

  draw(ctx) {
    ctx.save();
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export class LaserSystem {
  constructor(worldW = 1280, worldH = 720) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.activeBeam = null;     // Short flash beam when player fires
    this.viaducts = [];         // Locked glowing bridges between beacon pairs
    this.viaductPulse = 0;
  }

  reset() {
    this.activeBeam = null;
    this.viaducts = [];
    this.viaductPulse = 0;
  }

  // Trace sighting ray from theodolite muzzle, bending through any active fog bands.
  traceRay(originX, originY, angle, fogBands = [], maxDist = 1150) {
    const points = [{ x: originX, y: originY }];
    let cx = originX;
    let cy = originY;
    let dirAngle = angle;
    let remaining = maxDist;
    const hitBands = new Set();

    for (let step = 0; step < 6; step++) {
      const dx = Math.cos(dirAngle);
      const dy = Math.sin(dirAngle);

      // Find nearest fog band we haven't refracted through yet
      let nearest = null;
      let nearestBand = null;

      for (const band of fogBands) {
        if (hitBands.has(band.id)) continue;
        // Skip if already inside the band center slice
        const enter = rayVerticalBandEnter(cx, cy, dx, dy, band.left, band.right, band.top, band.bottom);
        if (enter && enter.t < remaining) {
          if (!nearest || enter.t < nearest.t) {
            nearest = enter;
            nearestBand = band;
          }
        }
      }

      if (nearest && nearestBand) {
        points.push({ x: nearest.x, y: nearest.y, refracted: true });
        hitBands.add(nearestBand.id);
        remaining -= nearest.t;
        // Advance slightly inside the band & bend ray according to fog refraction
        cx = nearest.x + dx * 6;
        cy = nearest.y + dy * 6;
        // Flip refraction direction smoothly when aiming left vs right
        const facingSign = dx >= 0 ? 1 : -1;
        dirAngle += nearestBand.refraction * facingSign;
      } else {
        points.push({
          x: cx + dx * remaining,
          y: cy + dy * remaining,
        });
        break;
      }
    }

    return {
      points,
      refractedCount: hitBands.size,
      endAngle: dirAngle,
    };
  }

  // Evaluate alignment (0..100%) against the selected beacon (or closest unconnected beacon).
  evaluateAlignment(points, targetBeacon) {
    if (!targetBeacon || points.length < 2) {
      return { percent: 0, distance: Infinity, hitX: 0, hitY: 0, locked: false };
    }

    let bestDist = Infinity;
    let hitX = points[0].x;
    let hitY = points[0].y;

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const res = pointToSegmentDistance(targetBeacon.x, targetBeacon.y, a.x, a.y, b.x, b.y);
      if (res.distance < bestDist) {
        bestDist = res.distance;
        hitX = res.x;
        hitY = res.y;
      }
    }

    // Distance within 12px is 100% locked; 180px+ is 0%
    const maxSpread = 190;
    const rawPct = clamp(1 - (bestDist - 8) / (maxSpread - 8), 0, 1);
    const percent = Math.round(rawPct * 100);
    return {
      percent,
      distance: bestDist,
      hitX,
      hitY,
      locked: percent >= 85 || bestDist <= targetBeacon.radius + 10,
    };
  }

  fireBeam(points, success = false) {
    this.activeBeam = {
      points: points.map((p) => ({ ...p })),
      success,
      life: success ? 0.65 : 0.36,
      maxLife: success ? 0.65 : 0.36,
    };
  }

  addViaduct(beaconA, beaconB) {
    const key = [beaconA.id, beaconB.id].sort().join('->');
    if (this.viaducts.some((v) => v.key === key)) return false;
    this.viaducts.push({
      key,
      a: beaconA,
      b: beaconB,
      progress: 0, // animates from 0 to 1
    });
    return true;
  }

  update(dt) {
    this.viaductPulse += dt;
    if (this.activeBeam) {
      this.activeBeam.life -= dt;
      if (this.activeBeam.life <= 0) this.activeBeam = null;
    }
    for (const v of this.viaducts) {
      if (v.progress < 1) {
        v.progress = Math.min(1, v.progress + dt * 1.85);
      }
    }
  }

  drawSightingRay(ctx, points, alignmentPct, isRefracted) {
    if (points.length < 2) return;
    ctx.save();

    const color = alignmentPct >= 85
      ? '#34d399'
      : (alignmentPct >= 55 ? '#fbbf24' : (isRefracted ? '#67e8f9' : '#38bdf8'));

    // Soft outer glow
    ctx.strokeStyle = color;
    ctx.globalAlpha = alignmentPct >= 85 ? 0.34 : 0.16;
    ctx.lineWidth = alignmentPct >= 85 ? 9 : 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();

    // Crisp dashed core ray
    ctx.globalAlpha = alignmentPct >= 85 ? 0.95 : 0.65;
    ctx.lineWidth = 2;
    ctx.setLineDash(alignmentPct >= 85 ? [] : [10, 8]);
    ctx.lineDashOffset = -this.viaductPulse * 42;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Refraction bend sparkle nodes
    for (const p of points) {
      if (!p.refracted) continue;
      ctx.fillStyle = '#e0f2fe';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawFiredBeam(ctx) {
    if (!this.activeBeam) return;
    const b = this.activeBeam;
    const alpha = clamp(b.life / b.maxLife, 0, 1);
    const pts = b.points;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const outerColor = b.success ? 'rgba(52, 211, 153, 0.9)' : 'rgba(248, 113, 113, 0.85)';
    ctx.strokeStyle = outerColor;
    ctx.globalAlpha = alpha * 0.5;
    ctx.lineWidth = 18 * alpha + 4;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4 * alpha + 1;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    ctx.restore();
  }

  drawViaducts(ctx) {
    for (const v of this.viaducts) {
      const ax = v.a.x;
      const ay = v.a.y;
      const bx = ax + (v.b.x - ax) * v.progress;
      const by = ay + (v.b.y - ay) * v.progress;
      const len = dist(ax, ay, bx, by);
      if (len < 2) continue;

      const ang = Math.atan2(by - ay, bx - ax);
      const pulse = 0.5 + 0.5 * Math.sin(this.viaductPulse * 4.5);

      ctx.save();
      // Wide ethereal bridge aura
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.28 + pulse * 0.14})`;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Golden-emerald deck rails
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Pure white core laser beam
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Viaduct deck truss marks along the beam
      if (v.progress > 0.2) {
        const steps = Math.max(2, Math.floor(len / 44));
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.5)';
        ctx.lineWidth = 1.4;
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const px = ax + (bx - ax) * t;
          const py = ay + (by - ay) * t;
          ctx.beginPath();
          ctx.moveTo(px - nx * 8, py - ny * 8);
          ctx.lineTo(px + nx * 8, py + ny * 8);
          ctx.stroke();
        }
      }

      // Traveling energy pulse traveling across the laser viaduct
      const orbT = (this.viaductPulse * 0.55) % 1;
      const ox = ax + (bx - ax) * orbT;
      const oy = ay + (by - ay) * orbT;
      const orbGlow = ctx.createRadialGradient(ox, oy, 1, ox, oy, 16);
      orbGlow.addColorStop(0, '#ffffff');
      orbGlow.addColorStop(0.45, '#fde047');
      orbGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(ox, oy, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }
}
