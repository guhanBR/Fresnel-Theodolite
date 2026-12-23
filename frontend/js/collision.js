// Geometry, ray-casting, spotlight visibility, and refraction collision helpers.

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDiff(a, b) {
  return normalizeAngle(b - a);
}

// Closest distance from point P to segment AB, and parameter t in [0, 1].
export function pointToSegmentDistance(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return { distance: dist(px, py, ax, ay), t: 0, x: ax, y: ay };
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return { distance: dist(px, py, cx, cy), t, x: cx, y: cy };
}

// Ray origin (ox, oy), unit dir (dx, dy), segment (x1, y1)-(x2, y2).
// Returns ray distance t >= 0 or null.
export function raySegmentIntersect(ox, oy, dx, dy, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const denom = dx * vy - dy * vx;
  if (Math.abs(denom) < 1e-6) return null;

  const wx = x1 - ox;
  const wy = y1 - oy;
  const t = (wx * vy - wy * vx) / denom;
  const u = (wx * dy - wy * dx) / denom;

  if (t >= 0.5 && u >= 0 && u <= 1) {
    return { t, u, x: ox + dx * t, y: oy + dy * t };
  }
  return null;
}

// Ray vs circle intersection. Returns nearest positive hit or null.
export function rayCircleIntersect(ox, oy, dx, dy, cx, cy, r) {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) / 2;
  const t2 = (-b + sqrtDisc) / 2;
  const t = t1 >= 0.5 ? t1 : (t2 >= 0.5 ? t2 : -1);
  if (t < 0) return null;
  return { t, x: ox + dx * t, y: oy + dy * t };
}

// Test whether a point is illuminated by the rotating lighthouse spotlight cone.
export function isPointInSpotlight(px, py, lighthouse, padAngle = 0) {
  const d = dist(px, py, lighthouse.x, lighthouse.y);
  if (d > lighthouse.beamLength) return false;
  const ang = Math.atan2(py - lighthouse.y, px - lighthouse.x);
  const diff = Math.abs(angleDiff(lighthouse.beamAngle, ang));
  return diff <= lighthouse.beamHalfWidth + padAngle;
}

// Compute visibility factor [0..1] for any point relative to the lighthouse spotlight.
export function getSpotlightVisibility(px, py, lighthouse, ambient = 0.25) {
  const d = dist(px, py, lighthouse.x, lighthouse.y);
  if (d > lighthouse.beamLength * 1.1) return ambient;
  const ang = Math.atan2(py - lighthouse.y, px - lighthouse.x);
  const diff = Math.abs(angleDiff(lighthouse.beamAngle, ang));
  const core = lighthouse.beamHalfWidth;
  const feather = core + 0.22;

  if (diff <= core) {
    const distFade = clamp(1 - (d / (lighthouse.beamLength * 1.12)) ** 2.4, 0.25, 1);
    return clamp(ambient + (1 - ambient) * distFade, ambient, 1);
  }
  if (diff < feather) {
    const edge = 1 - (diff - core) / (feather - core);
    return clamp(ambient + (1 - ambient) * edge * edge, ambient, 1);
  }
  return ambient;
}

// Minimum distance between a polyline (list of {x, y}) and a point (px, py).
export function polylinePointDistance(points, px, py) {
  let best = { distance: Infinity, segIndex: 0, x: points[0]?.x || 0, y: points[0]?.y || 0 };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const res = pointToSegmentDistance(px, py, a.x, a.y, b.x, b.y);
    if (res.distance < best.distance) {
      best = { distance: res.distance, segIndex: i, x: res.x, y: res.y };
    }
  }
  return best;
}

// Check if a point lies inside an axis-aligned rectangle.
export function pointInRect(px, py, rx, ry, rw, rh) {
  return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
}

// Ray vs vertical slab (for sea-fog refraction bands).
export function rayVerticalBandEnter(ox, oy, dx, dy, bandLeft, bandRight, bandTop, bandBottom) {
  if (Math.abs(dx) < 1e-5) return null;
  const candidates = [];

  const tLeft = (bandLeft - ox) / dx;
  if (tLeft > 0.5) {
    const y = oy + dy * tLeft;
    if (y >= bandTop && y <= bandBottom) candidates.push({ t: tLeft, x: bandLeft, y, side: 'left' });
  }

  const tRight = (bandRight - ox) / dx;
  if (tRight > 0.5) {
    const y = oy + dy * tRight;
    if (y >= bandTop && y <= bandBottom) candidates.push({ t: tRight, x: bandRight, y, side: 'right' });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.t - b.t);
  return candidates[0];
}
