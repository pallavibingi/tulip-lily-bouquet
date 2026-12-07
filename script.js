(() => {
'use strict';
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const easeBack = x => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
const easeCubic = x => 1 - Math.pow(1 - x, 3);
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ---------- Renderer, scene, lights ---------- */
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2));
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xfff0f5, 0x6a2a45, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 0.85); sun.position.set(3, 5, 6); scene.add(sun);
const rim = new THREE.DirectionalLight(0xffb6d5, 0.8); rim.position.set(0, 3, -6); scene.add(rim);
const fill = new THREE.PointLight(0xff9ec8, 0.7, 30); fill.position.set(-5, 2, 4); scene.add(fill);

/* ---------- Textures ---------- */
function tex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function petalTex(base, light, kind) {
  return tex(128, 256, (g, w, h) => {
    let v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, light); v.addColorStop(.45, base); v.addColorStop(.8, base); v.addColorStop(1, kind === 'lily' ? '#e8f5a0' : light);
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    let e = g.createLinearGradient(0, 0, w, 0);
    e.addColorStop(0, 'rgba(255,255,255,.4)'); e.addColorStop(.25, 'rgba(255,255,255,0)');
    e.addColorStop(.75, 'rgba(255,255,255,0)'); e.addColorStop(1, 'rgba(255,255,255,.4)');
    g.fillStyle = e; g.fillRect(0, 0, w, h);
    if (kind === 'lily') {
      g.strokeStyle = 'rgba(214,60,120,.35)'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, h * .08); g.lineTo(w / 2, h); g.stroke();
      for (let i = 0; i < 70; i++) {
        const x = w / 2 + (Math.random() + Math.random() - 1) * w * .3, y = rnd(h * .45, h * .92);
        g.fillStyle = 'rgba(176,20,86,' + rnd(.4, .8) + ')'; g.beginPath(); g.arc(x, y, rnd(1, 2.6), 0, TAU); g.fill();
      }
    } else {
      for (let i = 0; i < 18; i++) {
        const x = rnd(0, w); g.strokeStyle = Math.random() < .5 ? 'rgba(255,255,255,.12)' : 'rgba(190,40,100,.1)';
        g.lineWidth = rnd(2, 6); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd(-8, 8), h); g.stroke();
      }
    }
  });
}
function leafTex() {
  return tex(64, 256, (g, w, h) => {
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, '#a5d36a'); v.addColorStop(.5, '#5fa04a'); v.addColorStop(1, '#2f6b34');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(220,245,180,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    g.lineWidth = 1; g.strokeStyle = 'rgba(220,245,180,.25)';
    for (let y = 20; y < h; y += 18) { g.beginPath(); g.moveTo(w / 2, y); g.lineTo(0, y - 14); g.moveTo(w / 2, y); g.lineTo(w, y - 14); g.stroke(); }
  });
}

/* ---------- Timeline (seconds) ---------- */
const SPEED = 1.4, READY = 19, UP = new THREE.Vector3(0, 1, 0);
const easeIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

