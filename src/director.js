// Режиссёрская камера: ключевые кадры (Catmull–Rom), монтажные склейки, лёгкая «ручная» качка.
import * as THREE from 'three';

function cr(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

export class Director {
  constructor(keys) {
    // разбиваем на планы по меткам cut
    this.shots = [];
    let cur = [];
    for (const k of keys) {
      if (k.cut && cur.length) { this.shots.push(cur); cur = []; }
      cur.push(k);
    }
    if (cur.length) this.shots.push(cur);
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.fov = 42;
  }

  shotAt(t) {
    let s = this.shots[0];
    for (const sh of this.shots) if (t >= sh[0].t) s = sh;
    return s;
  }

  update(t, time) {
    const s = this.shotAt(t);
    this.shotIndex = this.shots.indexOf(s);
    const n = s.length;
    let i = 0;
    while (i < n - 1 && t > s[i + 1].t) i++;
    const a = s[i], b = s[Math.min(i + 1, n - 1)];
    const p0 = s[Math.max(i - 1, 0)], p3 = s[Math.min(i + 2, n - 1)];
    let u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    u = Math.min(1, Math.max(0, u));
    // мягкий разгон и торможение внутри плана
    u += (u * u * (3 - 2 * u) - u) * 0.6;
    const comp = (k) => cr(p0[k], a[k], b[k], p3[k], u);
    const f = (key, idx) => [0, 1, 2].map((c) => cr(p0[key][c], a[key][c], b[key][c], p3[key][c], u))[idx];
    this.pos.set(f('pos', 0), f('pos', 1), f('pos', 2));
    this.look.set(f('look', 0), f('look', 1), f('look', 2));
    const fa = a.fov ?? 42, fb = b.fov ?? 42;
    this.fov = fa + (fb - fa) * u;
    // лёгкая качка
    this.pos.x += Math.sin(time * 0.7) * 0.05; this.pos.y += Math.sin(time * 0.53 + 1) * 0.04;
    this.look.y += Math.sin(time * 0.61 + 2) * 0.03;
  }
}
