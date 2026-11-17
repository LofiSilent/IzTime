// Управление в шлеме: видимые контроллеры и руки, лучи, телепорт и меню на запястье.
// Всё крепится к «оснастке» зрителя (rig): позы контроллеров WebXR заданы относительно неё,
// поэтому, когда зритель переносится, контроллеры и лучи остаются в руках.
// Работает и с контроллерами Quest, и с руками (щипок большим и указательным пальцем = «выбор»).
import * as THREE from 'three';
import { XRHandModelFactory } from 'three/examples/jsm/webxr/XRHandModelFactory.js';

export function createVRInput({ renderer, rig, scene, camera, groundAt, onTeleport, menuItems, drawStatus }) {
  const ctrls = [], ray = new THREE.Raycaster(), tmpM = new THREE.Matrix4();
  const handFactory = new XRHandModelFactory();
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, depthTest: false });
  const arcMat = new THREE.LineBasicMaterial({ color: 0x8fe0a0, transparent: true, opacity: 0.9, depthTest: false });

  // простая модель контроллера (без загрузки файлов из сети)
  function controllerModel() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 4, 10), new THREE.MeshStandardMaterial({ color: 0x23201d, roughness: 0.6 }));
    body.rotation.x = Math.PI / 2 - 0.6; body.position.set(0, -0.02, 0.03); g.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 24), new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.5 }));
    ring.position.set(0, 0.01, -0.02); ring.rotation.x = 0.4; g.add(ring);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd28a }));
    tip.position.set(0, 0, -0.05); g.add(tip);
    return g;
  }

  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    const hand = renderer.xr.getHand(i);
    rig.add(c, grip, hand);
    const model = controllerModel(); grip.add(model);
    hand.add(handFactory.createHandModel(hand, 'spheres'));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), lineMat);
    line.renderOrder = 1001; line.scale.z = 4; c.add(line);
    const st = { c, grip, hand, line, model, handed: '', isHand: false, aiming: false, target: null, source: null };
    c.addEventListener('connected', (e) => { st.source = e.data; st.handed = e.data.handedness; st.isHand = !!e.data.hand; model.visible = !st.isHand; placeMenu(); });
    c.addEventListener('disconnected', () => { st.source = null; st.handed = ''; });
    ctrls.push(st);
  }

  // ---------- телепорт: дуга до земли и кольцо-цель ----------
  const ARC_N = 40;
  const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: ARC_N }, () => new THREE.Vector3())), arcMat);
  arc.frustumCulled = false; arc.visible = false; arc.renderOrder = 1001; scene.add(arc);
  const ringT = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 32), new THREE.MeshBasicMaterial({ color: 0x8fe0a0, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
  ringT.rotation.x = -Math.PI / 2; ringT.visible = false; ringT.renderOrder = 1002; scene.add(ringT);
  const o = new THREE.Vector3(), d = new THREE.Vector3(), p = new THREE.Vector3();
  function aimArc(st) {
    // баллистическая дуга из контроллера: так можно «бросить» цель на 2–25 м
    st.c.updateMatrixWorld();
    o.setFromMatrixPosition(st.c.matrixWorld); tmpM.extractRotation(st.c.matrixWorld); d.set(0, 0, -1).applyMatrix4(tmpM);
    const v = 9, g = 9.8, pts = arc.geometry.attributes.position;
    let hit = null;
    for (let k = 0; k < ARC_N; k++) {
      const t = k * 0.06;
      p.set(o.x + d.x * v * t, o.y + d.y * v * t - 0.5 * g * t * t, o.z + d.z * v * t);
      if (!hit && p.y <= groundAt(p.x, p.z)) { p.y = groundAt(p.x, p.z); hit = p.clone(); }
      pts.setXYZ(k, (hit || p).x, (hit || p).y, (hit || p).z);
    }
    pts.needsUpdate = true;
    st.target = hit;
    arc.visible = true;
    ringT.visible = !!hit; if (hit) ringT.position.set(hit.x, hit.y + 0.03, hit.z);
  }

  // ---------- меню на запястье левой руки ----------
  const MW = 512, MH = 300;
  const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
  const g2 = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.14), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  menu.renderOrder = 1003; menu.visible = false;
  let menuRects = [], menuHover = -1, menuParent = null;
  function placeMenu() {
    const left = ctrls.find((s) => s.handed === 'left') || ctrls[0];
    const parent = left.grip;
    if (menuParent === parent) return;
    menuParent?.remove(menu); parent.add(menu); menuParent = parent;
    // над запястьем, повёрнуто к лицу
    menu.position.set(0.02, 0.09, 0.02); menu.rotation.set(-0.9, 0.35, 0.15);
  }
  function rr(x, y, w, h, r) { g2.beginPath(); g2.moveTo(x + r, y); g2.arcTo(x + w, y, x + w, y + h, r); g2.arcTo(x + w, y + h, x, y + h, r); g2.arcTo(x, y + h, x, y, r); g2.arcTo(x, y, x + w, y, r); g2.closePath(); }
  function drawMenu() {
    g2.clearRect(0, 0, MW, MH);
    rr(4, 4, MW - 8, MH - 8, 26); g2.fillStyle = 'rgba(22,17,12,0.92)'; g2.fill(); g2.strokeStyle = 'rgba(232,190,120,0.6)'; g2.lineWidth = 3; g2.stroke();
    const s = drawStatus(); // { top, sub }
    g2.fillStyle = '#e8be78'; g2.font = '700 26px system-ui, sans-serif'; g2.fillText(s.top, 24, 44);
    g2.fillStyle = '#ddd'; g2.font = '400 20px system-ui, sans-serif'; g2.fillText(s.sub, 24, 72);
    const items = menuItems();
    menuRects = [];
    const cols = 3, bw = (MW - 48 - (cols - 1) * 12) / cols, bh = 84;
    items.forEach((it, k) => {
      const x = 24 + (k % cols) * (bw + 12), y = 96 + Math.floor(k / cols) * (bh + 12);
      menuRects.push({ x, y, w: bw, h: bh, k });
      rr(x, y, bw, bh, 18); g2.fillStyle = k === menuHover ? '#f3cf8f' : it.on ? 'rgba(232,190,120,0.45)' : 'rgba(255,255,255,0.1)'; g2.fill();
      g2.fillStyle = k === menuHover ? '#1a140e' : '#fff'; g2.textAlign = 'center';
      g2.font = '700 30px system-ui, sans-serif'; g2.fillText(it.icon, x + bw / 2, y + 38);
      g2.font = '500 17px system-ui, sans-serif'; g2.fillText(it.label, x + bw / 2, y + 68); g2.textAlign = 'left';
    });
    tex.needsUpdate = true;
  }
  function rayFrom(st) {
    st.c.updateMatrixWorld();
    tmpM.identity().extractRotation(st.c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(st.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
    return ray;
  }
  function menuHit(st) {
    if (!menu.visible || st.grip === menuParent) return null;
    const h = rayFrom(st).intersectObject(menu)[0]; if (!h) return null;
    const px = h.uv.x * MW, py = (1 - h.uv.y) * MH;
    const r = menuRects.find((q) => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h);
    return { k: r ? r.k : -1, d: h.distance };
  }

  let statusT = 0, active = false;
  function setActive(on) {
    active = on; menu.visible = on; if (!on) { arc.visible = false; ringT.visible = false; }
    if (on) { placeMenu(); drawMenu(); }
  }
  // вызывается из кадра
  function update(dt, { explore, quizBusy }) {
    if (!active) return;
    let hov = -1;
    for (const st of ctrls) {
      if (!st.source) { st.line.visible = false; continue; }
      st.line.visible = !st.aiming;
      const m = menuHit(st);
      if (m) { hov = m.k; st.line.scale.z = m.d; } else st.line.scale.z = quizBusy ? 3 : 1.2;
      if (st.aiming) { if (explore && !quizBusy) aimArc(st); else { st.aiming = false; arc.visible = ringT.visible = false; } }
    }
    if (hov !== menuHover) { menuHover = hov; drawMenu(); }
    statusT -= dt; if (statusT <= 0) { statusT = 0.5; drawMenu(); }
  }
  // курок / щипок нажат
  function selectStart(source, { explore, quizBusy }) {
    const st = ctrls.find((s) => s.source === source); if (!st) return false;
    const m = menuHit(st);
    if (m && m.k >= 0) { menuItems()[m.k].act(); drawMenu(); return true; }
    if (m) return true;
    if (quizBusy) return false;
    if (explore) { st.aiming = true; return true; }
    return false;
  }
  // курок / щипок отпущен — телепорт
  function selectEnd(source) {
    const st = ctrls.find((s) => s.source === source); if (!st || !st.aiming) return;
    st.aiming = false; arc.visible = false; ringT.visible = false;
    if (st.target) onTeleport(st.target);
    st.target = null;
  }
  return { setActive, update, selectStart, selectEnd, ctrls, redraw: drawMenu };
}