/* ---------- Morphable petal geometry (re-shaped every frame while animating) ---------- */
function reshape(g) {
  const { o, rows, cols, round } = g.userData, p = g.attributes.position.array, cl = [[0, 0]]; let y = 0, z = 0, n = 0;
  for (let i = 1; i <= rows; i++) { const th = o.t0 + o.curl * ((i - .5) / rows); y += Math.cos(th) * o.len / rows; z += Math.sin(th) * o.len / rows; cl.push([y, z]); }
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const w = o.wid * (round ? .3 + .7 * Math.pow(Math.max(Math.sin(Math.PI * (.05 + .9 * v)), 0), .55) : .1 + .9 * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(v, .78)), 0), .85));
    for (let j = 0; j <= cols; j++) { const u = j / cols * 2 - 1; p[n++] = u * w; p[n++] = cl[i][0]; p[n++] = cl[i][1] + o.cup * u * u * w + o.ripple * Math.sin(v * 16 + u * 2) * Math.abs(u) * v; }
  }
  g.attributes.position.needsUpdate = true; g.computeVertexNormals();
}
function petalGeo(o, rows = 14, cols = 8, round = false) {
  const uv = [], idx = [], g = new THREE.BufferGeometry();
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) uv.push(j / cols, i / rows);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((rows + 1) * (cols + 1) * 3), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.userData = { o, rows, cols, round }; reshape(g); return g;
}
const mixP = (c, o, p) => { const r = {}; for (const k in o) r[k] = c[k] + (o[k] - c[k]) * p; return r; };
const shape = (pt, p) => { const o = mixP(pt.c, pt.o, p); pt.g.userData.o = o; reshape(pt.g); pt.m.position.z = o.z; };
// [open, closed] parameter sets
const F = (len, wid, t0, curl, cup, ripple, z) => ({ len, wid, t0, curl, cup, ripple, z });
const SP = {
  lilyO: [F(1.5, .4, .85, 1.1, -.25, .03, .04), F(1.5, .2, .02, -.3, -.8, 0, .2)],
  lilyI: [F(1.4, .46, .65, 1.0, -.3, .04, .04), F(1.35, .24, 0, -.35, -.8, 0, .14)],
  tulO: [F(1.35, .5, .35, -.75, -.45, 0, .24), F(1.35, .46, .1, -.5, -.7, 0, .1)],
  tulI: [F(1.25, .46, .25, -.9, -.45, 0, .17), F(1.25, .42, .05, -.45, -.7, 0, .06)],
  sepL: [F(1.55, .3, 1.0, .3, -.3, 0, .05), F(1.55, .26, .03, -.3, -.8, 0, .24)],
  sepT: [F(1.4, .4, .9, -.2, -.3, 0, .28), F(1.4, .5, .1, -.5, -.7, 0, .12)],
  leafL: [F(2.6, .32, .3, 1.2, -.5, 0, 0), F(.15, .05, -.05, -.15, -.2, 0, 0)],
  leafB: [F(1.8, .45, .45, 1.0, -.4, 0, 0), F(.12, .06, -.05, -.15, -.2, 0, 0)]
};
const pmat = t => new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .6 });
const lilyMats = [['#ffb3d1', '#ffe0ec'], ['#ff8fbf', '#ffc9de'], ['#ffc4dc', '#fff0f6']].map(c => pmat(petalTex(c[0], c[1], 'lily')));
const tulMats = [['#ff9ec0', '#ffd0e1'], ['#f77fae', '#ffb8d3'], ['#ffc2d8', '#ffe6ef']].map(c => pmat(petalTex(c[0], c[1], 'tulip')));
const leafMat = pmat(leafTex());
const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f6a2c, roughness: .7 });
const fallGeo = petalGeo(F(.4, .17, .2, .9, -.3, 0, 0), 6, 4, true);

