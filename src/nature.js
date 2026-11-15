// «Живая» среда: степные кусты и трава на ветру, стаи птиц, пылинки в воздухе.
// Всё рисуется инстансами (одна отрисовка на тип), поэтому почти не нагружает сцену.
// Растительность — условная степная (полынь, кусты типа саксаула/тамариска); точный состав флоры 1219 г. не восстанавливался.
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);

// ветер: добавляем покачивание верхушек в стандартный материал
function windMaterial(color, strength, uniforms) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float h = max(position.y, 0.0);
        float w = sin(uTime * 1.7 + ip.x * 0.11 + ip.z * 0.07) * 0.6 + sin(uTime * 3.1 + ip.x * 0.37) * 0.25;
        transformed.x += w * h * ${strength.toFixed(3)};
        transformed.z += w * h * ${(strength * 0.5).toFixed(3)};`);
  };
  return m;
}

// куст: несколько неровных «облачков»
function shrubGeometry() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.IcosahedronGeometry(rand(0.35, 0.6), 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * rand(0.8, 1.25), p.getY(k) * rand(0.6, 0.95), p.getZ(k) * rand(0.8, 1.25));
    g.translate(rand(-0.45, 0.45), rand(0.25, 0.55), rand(-0.45, 0.45));
    parts.push(g.toNonIndexed());
  }
  const g = mergeGeoms(parts);
  // мягкие нормали «наружу и вверх»: куст не чернеет с теневой стороны
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) { v.set(p.getX(k) * 0.5, 1 + (p.getY(k) - 0.4), p.getZ(k) * 0.5).normalize(); n.setXYZ(k, v.x, v.y, v.z); }
  return g;
}
// пучок травы: тонкие треугольные стебли
function grassGeometry() {
  const pos = [];
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(0, 0.3), h = rand(0.18, 0.5), w = 0.035;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, lx = Math.cos(a + 1.57) * w, lz = Math.sin(a + 1.57) * w;
    const tx = x + Math.cos(a) * rand(0.05, 0.25), tz = z + Math.sin(a) * rand(0.05, 0.25);
    // обе стороны стебля отдельными треугольниками — нормаль у обеих вверх, без чёрной изнанки
    pos.push(x - lx, 0, z - lz, x + lx, 0, z + lz, tx, h, tz, x + lx, 0, z + lz, x - lx, 0, z - lz, tx, h, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // нормали вверх: трава освещается как земля и не выглядит чёрными иглами
  const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return g;
}
function mergeGeoms(list) {
  const arr = []; for (const g of list) arr.push(...g.attributes.position.array);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
  return g;
}

export function createNature(scene, groundAt, opts = {}) {
  const group = new THREE.Group(); scene.add(group);
  const uniforms = { uTime: { value: 0 } };
  const center = opts.center || [0, -180];
  const keepOut = opts.keepOut || (() => false);
  const ok = (x, z) => {
    const dx = x - center[0], dz = z - center[1];
    const r = Math.hypot(dx, dz);
    return (opts.allow ? opts.allow(x, z, r) : r > (opts.cityRadius || 360)) && !keepOut(x, z);
  };

  // --- кусты ---
  const shrubN = 1600;
  const shrubs = new THREE.InstancedMesh(shrubGeometry(), windMaterial(0x7a7f4a, 0.06, uniforms), shrubN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const col = new THREE.Color();
  const palette = [0x7a7f4a, 0x8a8a52, 0x6d7445, 0x9a9160, 0x7f8a5a];
  let n = 0;
  for (let k = 0; k < shrubN * 4 && n < shrubN; k++) {
    const a = Math.random() * Math.PI * 2, r = rand(20, 1300);
    const x = center[0] + Math.cos(a) * r, z = center[1] + Math.sin(a) * r;
    if (!ok(x, z)) continue;
    const s = rand(0.6, 1.7);
    pv.set(x, groundAt(x, z) - 0.05, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s, s * rand(0.7, 1.1), s);
    shrubs.setMatrixAt(n, m4.compose(pv, q, sc));
    shrubs.setColorAt(n, col.setHex(palette[n % palette.length]).multiplyScalar(rand(0.85, 1.1)));
    n++;
  }
  shrubs.count = n; shrubs.castShadow = true; shrubs.receiveShadow = true;
  group.add(shrubs);

  // --- трава (ближе к дорогам и холму гуще) ---
  const grassN = 12000;
  const zones = opts.grassZones || [];
  const grass = new THREE.InstancedMesh(grassGeometry(), windMaterial(0xffffff, 0.22, uniforms), grassN);
  grass.material.flatShading = false;
  const gpal = [0xc2b47a, 0xb3ad6e, 0xd0bf86, 0xa9a866, 0xbcae72, 0x9fa262];
  n = 0;
  for (let k = 0; k < grassN * 4 && n < grassN; k++) {
    const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), 0.7) * 700 + 15;
    if (zones.length && k % 3 !== 2) { const zz = zones[k % zones.length]; const x0 = rand(zz[0], zz[1]), z0 = rand(zz[2], zz[3]); if (ok(x0, z0)) { const s = rand(0.7, 1.5); pv.set(x0, groundAt(x0, z0) - 0.02, z0); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s, s * rand(0.8, 1.3), s); grass.setMatrixAt(n, m4.compose(pv, q, sc)); grass.setColorAt(n, col.setHex(gpal[n % gpal.length]).multiplyScalar(rand(0.85, 1.12))); n++; continue; } }
    const x = center[0] + Math.cos(a) * r, z = center[1] + Math.sin(a) * r;
    if (!ok(x, z)) continue;
    const s = rand(0.7, 1.5);
    pv.set(x, groundAt(x, z) - 0.02, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); sc.set(s, s * rand(0.8, 1.3), s);
    grass.setMatrixAt(n, m4.compose(pv, q, sc));
    grass.setColorAt(n, col.setHex(gpal[n % gpal.length]).multiplyScalar(rand(0.85, 1.12)));
    n++;
  }
  grass.count = n; grass.receiveShadow = true;
  group.add(grass);

  // --- птицы: несколько стай кружат над городом и степью ---
  const birdGeo = new THREE.BufferGeometry();
  // тело + два крыла (крылья машут в шейдере по знаку x)
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.35, -0.9, 0, -0.1, 0, 0, -0.15,
    0, 0, 0.35, 0.9, 0, -0.1, 0, 0, -0.15,
  ], 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2420, side: THREE.DoubleSide, transparent: true, opacity: 1, fog: true });
  birdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.07;
        transformed.y += abs(position.x) * sin(uTime * 9.0 + ph) * 0.55;`);
  };
  const flocks = [];
  const birdsPer = 14, flockN = 5;
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, birdsPer * flockN);
  birds.frustumCulled = false;
  for (let f = 0; f < flockN; f++) {
    flocks.push({
      cx: center[0] + rand(-500, 500), cz: center[1] + rand(-300, 600), r: rand(90, 260), h: rand(35, 90), sp: rand(0.05, 0.11) * (Math.random() < 0.5 ? -1 : 1), ph: Math.random() * 6.28,
      offs: Array.from({ length: birdsPer }, () => [rand(-14, 14), rand(-4, 4), rand(-14, 14), Math.random() * 6.28]),
    });
  }
  group.add(birds);

  // --- пылинки в лучах солнца вокруг камеры ---
  const moteN = 500;
  const motePos = new Float32Array(moteN * 3);
  for (let i = 0; i < moteN; i++) { motePos[i * 3] = rand(-30, 30); motePos[i * 3 + 1] = rand(0, 14); motePos[i * 3 + 2] = rand(-30, 30); }
  const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.06, transparent: true, opacity: 0.0, depthWrite: false });
  const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false;
  group.add(motes);
  const moteBase = new THREE.Vector3();

  const tmpQ = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  function update(dt, tState, camPos) {
    uniforms.uTime.value += dt;
    const time = uniforms.uTime.value;
    // птицы видны днём и в сумерках
    const day = 1 - Math.min(1, (tState?.night || 0) * 1.4);
    birds.visible = day > 0.05;
    birdMat.opacity = day;
    let i = 0;
    for (const f of flocks) {
      const a = f.ph + time * f.sp;
      const fx = f.cx + Math.cos(a) * f.r, fz = f.cz + Math.sin(a) * f.r;
      const heading = Math.atan2(-Math.sin(a) * Math.sign(f.sp), Math.cos(a) * Math.sign(f.sp));
      for (const o of f.offs) {
        const bob = Math.sin(time * 0.7 + o[3]) * 1.5;
        pv.set(fx + o[0], f.h + o[1] + bob, fz + o[2]);
        tmpQ.setFromAxisAngle(yAxis, heading);
        sc.setScalar(1.1);
        birds.setMatrixAt(i++, m4.compose(pv, tmpQ, sc));
      }
    }
    birds.instanceMatrix.needsUpdate = true;
    // пылинки: следуют за камерой, медленно плывут, видны днём
    moteMat.opacity = 0.55 * day;
    if (camPos) {
      moteBase.set(Math.floor(camPos.x / 60) * 60, 0, Math.floor(camPos.z / 60) * 60);
      motes.position.set(camPos.x, camPos.y - 4, camPos.z);
      const p = moteGeo.attributes.position;
      for (let k = 0; k < moteN; k++) {
        let x = p.getX(k) + Math.sin(time * 0.3 + k) * dt * 0.4 + dt * 0.25;
        let y = p.getY(k) + Math.cos(time * 0.4 + k * 0.7) * dt * 0.2;
        if (x > 30) x -= 60; if (y > 14) y -= 14; if (y < 0) y += 14;
        p.setX(k, x); p.setY(k, y);
      }
      p.needsUpdate = true;
    }
  }
  function dispose() { scene.remove(group); group.traverse((o) => { o.geometry?.dispose?.(); }); }
  return { update, dispose, group };
}
