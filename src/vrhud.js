// Панель в шлеме: субтитры, название главы и подсказки. Обычный HTML-интерфейс в VR не виден,
// поэтому текст рисуется на холсте и показывается плоскостью, которая плавно держится перед взглядом.
import * as THREE from 'three';

export function createVRHud(scene) {
  const W = 1024, H = 320;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 * H / W), mat);
  mesh.renderOrder = 999; mesh.frustumCulled = false; mesh.visible = false;
  scene.add(mesh);

  let last = '';
  const wrap = (text, maxW) => {
    const words = text.split(/\s+/); const lines = []; let line = '';
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  };
  // top — мелкая строка сверху (глава или подсказка), text — основной текст
  function draw(top, text) {
    const key = `${top}|${text}`; if (key === last) return; last = key;
    ctx.clearRect(0, 0, W, H);
    if (!top && !text) { tex.needsUpdate = true; return; }
    ctx.font = '600 44px Inter, Arial, sans-serif';
    const lines = text ? wrap(text, W - 96).slice(0, 4) : [];
    const h = (top ? 54 : 0) + lines.length * 56 + 48, y0 = H - h;
    ctx.fillStyle = 'rgba(14, 10, 8, 0.78)';
    ctx.beginPath(); ctx.roundRect(8, y0, W - 16, h - 8, 28); ctx.fill();
    let y = y0 + 46;
    if (top) { ctx.font = '700 30px Inter, Arial, sans-serif'; ctx.fillStyle = '#f0b86a'; ctx.textAlign = 'center'; ctx.fillText(top.toUpperCase(), W / 2, y); y += 54; }
    ctx.font = '600 44px Inter, Arial, sans-serif'; ctx.fillStyle = '#f6eee4'; ctx.textAlign = 'center';
    for (const l of lines) { ctx.fillText(l, W / 2, y); y += 56; }
    tex.needsUpdate = true;
  }

  const camPos = new THREE.Vector3(), dir = new THREE.Vector3(), target = new THREE.Vector3();
  let placed = false;
  // панель в 1,7 м перед зрителем, чуть ниже линии взгляда; догоняет поворот головы плавно
  function update(camera, dt, snap = false) {
    camera.getWorldPosition(camPos); camera.getWorldDirection(dir);
    dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
    target.copy(camPos).addScaledVector(dir, 1.7); target.y = camPos.y - 0.55;
    if (snap || !placed) { mesh.position.copy(target); placed = true; } else mesh.position.lerp(target, Math.min(1, dt * 3));
    mesh.lookAt(camPos.x, mesh.position.y + 0.25, camPos.z);
  }
  return { draw, update, setVisible: (v) => { mesh.visible = v; if (!v) placed = false; } };
}