/* ---------- Flower buds ---------- */
function stamen(angle, tilt, len, col) {
  const p = new THREE.Group(); p.rotation.y = angle; p.rotation.x = tilt; p.userData.t = tilt;
  const f = new THREE.CylinderGeometry(.012, .012, len, 5); f.translate(0, len / 2, 0);
  p.add(new THREE.Mesh(f, new THREE.MeshStandardMaterial({ color: 0xf2f0c8 })));
  const a = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshStandardMaterial({ color: col, roughness: .8 }));
  a.scale.set(1, 2.6, 1); a.position.y = len; p.add(a); return p;
}
function addPart(bloom, key, mat, ang, delay, round) {
  const [o, c] = SP[key], g = petalGeo(c, 14, 8, round), pv = new THREE.Group(), m = new THREE.Mesh(g, mat);
  pv.rotation.y = ang; pv.add(m); bloom.add(pv); return { g, m, o, c, pv, ang, delay };
}
function createFlowerBud(lily) {
  const g = new THREE.Group(), bloom = new THREE.Group(), m = pick(lily ? lilyMats : tulMats);
  const sm = new THREE.MeshStandardMaterial({ color: 0x3b8a3b, roughness: .65, side: THREE.DoubleSide, transparent: true });
  g.add(bloom); const parts = [], sep = [], sta = [];
  for (let k = 0; k < 6; k++) {
    const outer = k % 2 === 0, ang = k * TAU / 6;
    parts.push(addPart(bloom, lily ? (outer ? 'lilyO' : 'lilyI') : (outer ? 'tulO' : 'tulI'), m, ang + (lily ? rnd(-.05, .05) : 0), lily ? (outer ? k * .05 : .3 + k * .04) : k * .09 + (outer ? 0 : .1), !lily));
    if (lily) sta.push(stamen(ang + .5, .3 + rnd(0, .2), rnd(.85, 1.05), 0xb5561b));
  }
  for (let k = 0; k < 3; k++) { sep.push(addPart(bloom, lily ? 'sepL' : 'sepT', sm, k * TAU / 3, 0, !lily)); if (!lily) sta.push(stamen(k * TAU / 3, .12, .5, 0xe8d9a0)); }
  if (lily) {
    sta.push(stamen(rnd(0, TAU), .18, 1.2, 0x8bc34a)); sta[sta.length - 1].children[1].scale.set(1.4, 1.6, 1.4);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd4e157 })); core.userData.t = 0; sta.push(core);
  }
  sta.forEach(s => bloom.add(s)); g.userData = { bloom, parts, sep, sta, sm, lily };
  (lily ? bloomLily : bloomTulip)(g.userData, 0); return g;
}
function morph(u, b) {
  for (const p of u.parts) shape(p, easeIO(clamp((b - p.delay) / .5, 0, 1)));
  const ps = easeIO(clamp(b / .45, 0, 1)); for (const s of u.sep) shape(s, ps);
}
function stamens(u, b) { const q = easeIO(clamp((b - .55) / .45, 0, 1)); for (const s of u.sta) { s.scale.setScalar(Math.max(q, .001)); s.rotation.x = s.userData.t * q; } }
// Lily: petals unfurl with a spiral twist, then stamens + golden anthers swing out
function bloomLily(u, b) { morph(u, b); for (const p of u.parts) p.pv.rotation.y = p.ang + (1 - easeIO(clamp((b - p.delay) / .5, 0, 1))) * .45; stamens(u, b); }
// Tulip: sepals part first, then overlapping petals open one after another into a cup
function bloomTulip(u, b) { morph(u, b); stamens(u, b); }

/* ---------- Stems, flowers, leaves ---------- */
const bouquet = new THREE.Group(); bouquet.rotation.order = 'YXZ'; bouquet.position.y = -.2; scene.add(bouquet);
const flowers = [], leaves = [];
const types = 'LTLLTLTLTLTLTT', N = types.length, R = 2.5;
function makeCurve(base, head, wob) {
  const p1 = base.clone().lerp(head, .3), p2 = base.clone().lerp(head, .7); p1.x += wob; p2.x *= .88; p2.z *= .88;
  return new THREE.CatmullRomCurve3([base, p1, p2, head]);
}
function growStem(f, p) { f.stem.geometry.setDrawRange(0, Math.floor(f.stem.geometry.index.count * p)); }
// Every flower grows in its final bouquet position: stem -> bud -> bloom, overlapping so nothing pops
for (let i = 0; i < N; i++) {
  const rr = R * Math.sqrt((i + .5) / N), ph = i * 2.39996, lily = types[i] === 'L';
  const base = new THREE.Vector3(rnd(-.12, .12), -3.7, rnd(-.12, .12));
  const head = new THREE.Vector3(Math.cos(ph) * rr, 2.2 - Math.pow(rr / R, 2) * 1.5 + rnd(-.15, .15), Math.sin(ph) * rr);
  const curve = makeCurve(base, head, rnd(-.25, .25)), s0 = 1 + i * .55;
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, .045, 6, false), stemMat); bouquet.add(stem); growStem({ stem }, 0);
  const obj = createFlowerBud(lily); obj.visible = false; bouquet.add(obj);
  flowers.push({ obj, stem, curve, lily, s: lily ? .72 : 1, ph: rnd(0, TAU), lastB: -1, lastSp: -1, sd: s0, bud: s0 + 1.4, bs: s0 + 3, bd: lily ? 3.4 : 2.8 });
}
for (let i = 0; i < 16; i++) {
  const fa = i / 16 * TAU + rnd(-.2, .2), r = .3 + rnd(0, .7), key = i % 4 === 3 ? 'leafB' : 'leafL', [o, c] = SP[key];
  const g = petalGeo(c), m = new THREE.Mesh(g, leafMat), pv = new THREE.Group(); m.scale.setScalar(rnd(.8, 1.1)); pv.add(m); pv.visible = false; bouquet.add(pv);
  leaves.push({ obj: pv, part: { g, m, o, c }, lastP: -1, ph: rnd(0, TAU), start: 2.5 + i * .4, fa, ga: fa + rnd(-.6, .6), fp: new THREE.Vector3(Math.cos(fa) * r, -1.1, Math.sin(fa) * r), gf: flowers[(i * 3) % N], gu: .25 + (i % 4) * .1 });
  pv.rotation.y = Math.PI / 2 - fa;
}
const unfoldLeaf = (l, p) => shape(l.part, easeIO(p));

/* ---------- Wrapping paper (layered, folded) + ribbon ---------- */
const wrap = new THREE.Group(), rib = new THREE.Group(), wl = []; bouquet.add(wrap, rib);
function wrapLayer(rTop, h, cy, color, off, raise, fold, rot) {
  const g = new THREE.CylinderGeometry(rTop, .35, h, 48, 10, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = (y + h / 2) / h, a = Math.atan2(z, x);
    const f = 1 + fold * t * Math.sin(a * 6 + off); x *= f; z *= f;
    y += t * (raise * Math.max(0, -Math.sin(a)) - .4 * Math.max(0, Math.sin(a)));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .8, flatShading: true, side: THREE.DoubleSide }));
  m.visible = false; wrap.add(m); wl.push({ m, bottom: cy - h / 2, h, rot });
}
wrapLayer(2.55, 3.3, -1.85, 0xf3a1bf, 0, .9, .1, 0);
wrapLayer(2.35, 3.0, -1.95, 0xf9c3d6, 1.3, .5, .12, .5);
wrapLayer(2.1, 2.5, -2.25, 0xffe1ea, 2.4, .2, .14, 1.0);
const ribMat = new THREE.MeshStandardMaterial({ color: 0xfff4e2, roughness: .35, side: THREE.DoubleSide }), ribItems = [];
const band = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, .3, 48, 1, true), ribMat); band.position.y = -2.55; rib.add(band);
ribItems.push({ o: band, t0: 16.8, d: .8, k: 'b' });
[-1, 1].forEach((s, i) => {
  const l = new THREE.Mesh(new THREE.TorusGeometry(.42, .08, 10, 36), ribMat);
  l.position.set(s * .55, -2.45, 1.2); l.rotation.z = -s * .25; rib.add(l); ribItems.push({ o: l, t0: 17.3 + i * .15, d: .7, k: 's', s: [1.15, 1.5, .6] });
  const g = new THREE.PlaneGeometry(.3, 1.6, 3, 12); g.translate(0, -.8, 0); const p = g.attributes.position;
  for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, .1 * y + Math.sin(y * 3) * .04); }
  g.computeVertexNormals(); const t = new THREE.Mesh(g, ribMat); t.position.set(s * .12, -2.55, 1.2); t.rotation.z = s * .22; rib.add(t);
  ribItems.push({ o: t, t0: 17.5 + i * .12, d: .9, k: 'y' });
});
const knot = new THREE.Mesh(new THREE.SphereGeometry(.17, 16, 12), ribMat); knot.position.set(0, -2.5, 1.2); rib.add(knot);
ribItems.push({ o: knot, t0: 17.1, d: .4, k: 's', s: [1, .8, .7] });
rib.children.forEach(c => c.visible = false);
function animateWrapping(t) {
  wl.forEach((w, j) => {
    const p = easeIO(clamp((t - 14.8 - j * .45) / 1.3, 0, 1)), e = Math.max(p, .0001);
    w.m.visible = p > 0; w.m.scale.set(.35 + .65 * e, e, .35 + .65 * e); w.m.position.y = w.bottom + w.h / 2 * e; w.m.rotation.y = w.rot + (1 - p) * 1.2;
  });
}
function animateRibbon(t) {
  for (const r of ribItems) {
    const p = clamp((t - r.t0) / r.d, 0, 1), e = Math.max(easeBack(p), .0001); r.o.visible = p > 0;
    if (r.k === 'y') r.o.scale.set(1, e, 1);
    else if (r.k === 'b') { const w = 1 + (1 - Math.min(e, 1)) * 1.2; r.o.scale.set(w, Math.min(e, 1.05), w); }
    else r.o.scale.set(r.s[0] * e, r.s[1] * e, r.s[2] * e);
  }
}

/* ---------- Floating petals & sparkles ---------- */
const fmat = new THREE.MeshStandardMaterial({ color: 0xffb6d2, emissive: 0xff6fa5, emissiveIntensity: .15, side: THREE.DoubleSide, roughness: .6 });
const fall = [];
for (let i = 0; i < 22; i++) {
  const m = new THREE.Mesh(fallGeo, fmat); m.position.set(rnd(-6, 6), rnd(-5, 5), rnd(-3, 3));
  m.rotation.set(rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)); m.scale.setScalar(rnd(.7, 1.3)); scene.add(m);
  fall.push({ m, sp: rnd(.15, .4), ph: rnd(0, TAU), spin: rnd(.3, 1) });
}
const starTex = tex(64, 64, (g, w, h) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,200,225,.6)'); r.addColorStop(1, 'rgba(255,200,225,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(31, 6, 2, 52); g.fillRect(6, 31, 52, 2);
});
const sparks = [0, 1, 2].map(k => {
  const pts = [];
  for (let i = 0; i < 14; i++) { const a = rnd(0, TAU), r = rnd(3, 5.2); pts.push(Math.cos(a) * r, rnd(-3.5, 4), Math.sin(a) * r * .6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const m = new THREE.PointsMaterial({ map: starTex, size: .32, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const p = new THREE.Points(g, m); scene.add(p); return { m, ph: k * 2.1 };
});

/* ---------- Interaction ---------- */
let mx = 0, my = 0, hx = 0, hy = 0, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, vel = 0, dragging = false, lx = 0, ly = 0, camDist = 13;
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' || dragging) { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }
  if (dragging) {
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    yawT += dx * .011; pitchT = clamp(pitchT + dy * .006, -.9, .9); vel = dx * .011;
  }
});
canvas.addEventListener('pointerdown', e => { if (clock.elapsedTime * SPEED < READY) return; dragging = true; lx = e.clientX; ly = e.clientY; vel = 0; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
const release = e => { if (!dragging) return; dragging = false; canvas.style.cursor = 'grab'; if (e.pointerType === 'touch') { mx = my = 0; } };
addEventListener('pointerup', release); addEventListener('pointercancel', release);
document.addEventListener('mouseleave', () => { if (!dragging) { mx = my = 0; yawT = Math.round(yawT / TAU) * TAU; pitchT = 0; vel = 0; } });

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const k = 2 * Math.tan(camera.fov * Math.PI / 360);
  camDist = Math.max(8.2 / k, 7.6 / (k * camera.aspect)); // fit bouquet height AND width on any screen
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200)); resize();

/* ---------- Main loop ---------- */
const glow = document.getElementById('glow'), clock = new THREE.Clock(), GREEN = new THREE.Color(0x3b8a3b), BLUSH = new THREE.Color(0xc77b98);
function frame() {
  const dt = Math.min(clock.getDelta(), .05), rt = clock.elapsedTime, t = rt * SPEED, k = 1 - Math.exp(-dt * 6), ready = clamp((t - READY) / 1, 0, 1);
  const turn = 1 - easeIO(clamp(t / READY, 0, 1));
  if (!dragging) { yawT += vel; vel *= .95; }
  yaw += (yawT - yaw) * k; pitch += (pitchT - pitch) * k; hx += (mx * ready - hx) * k; hy += (my * ready - hy) * k;
  bouquet.rotation.set(pitch + hy * .3, yaw + hx * .55 - turn * .9, -hx * .18);
  bouquet.position.y = -.2 + Math.sin(rt * .8) * .05 * ready;
  camera.position.set(camera.position.x + (hx * .5 - camera.position.x) * k, .4, camDist); camera.lookAt(0, 0, 0);
  glow.style.transform = 'translate(calc(-50% + ' + (-hx * 20) + 'px), calc(-50% + ' + (-hy * 14) + 'px))';

  for (const f of flowers) {
    const sp = easeIO(clamp((t - f.sd) / 2.4, 0, 1));
    if (sp !== f.lastSp) { // stem grows upward; the bud rides its tip
      f.lastSp = sp; growStem(f, sp); const q = Math.max(sp, .001);
      f.obj.position.copy(f.curve.getPointAt(q)); f.obj.quaternion.setFromUnitVectors(UP, f.curve.getTangentAt(q).normalize());
    }
    const gr = easeIO(clamp((t - f.bud) / 2.2, 0, 1)), b = easeIO(clamp((t - f.bs) / f.bd, 0, 1)), u = f.obj.userData;
    f.obj.visible = gr > 0; f.obj.scale.setScalar(Math.max(f.s * (.06 + .34 * gr + .6 * b), .0001));
    if (b !== f.lastB) { (f.lily ? bloomLily : bloomTulip)(u, b); f.lastB = b; }
    u.sm.color.lerpColors(GREEN, BLUSH, gr * .6); const op = 1 - clamp((b - .12) / .4, 0, 1); u.sm.opacity = op; u.sep.forEach(s => s.m.visible = op > .01);
    const amp = b < 1 ? .05 : .03; u.bloom.rotation.x = Math.sin(rt * .9 + f.ph) * amp; u.bloom.rotation.z = Math.cos(rt * .7 + f.ph) * amp;
  }
  for (const l of leaves) {
    const p = clamp((t - l.start) / 3, 0, 1); l.obj.visible = p > 0;
    if (p !== l.lastP) { unfoldLeaf(l, p); l.lastP = p; }
    l.obj.position.copy(l.fp); l.obj.rotation.y = Math.PI / 2 - l.fa; l.obj.rotation.x = Math.sin(rt * .8 + l.ph) * .03 * p;
  }
  animateWrapping(t); animateRibbon(t);

  const show = clamp((t - 6) / 2, 0, 1), sp2 = clamp((t - 15) / 2, 0, 1);
  for (const f of fall) {
    f.m.position.y -= f.sp * dt; f.m.position.x += Math.sin(rt * .8 + f.ph) * .004;
    if (f.m.position.y < -5) f.m.position.y = 5;
    f.m.rotation.x += dt * f.spin; f.m.rotation.y += dt * f.spin * .7; f.m.visible = show > 0;
  }
  for (const s of sparks) s.m.opacity = sp2 * Math.max(0, Math.sin(rt * 1.3 + s.ph)) * .9;
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
frame();
})();
