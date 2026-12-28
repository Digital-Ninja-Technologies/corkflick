/* Counters Soccer: the 3D view. It only shows what the physics says; it never changes a result.
   1 unit = 1 cm. Pitch x (0..60) runs along X, pitch y (0..38) along Z, height is Y. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import park from '@pmndrs/assets/hdri/park.exr.js';
import lobby from '@pmndrs/assets/hdri/lobby.exr.js';
import handFile from './hand.glb';

const bytes = u => Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer;
function sky(u) { // same steps as EXRLoader.load, without a network request
  const d = new EXRLoader().parse(bytes(u)), a = d.data, un = THREE.DataUtils.fromHalfFloat, to = THREE.DataUtils.toHalfFloat, half = a instanceof Uint16Array;
  // pull the blue out of the sky light: under a tree in a red-earth yard the shade is warm
  for (let i = 0; i < a.length; i += 4) { const r = half ? un(a[i]) : a[i], g = half ? un(a[i + 1]) : a[i + 1], b = half ? un(a[i + 2]) : a[i + 2], l = r * .3 + g * .55 + b * .15, v = [r + (l * 1.08 - r) * .8, g + (l - g) * .8, b + (l * .9 - b) * .8]; for (let k = 0; k < 3; k++) a[i + k] = half ? to(Math.min(60000, v[k])) : v[k]; }
  const t = new THREE.DataTexture(d.data, d.width, d.height, d.format, d.type); t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.flipY = false; t.needsUpdate = true; return t;
}

const V3 = THREE.Vector3, TAU = Math.PI * 2, L = 60, W = 38, RUN = 5;
const rnd = s => () => ((s = s * 16807 % 2147483647) - 1) / 2147483646;
const std = o => new THREE.MeshStandardMaterial(o);
const X = x => x - L / 2, Zz = y => y - W / 2;

/* one look per pitch */
const PLACES = {
  street: { kerb: ['#a79f91', 1.1], goal: 'card', sun: '#ffe2b8', power: 6.6, env: .46, shade: 1, wall: 1, tile: 46 },
  school: { kerb: ['#9c4a35', 1.2], goal: 'card', sun: '#fff0d4', power: 5.6, env: .5, shade: .0, wall: 1, tile: 42 },
  village: { kerb: ['stones', 1.6], goal: 'sticks', sun: '#ffd49a', power: 6.4, env: .42, shade: 1, wall: 1, tile: 46 },
  indoor: { kerb: ['#2b6e57', 1.2], goal: 'wood', sun: '#fff1da', power: 3.3, env: .55, shade: 0, wall: 1, tile: 64, hall: 1 },
  champ: { kerb: ['wood', 1.4], goal: 'brass', sun: '#ffe9c4', power: 4.6, env: .5, shade: 0, wall: 1, tile: 60, hall: 1 }
};

export async function create(canvas, opts) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 5, 900);
  const TL = new THREE.TextureLoader(), aniso = Math.min(8, R.capabilities.getMaxAnisotropy());
  const cache = {};
  const tex = (n, col, rep) => cache[n] || (cache[n] = new Promise((ok, no) => TL.load(opts.base + n + '.webp', t => { t.anisotropy = aniso; if (col) t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } ok(t); }, undefined, no)));
  const pm = new THREE.PMREMGenerator(R), envs = {};
  const env = async (n, src) => envs[n] || (envs[n] = pm.fromEquirectangular(sky(src)).texture);

  /* sun: a far spot light, so a picture of the mango tree can be put in front of it */
  const sun = new THREE.SpotLight('#fff', 1, 0, .24, .5, 0); sun.position.set(-165, 225, 105); sun.castShadow = true; sun.target.position.set(0, 0, 0); sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 150; sun.shadow.camera.far = 420; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sun.shadow.radius = 3.2;
  scene.add(sun, sun.target);
  const fill = new THREE.HemisphereLight('#fff1de', '#a0603c', .35); scene.add(fill);

  const mesh = (g, m, p, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; if (p) p.add(o); return o; };
  const at = (o, x, y, z, ry = 0, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

  /* ---------- corks ---------- */
  function crown() {
    // profile from the middle of the top, over the edge, down the pleated skirt, and back up inside
    const N = 168, P = [[0, .60, 0], [.55, .60, 0], [1.0, .595, 0], [1.16, .575, 0], [1.25, .53, .02], [1.30, .46, .12], [1.34, .36, .35], [1.38, .24, .7], [1.42, .12, 1], [1.435, .02, 1], [1.39, .02, 1], [1.33, .2, .7], [1.27, .4, .2], [1.18, .5, 0]];
    const pos = [], uv = [], idx = [];
    P.forEach(([r, y, c]) => { for (let i = 0; i <= N; i++) { const a = i / N * TAU, w = .5 + .5 * Math.cos(a * 21), rr = r + c * (Math.pow(w, .7) * .13 - .05); pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr); const f = Math.min(1, rr / 1.5 * .8 + (1 - y / .6) * .2); uv.push(.5 + Math.cos(a) * f * .5, .5 - Math.sin(a) * f * .5); } });
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const crownG = crown(), linerG = new THREE.CircleGeometry(1.2, 48).rotateX(Math.PI / 2), tin = std({ color: '#c9c6bf', metalness: .9, roughness: .38, side: THREE.DoubleSide });
  const linerM = std({ roughness: .95 }); tex('liner', true).then(t => { linerM.map = t; linerM.needsUpdate = true; });
  // the face: opts.face paints it on a canvas; a second canvas says where the paint has gone and bare metal shows
  function faceMat(team, n) {
    const s = 384, a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = s;
    const g = a.getContext('2d'), h = b.getContext('2d'); g.fillStyle = '#a9a59d'; g.fillRect(0, 0, s, s); opts.face(g, s, team, n); g.setTransform(1, 0, 0, 1, 0, 0);
    h.fillStyle = 'rgb(0,92,70)'; h.fillRect(0, 0, s, s); const q = rnd(31 + team * 57 + n * 7);
    for (let i = 0; i < 26; i++) { const x = q() * s, y = q() * s, A = q() * TAU, l = 8 + q() * 46; for (const [k, c, w] of [[g, `rgba(${q() < .3 ? '92,52,26' : '216,212,204'},${.25 + q() * .45})`, .7 + q() * 1.3], [h, 'rgb(0,120,230)', 1.4]]) { k.strokeStyle = c; k.lineWidth = w; k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + Math.cos(A) * l * .5 + 3, y + Math.sin(A) * l * .5, x + Math.cos(A) * l, y + Math.sin(A) * l); k.stroke(); } }
    // chips and rust along the pleats
    for (let i = 0; i < 70; i++) { const A = q() * TAU, r = s * (.40 + q() * .1), x = s / 2 + Math.cos(A) * r, y = s / 2 + Math.sin(A) * r, z = .8 + q() * 3.4, rust = q() < .35; g.fillStyle = rust ? `rgba(${104 + q() * 40},${52 + q() * 20},22,.8)` : `rgba(206,202,194,.85)`; g.beginPath(); g.ellipse(x, y, z, z * .7, A, 0, TAU); g.fill(); h.fillStyle = rust ? 'rgb(0,220,40)' : 'rgb(0,110,235)'; h.beginPath(); h.ellipse(x, y, z, z * .7, A, 0, TAU); h.fill(); }
    const m = new THREE.CanvasTexture(a), k = new THREE.CanvasTexture(b); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = aniso; return std({ map: m, roughnessMap: k, metalnessMap: k, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  }
  const caps = new THREE.Group(); scene.add(caps); let units = [], faces = {}, dressKey = 0;
  const face = (t, n) => faces[t + '-' + n] || (faces[t + '-' + n] = faceMat(t, n));
  function dress() { for (const k in faces) { faces[k].map.dispose(); faces[k].roughnessMap.dispose(); faces[k].dispose(); } faces = {}; for (const u of units) if (u.top) u.top.material = face(u.team, u.n); dirty = true; }
  function unit(b) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); caps.add(g);
    if (b.team < 0) return { g, body, team: -1, y: 0, vy: 0, q: new THREE.Quaternion(), px: null, ball: true };
    const h = b.m > 1 ? .5 : 0; if (h) { const lo = mesh(crownG, tin, body); lo.rotation.y = .07; at(mesh(linerG, linerM, body, false), 0, .49, 0); }
    const top = mesh(crownG, face(b.team, b.n || 1), body); top.position.y = h; const li = mesh(linerG, linerM, body, false); li.position.y = h + .49;
    return { g, body, top, team: b.team, n: b.n || 1, h: .6 + h, y: 0, vy: 0, tx: 0, tz: 0, wx: 0, wz: 0, flip: 0, fy: 0 };
  }

  /* ---------- the ball: a page of an exercise book, crushed ---------- */
  const paperG = (() => {
    const q = rnd(77); let g = mergeVertices(new THREE.IcosahedronGeometry(1, 7).deleteAttribute('normal').deleteAttribute('uv')); const planes = []; for (let i = 0; i < 46; i++) { const z = 2 * q() - 1, a = q() * TAU, r = Math.sqrt(1 - z * z); planes.push([new V3(r * Math.cos(a), r * Math.sin(a), z), .84 + q() * .15]); }
    const creases = []; for (let i = 0; i < 26; i++) creases.push([new V3(q() - .5, q() - .5, q() - .5).normalize(), (q() - .5) * 1.1, .04 + q() * .07]);
    const p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1.04; for (const [n, d] of planes) { const c = v.dot(n); if (c > .2) r = Math.min(r, d / c); } for (const [n, d, h] of creases) { const e = Math.abs(v.dot(n) - d); if (e < .07) r -= h * (1 - e / .07); } v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); }
    g = g.toNonIndexed(); const o = g.attributes.position, uv = []; for (let i = 0; i < o.count; i++) { v.fromBufferAttribute(o, i); uv.push(.5 + v.x * .42 + v.z * .1, .5 + v.y * .42 + v.z * .16); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  })();
  const paperM = (() => {
    const e = document.createElement('canvas'), s = e.width = e.height = 512, g = e.getContext('2d'), q = rnd(5); g.fillStyle = '#f4efe2'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(70,110,190,.55)'; g.lineWidth = 2.5; for (let y = 20; y < s; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); } g.strokeStyle = 'rgba(205,60,60,.6)'; g.beginPath(); g.moveTo(130, 0); g.lineTo(130, s); g.stroke();
    g.strokeStyle = '#23398c'; g.lineWidth = 3; g.lineCap = 'round'; for (let y = 48; y < s; y += 34) { let x = 140 + q() * 20; const end = 300 + q() * 200; while (x < end) { g.beginPath(); g.moveTo(x, y); const w = 14 + q() * 44; for (let k = x; k < x + w; k += 7) g.quadraticCurveTo(k + 2, y - 10 - q() * 14, k + 7, y - q() * 6); g.stroke(); x += w + 14; } }
    const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return std({ map: t, roughness: .92, flatShading: true });
  })();
  const buttonO = (() => { const p = [[0, .1], [.62, .1], [.7, .2], [.86, .3], [.97, .22], [1, .1], [.95, 0], [0, 0]].map(a => new THREE.Vector2(a[0], a[1])).reverse(), g = new THREE.Group(), m = std({ color: '#efe8da', roughness: .25 }); mesh(new THREE.LatheGeometry(p, 48), m, g); for (let i = 0; i < 4; i++) at(mesh(new THREE.CylinderGeometry(.11, .11, .03, 16), std({ color: '#2a201a', roughness: 1 }), g, false), Math.cos(i * TAU / 4 + .78) * .3, .1, Math.sin(i * TAU / 4 + .78) * .3); return g; })();
  const ballO = new THREE.Group(); mesh(paperG, paperM, ballO);

  /* ---------- things lying about ---------- */
  const PROP = {
    glass: std({ color: '#3f8f5a', metalness: 0, roughness: .06, transparent: true, opacity: .62, envMapIntensity: 2.2 }),
    clear: std({ color: '#d9ebe6', metalness: 0, roughness: .05, transparent: true, opacity: .38, envMapIntensity: 2.4 })
  };
  function label(w, h, f) { const e = document.createElement('canvas'); e.width = w; e.height = h; f(e.getContext('2d'), w, h); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
  function bottle(kind, liquid, paint) { // an old returnable glass mineral bottle, made-up brand
    const g = new THREE.Group(), prof = [[0, 0], [2.6, 0], [2.95, .4], [3, 1.2], [3, 8.5], [2.75, 10], [2.95, 12], [2.7, 14], [1.9, 17], [1.35, 19.5], [1.2, 22], [1.42, 22.3], [1.42, 23], [1.25, 23.4]].map(a => new THREE.Vector2(a[0], a[1]));
    mesh(new THREE.LatheGeometry(prof, 48), PROP[kind], g); if (liquid) { const lp = prof.slice(0, 8).map(p => new THREE.Vector2(p.x * .93, p.y * .92 + .3)); lp.push(new THREE.Vector2(0, lp[lp.length - 1].y)); mesh(new THREE.LatheGeometry(lp, 40), std({ color: liquid, roughness: .2, transparent: true, opacity: .93 }), g); }
    const t = label(1024, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#fffaf0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${Math.min(150, 640 / paint.length)}px "Passion One",Impact,sans-serif`; for (const x of [256, 768]) c.fillText(paint, x, 118); c.font = '700 44px "Passion One",Impact,sans-serif'; for (const x of [256, 768]) c.fillText('35 cl   SHAKE WELL', x, 214); });
    const lb = new THREE.Mesh(new THREE.CylinderGeometry(3.03, 3.03, 4.6, 48, 1, true), std({ map: t, transparent: true, roughness: .5 })); lb.position.y = 5.2; g.add(lb); const c = mesh(crownG, face2(), g); c.position.y = 22.95; return g;
  }
  let f2; const face2 = () => f2 || (f2 = std({ color: '#c8201f', metalness: .6, roughness: .35 }));
  function slipper(col, strap) { // rubber bathroom slippers, true size, about 25 cm
    const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, -12.5); s.bezierCurveTo(4.4, -12.5, 4.6, -7, 3.9, -2); s.bezierCurveTo(3.6, 2, 5.6, 5, 5, 9); s.bezierCurveTo(4.4, 13, -2.4, 13.6, -4.2, 10); s.bezierCurveTo(-5.6, 6, -3.6, 2, -3.7, -2); s.bezierCurveTo(-4.4, -7, -4.2, -12.5, 0, -12.5);
    const sole = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: .25, bevelThickness: .25, bevelSegments: 3, curveSegments: 20 }).rotateX(-Math.PI / 2); mesh(sole, [std({ map: label(256, 256, (c, w) => { c.fillStyle = '#ece6d6'; c.fillRect(0, 0, w, w); c.fillStyle = 'rgba(120,90,60,.16)'; for (let i = 0; i < 700; i++) c.fillRect(Math.random() * w, Math.random() * w, 3, 3); }), roughness: .9 }), std({ color: col, roughness: .7 })], g); g.children[0].material[0].map.wrapS = g.children[0].material[0].map.wrapT = THREE.RepeatWrapping; g.children[0].material[0].map.repeat.set(.1, .1);
    for (const x of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new V3(.3, 1.8, -8.6), new V3(x * 1.4, 4, -6.4), new V3(x * 3.4, 4.6, -2.2), new V3(x * 4, 1.7, 1.6)]); const t = mesh(new THREE.TubeGeometry(c, 30, .62, 10), std({ color: strap, roughness: .55 }), g); t.scale.set(1, .95, 1); } return g;
  }
  function sachet(q) { // half-litre "pure water" bag, no brand
    const g = new THREE.PlaneGeometry(14, 10, 40, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 7, y = p.getY(i) / 5, e = Math.max(0, (1 - x ** 4) * (1 - y ** 4)); p.setZ(i, Math.pow(e, .55) * 2.1 + e * .22 * Math.sin(x * 9 + y * 4) + e * .16 * Math.sin(y * 13 - x * 5)); } g.computeVertexNormals(); g.rotateX(-Math.PI / 2);
    const t = label(700, 500, (c, w, h) => { c.fillStyle = '#e4f0f4'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c55b8'; c.fillRect(0, 0, w, 34); c.fillRect(0, h - 34, w, 34); c.textAlign = 'center'; c.font = '700 118px "Passion One",Impact,sans-serif'; c.fillText('PURE', w / 2, 170); c.fillText('WATER', w / 2, 280); c.font = '600 34px Barlow,sans-serif'; c.fillText('50 cl  ·  Best served chilled', w / 2, 352); c.strokeStyle = '#1c55b8'; c.lineWidth = 7; c.beginPath(); for (let x = 90; x < w - 90; x += 6) c.lineTo(x, 402 + 13 * Math.sin(x / 24)); c.stroke(); });
    return mesh(g, std({ map: t, roughness: .12, metalness: 0, transparent: true, opacity: .93, envMapIntensity: 1.6 }));
  }
  const leafG = (() => { const g = new THREE.PlaneGeometry(1, 1, 14, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = p.getY(i) * 2, w = Math.sin(Math.PI * Math.pow(u, .85)) * .13 + .004; p.setXYZ(i, (u - .5), Math.abs(v) * w * .35 + .1 * Math.sin(u * 3.1) + .015 * Math.sin(u * 17 + v), v * w); } g.computeVertexNormals(); return g; })();
  const leafT = label(256, 96, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, '#c9bfa8'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,248,210,.95)'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(80,60,20,.45)'; for (let x = 6; x < w; x += 13) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x, h / 2); c.lineTo(x + 26, h / 2 + s * h / 2); c.stroke(); } });
  function leaves(q, n, cols) { const g = new THREE.Group(); for (const col of cols) { const im = new THREE.InstancedMesh(leafG, std({ color: col, map: leafT, roughness: .62, side: THREE.DoubleSide }), n); im.castShadow = im.receiveShadow = true; const o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const [x, z] = around(q, 3, 46); o.position.set(x, .25, z); o.rotation.set((q() - .5) * .3, q() * TAU, (q() - .5) * .3); const s = 8 + q() * 7; o.scale.set(s, s, s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } g.add(im); } return g; }
  // a random spot on the ground outside the kerb
  const around = (q, a, b) => { for (;;) { const x = (q() * 2 - 1) * (36 + b), z = (q() * 2 - 1) * (25 + b); if ((Math.abs(x) > 36.6 + a || Math.abs(z) > 25.6 + a) && z > WALLZ + 4 && x < WALLX - 4 && !(Math.abs(x) < 40 && z < -23 && z > -36) && !(x > 36 && x < 54 && Math.abs(z) < 24)) return [x, z]; } };
  const pebG = (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .16 * Math.sin(v.x * 3 + 1) + .12 * Math.sin(v.y * 4 + v.z * 3); p.setXYZ(i, v.x * k, v.y * k * .62, v.z * k * .85); } return mergeVertices(g.deleteAttribute('normal').deleteAttribute('uv')).toNonIndexed(); })(); { const g = mergeVertices(pebG); g.computeVertexNormals(); pebG.copy(g); }
  function pebbles(list, cols, q) { const im = new THREE.InstancedMesh(pebG, std({ roughness: .9 }), list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach(([x, z, s, y = 0], i) => { o.position.set(x, y + s * .25, z); o.rotation.set(q() * .5, q() * TAU, q() * .5); o.scale.set(s * (.85 + q() * .4), s * (.8 + q() * .3), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.set(cols[q() * cols.length | 0]).multiplyScalar(.75 + q() * .4); im.setColorAt(i, c); }); im.castShadow = im.receiveShadow = true; return im; }
  function crate(col) { const g = new THREE.Group(), m = std({ color: col, roughness: .55 }), b = (w, h, d, x, y, z) => at(mesh(new THREE.BoxGeometry(w, h, d), m, g), x, y, z); b(40, 1, 28, 0, .5, 0); for (const y of [4, 11, 18]) { for (const z of [-14, 14]) b(40, 3.6, .8, 0, y, z); for (const x of [-20, 20]) b(.8, 3.6, 28, x, y, 0); } for (const x of [-20, 20]) for (const z of [-14, 14]) b(2, 21, 2, x, 10.5, z); return g; }
  function book(col, title) { const g = new THREE.Group(), t = label(420, 560, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = '#f7f0dc'; c.fillRect(50, 60, w - 100, 190); c.fillStyle = '#1b2a4a'; c.textAlign = 'center'; c.font = '700 62px "Passion One",Impact,sans-serif'; c.fillText(title, w / 2, 135); c.font = '600 30px Barlow,sans-serif'; c.fillText('EXERCISE BOOK', w / 2, 178); c.font = '600 26px Barlow,sans-serif'; c.fillText('60 leaves', w / 2, 218); c.fillStyle = '#f7f0dc'; c.font = '600 28px Barlow,sans-serif'; ['Name ............................', 'Class ............................', 'Subject .........................'].forEach((s, i) => c.fillText(s, w / 2, 400 + i * 48)); }), side = std({ color: '#efe7d3', roughness: .95 }), top = std({ map: t, roughness: .7 }); mesh(new THREE.BoxGeometry(16, .7, 21), [side, side, top, side, side, side], g).position.y = .35; return g; }
  function biro(col) { const g = new THREE.Group(); at(mesh(new THREE.CylinderGeometry(.4, .4, 11.5, 6), std({ color: '#f1efe8', roughness: .25, transparent: true, opacity: .92 }), g), 0, .4, 0, 0, 0, Math.PI / 2); at(mesh(new THREE.CylinderGeometry(.48, .44, 4.4, 14), std({ color: col, roughness: .35 }), g), -5, .48, 0, 0, 0, Math.PI / 2); at(mesh(new THREE.ConeGeometry(.34, 1.4, 12), std({ color: '#c9a34c', metalness: .8, roughness: .3 }), g), 6.4, .4, 0, 0, 0, -Math.PI / 2); return g; }
  function pot(s) { const g = new THREE.Group(), p = [[0, 0], [5, .3], [9.5, 4], [11, 9], [9.5, 14], [6, 17], [5.2, 18.5], [6.6, 20.5], [6.2, 20.8], [4.6, 18.4], [4.6, 17]].map(a => new THREE.Vector2(a[0] * s, a[1] * s)), t = label(512, 256, (c, w, h) => { c.fillStyle = '#7a3a1c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '40,16,6' : '176,98,56'},.12)`; c.fillRect(Math.random() * w, Math.random() * h, 6, 3); } c.strokeStyle = 'rgba(36,14,6,.7)'; c.lineWidth = 4; for (const y of [92, 104, 150]) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 0; x < w; x += 22) { c.beginPath(); c.moveTo(x, 106); c.lineTo(x + 11, 148); c.lineTo(x + 22, 106); c.stroke(); } }); mesh(new THREE.LatheGeometry(p, 56), std({ map: t, roughness: .88, side: THREE.DoubleSide }), g); return g; }
  function calabash(s) { const p = [[0, 0], [4, .4], [7, 3], [7.8, 6.4], [7.5, 6.5], [6.6, 3.4], [3.8, 1], [0, .7]].map(a => new THREE.Vector2(a[0] * s, a[1] * s)); return mesh(new THREE.LatheGeometry(p, 48), std({ color: '#c08a3e', roughness: .5, side: THREE.DoubleSide })); }
  function chair() { const g = new THREE.Group(), m = std({ color: '#eef0ee', roughness: .42 }); for (const [x, z] of [[-17, -16], [17, -16], [-19, 17], [19, 17]]) at(mesh(new THREE.CylinderGeometry(2.4, 1.7, 44, 14), m, g), x, 21, z, 0, z > 0 ? -.1 : .06, x > 0 ? .07 : -.07); at(mesh(new THREE.BoxGeometry(42, 3, 40), m, g), 0, 43, 0); return g; }
  function flags(x0, x1, y, z, q) { const g = new THREE.Group(), n = Math.round(Math.abs(x1 - x0) / 9), c = new THREE.CatmullRomCurve3([...Array(9)].map((_, i) => new V3(x0 + (x1 - x0) * i / 8, y - 5 * Math.sin(Math.PI * (i / 8 * 2 % 1)), z))); mesh(new THREE.TubeGeometry(c, 80, .13, 5), std({ color: '#ddd', roughness: .9 }), g); const t = label(192, 128, (k, w, h) => { k.fillStyle = '#0a8a4a'; k.fillRect(0, 0, w, h); k.fillStyle = '#fbfbf6'; k.fillRect(w / 3, 0, w / 3, h); }), m = std({ map: t, roughness: .8, side: THREE.DoubleSide }); for (let i = 0; i < n; i++) { const p = c.getPoint((i + .5) / n), f = new THREE.PlaneGeometry(7, 4.6, 10, 4), a = f.attributes.position, ph = q() * 6; for (let k = 0; k < a.count; k++) a.setZ(k, .5 * Math.sin(a.getX(k) * 1.1 + ph) * (.6 - a.getY(k) / 5)); f.computeVertexNormals(); at(mesh(f, m, g), p.x, p.y - 2.4, p.z, (q() - .5) * .3); } return g; }
  function zinc() { const g = new THREE.PlaneGeometry(200, 60, 400, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 1.1) * .9); g.computeVertexNormals(); return g; }
  function trophy() { const p = [[0, 0], [5, 0], [5, 2.4], [4, 3], [1.4, 5], [1.1, 9], [2, 11], [5.6, 14], [6.8, 20], [7, 25], [6.7, 25], [6.3, 20], [5, 14.6], [0, 12.4]].map(a => new THREE.Vector2(a[0], a[1])), g = new THREE.Group(), m = std({ color: '#e0b04a', metalness: 1, roughness: .2, side: THREE.DoubleSide }); mesh(new THREE.LatheGeometry(p, 56), m, g); for (const s of [-1, 1]) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(s * 6.6, 23, 0), new V3(s * 11, 22, 0), new V3(s * 10.5, 16, 0), new V3(s * 5.6, 14.6, 0)]), 30, .5, 10), m, g); return g; }
  const WALLZ = -47, WALLX = 74;

  /* ---------- a whole place ---------- */
  let place = null, placeId = '', building = 0, dirty = true;
  async function build(id) {
    const F = PLACES[id], q = rnd(97), G = new THREE.Group(), tk = n => tex(n, true), N = n => tex(n);
    const [fm, fn, fr, gm, gn, wm, wn, can] = await Promise.all([tk('f-' + id), N('n-' + id), N('r-' + id), tex('g-' + id, true, true), tex('gn-' + id, false, true), tk('w-' + id), N('wn-' + id), tk('canopy'), env('park', park), F.hall ? env('lobby', lobby) : 0]);
    // the pitch itself
    const fl = mesh(new THREE.PlaneGeometry(70, 48).rotateX(-Math.PI / 2), std({ map: fm, normalMap: fn, roughnessMap: fr, metalnessMap: fr, metalness: 1, roughness: 1, normalScale: new THREE.Vector2(.85, .85) }), G, false); fl.position.y = 0;
    // the ground round it
    gm.repeat.set(420 / F.tile, 420 / F.tile); gn.repeat.copy(gm.repeat);
    const drop = F.kerb[1] > 0 ? -1.6 : 0; const gr = mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), std({ map: gm, normalMap: gn, roughness: F.hall ? .32 : .95 }), G, false); gr.position.y = drop;
    // kerb
    const [kc, kh] = F.kerb, kb = 1.9, x0 = L / 2 + RUN, z0 = W / 2 + RUN;
    if (kc === 'stones') { const li = [], row = (ax, az, bx, bz) => { const d = Math.hypot(bx - ax, bz - az), n = Math.round(d / 2.1); for (let i = 0; i < n; i++) { const t = (i + q() * .5) / n; li.push([ax + (bx - ax) * t + (q() - .5) * .5, az + (bz - az) * t + (q() - .5) * .5, 1.15 + q() * .75, -.35]); } }; const a = x0 + 1.5, b = z0 + 1.5; row(-a, -b, a, -b); row(a, -b, a, b); row(a, b, -a, b); row(-a, b, -a, -b); G.add(pebbles(li, ['#9c8b74', '#b5a48a', '#7d6a55', '#a5866a', '#8b5a3a'], q)); mesh(new THREE.BoxGeometry(70 + 8, 1.6, 48 + 8), std({ map: gm, color: '#e9d2bd', roughness: 1 }), G).position.y = -.86; }
    else {
      const wood = kc === 'wood', kt = await tk('g-champ'), m = wood ? std({ map: kt, roughness: .3, color: '#ffffff' }) : std({ color: kc, normalMap: fn, roughness: .85, normalScale: new THREE.Vector2(.5, .5) }), bv = (w, h, d) => { const s = new THREE.Shape(), r = .16; s.moveTo(-d / 2, 0); s.lineTo(-d / 2, h - r); s.quadraticCurveTo(-d / 2, h, -d / 2 + r, h); s.lineTo(d / 2 - r, h); s.quadraticCurveTo(d / 2, h, d / 2, h - r); s.lineTo(d / 2, 0); const e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 5 }); e.translate(0, 0, -w / 2); e.rotateY(Math.PI / 2); const u = e.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .06, u.getY(i) * .06); return e; };
      const H = kh - drop; for (const s of [-1, 1]) { at(mesh(bv(70 + 2 * kb, H, kb), m, G), 0, drop, s * (z0 + kb / 2)); at(mesh(bv(48, H, kb), m, G), s * (x0 + kb / 2), drop, 0, Math.PI / 2); }
      if (id === 'school') { const jm = std({ color: '#cdbfa9', roughness: 1 }); for (let x = -35; x <= 35; x += 7) for (const s of [-1, 1]) at(mesh(new THREE.BoxGeometry(.24, .1, kb + .05), jm, G, false), x, kh - .02, s * (z0 + kb / 2)); for (let z = -21; z <= 21; z += 7) for (const s of [-1, 1]) at(mesh(new THREE.BoxGeometry(kb + .05, .1, .24), jm, G, false), s * (x0 + kb / 2), kh - .02, z); }
      if (wood) { const br = std({ color: '#d9a94a', metalness: 1, roughness: .25 }); for (const s of [-1, 1]) { at(mesh(new THREE.BoxGeometry(70 + 2 * kb, .1, .22), br, G, false), 0, kh + .02, s * (z0 + .3)); at(mesh(new THREE.BoxGeometry(.22, .1, 48), br, G, false), s * (x0 + .3), kh + .02, 0); } }
    }
    goals(G, F, q);
    // walls: one behind the far touchline, one behind the far goal, so both ways up see one
    wm.wrapS = wn.wrapS = THREE.RepeatWrapping; const WM = std({ map: wm, normalMap: wn, roughness: .93 });
    for (const [w, ry, x, z] of [[320, 0, 0, WALLZ], [320, -Math.PI / 2, WALLX, 40]]) { const g = new THREE.PlaneGeometry(w, 50), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * w / 160 + (ry ? .12 : .54)); at(mesh(g, WM, G, false), x, 25 + drop, z, ry); }
    // what is lying around
    const put = (o, x, z, ry = 0, y = drop) => { at(o, x, y, z, ry); G.add(o); return o; }, scat = (n, a, b, s0, s1) => [...Array(n)].map(() => { const [x, z] = around(q, 0, b); return [x, z, s0 + (s1 - s0) * q() ** 4, drop]; });
    const loose = (n, cols) => { for (let i = 0; i < n; i++) { const [x, z] = around(q, 1, 12), c = mesh(crownG, std({ color: cols[i % cols.length], metalness: .55, roughness: .4 })); put(c, x, z, q() * 6, drop + (i % 3 ? 0 : .62)); if (i % 3 === 0) { c.rotation.x = Math.PI; const l = mesh(linerG, linerM, c, false); l.position.y = .49; } } };
    if (id === 'street') {
      G.add(pebbles(scat(520, 0, 40, .25, 1.5), ['#8d7f6c', '#a86a45', '#6d3a22', '#b9a68c'], q), leaves(q, 9, ['#8a6a24', '#6f7a2c', '#a8742c'])); loose(9, ['#1d4fc4', '#e5a50a', '#1f8a4c', '#c8201f']);
      put(slipper('#1f63b8', '#1f63b8'), -52, -34, 1.2); put(slipper('#1f63b8', '#1f63b8'), -56, -23, 1.45); put(sachet(q), -27, -36, .3, drop + .1); put(bottle('glass', '#d8691a', 'ZOBAYA'), 27, -39); put(bottle('glass', '#5a1220', 'KOLAWA'), 35.5, -36, 1); put(bottle('clear', null, 'CHAPMAN'), 44, -40, 2);
      put(slipper('#c8201f', '#231f1f'), 58, -7, 1.9); put(slipper('#c8201f', '#231f1f'), 60, 12, 1.5); put(sachet(q), 52, 24, 1.2, drop + .1); put(bottle('glass', '#d8691a', 'ZOBAYA'), 62, -22);
    } else if (id === 'school') {
      G.add(pebbles(scat(420, 0, 40, .2, 1.1), ['#a08a68', '#8d8474', '#c9ae82'], q), leaves(q, 4, ['#6f7a2c', '#a8742c'])); loose(5, ['#c8201f', '#1d4fc4', '#e5a50a']);
      put(book('#b03a2e', 'MATHS'), -47, -36, 1.2); put(book('#1c6b8f', 'ENGLISH'), -42, -35, .35, drop + .7); put(biro('#1c3fae'), -24, -33, .5); put(biro('#c8201f'), -16, -36, -.4); put(bottle('glass', '#5a1220', 'KOLAWA'), 36, -38); put(sachet(q), 50, -34, .4, drop + .1); put(book('#2f7a4d', 'ENGLISH'), 57, 10, -1.75); put(biro('#1c3fae'), 52, -10, 1.2); put(bottle('glass', '#d8691a', 'ZOBAYA'), 62, -20);
      const wd = std({ color: '#7a4a26', roughness: .7 }); for (const x of [48, 66]) at(mesh(new THREE.BoxGeometry(4, 60, 4), wd, G), x, 30 + drop, -38);
    } else if (id === 'village') {
      G.add(pebbles(scat(700, 0, 40, .25, 1.9), ['#8d6a4c', '#a06a3e', '#6d3a22', '#b3936c'], q), leaves(q, 13, ['#8a6a24', '#a8742c', '#7a5a20'])); loose(4, ['#c8201f', '#1f8a4c']);
      put(pot(.8), -44, -36); put(pot(.55), -28, -38); put(calabash(.9), -14, -38.6, 0); put(calabash(.7), -1, -39.5); const wd = std({ color: '#6b4422', roughness: .9 }); for (let i = 0; i < 9; i++) at(mesh(new THREE.CylinderGeometry(1 + q(), 1.2 + q(), 34, 9), wd, G), 38 + q() * 6, drop + 1.4 + (i % 3) * 2, -40 + (i % 4) * 2.4 - (i % 3), .06 * (q() - .5), 0, Math.PI / 2); put(pot(.85), 60, -12); put(calabash(1), 57, 10); put(pot(.6), 62, 24);
    } else if (id === 'indoor') { put(chair(), -62, -40, .15); put(chair(), 60, -42, .1); put(bottle('glass', '#5a1220', 'KOLAWA'), -28, -37); put(bottle('glass', '#d8691a', 'ZOBAYA'), 31, -38); put(chair(), 62, 22, 1.5); put(bottle('clear', null, 'CHAPMAN'), 57, -12); loose(3, ['#1d4fc4', '#e5a50a']); G.add(flags(-90, 90, 17, WALLZ + 3, q)); const f = flags(-90, 90, 17, 0, q); f.rotation.y = Math.PI / 2; f.position.x = WALLX - 3; G.add(f); }
    else { put(trophy(), 0, -37, .3); G.add(flags(-90, 90, 15, WALLZ + 6, q)); const f = flags(-90, 90, 15, 0, q); f.rotation.y = Math.PI / 2; f.position.x = WALLX - 6; G.add(f); put(trophy(), 60, 0, 1.5); }
    // a floor we can paint adverts on, and vinyl banners side by side, one per painter in opts.banners
    const fc = document.createElement('canvas'); fc.width = fm.image.width; fc.height = fm.image.height; const floor = new THREE.CanvasTexture(fc); floor.colorSpace = THREE.SRGBColorSpace; floor.anisotropy = aniso; fl.material.map = floor;
    const banner = new THREE.Group(); (opts.banners || []).forEach((paint, i, all) => {
      const one = new THREE.Group(), bw = 28, bh = 5.9; one.position.x = (i - (all.length - 1) / 2) * (bw + 1.6); banner.add(one); const bg = new THREE.PlaneGeometry(bw, bh, 60, 8), p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / bh + .5; p.setZ(i, .28 * Math.sin(x * .55 + y) + .16 * Math.sin(x * 1.3 - y * 2)); p.setY(i, p.getY(i) + bh / 2 + .9 - .5 * y * Math.sin(Math.PI * (x / bw + .5))); } bg.computeVertexNormals();
      const bt = label(1600, 336, paint); mesh(bg, std({ map: bt, roughness: .5, side: THREE.DoubleSide }), one);
      const pole = std({ color: F.hall ? '#c9c6bf' : '#8a6238', roughness: F.hall ? .35 : .9, metalness: F.hall ? .8 : 0 }); for (const s of [-1, 1]) at(mesh(new THREE.CylinderGeometry(.36, .43, 9.4, 14), pole, one), s * (bw / 2 + .3), 3.8, 0);
    }); G.add(banner);
    return { G, F, can, floor, src: fm.image, banner, drop };
  }
  function goals(G, F, q) {
    const kind = F.goal, cardT = cache.card || tex('card', true), a = 13.5, b = 24.5, h = kind === 'sticks' ? 2.4 : 3;
    const M = kind === 'card' ? std({ roughness: .95 }) : kind === 'wood' ? std({ color: '#f2eee2', roughness: .5 }) : kind === 'brass' ? std({ color: '#d9a94a', metalness: 1, roughness: .22 }) : std({ color: '#7d5530', roughness: .95 }); if (kind === 'card') cardT.then(t => { M.map = t; M.needsUpdate = true; dirty = true; });
    for (const s of [0, 1]) {
      const g = new THREE.Group(); g.position.set(X(s ? L : 0), 0, 0); if (s) g.rotation.y = Math.PI; G.add(g); const z0 = Zz(a), z1 = Zz(b);
      const box = (w, hh, d, x, y, z, m = M) => at(mesh(new THREE.BoxGeometry(w, hh, d), m, g), x, y, z);
      if (kind === 'card') { // a sugar carton with one side cut away
        const pr = std({ roughness: .9, map: label(1024, 280, (c, w, hh) => { c.fillStyle = '#b98f61'; c.fillRect(0, 0, w, hh); c.fillStyle = '#1c55a8'; c.fillRect(0, 58, w, 164); c.fillStyle = '#fff8e8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 150px "Passion One",Impact,sans-serif'; c.fillText('CUBE SUGAR', w / 2, 146); c.fillStyle = 'rgba(80,50,20,.12)'; for (let i = 0; i < 500; i++) c.fillRect(Math.random() * w, Math.random() * hh, 9, 1.5); }) });
        const back = at(mesh(new THREE.BoxGeometry(.32, h, 11.6), [pr, pr, M, M, M, M], g), -4.1, h / 2, 0); back.rotation.z = .03;
        for (const [z, r] of [[z0 - .2, .02], [z1 + .2, -.02]]) box(4.3, h, .32, -2, h / 2, z).rotation.x = r;
        at(mesh(new THREE.BoxGeometry(2, .16, 11.3), M, g), -5.1, h - .3, 0, 0, 0, .5);
      } else if (kind === 'sticks') { const st = (x0, y0, z0, x1, y1, z1, r) => { const p = new V3(x0, y0, z0), e = new V3(x1, y1, z1), o = mesh(new THREE.CylinderGeometry(r, r * 1.12, p.distanceTo(e), 9), M, g); o.position.copy(p).add(e).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), e.sub(p).normalize()); }; for (const z of [z0, z1]) { st(0, 0, z, 0, 4.2, z, .34); st(-4, 0, z, -4, 3.4, z, .3); for (const y of [.5, 1.3, 2.1]) st(.6, y, z, -4.5, y + (q() - .5) * .3, z + (q() - .5) * .3, .24); } for (const y of [.5, 1.3, 2.1, 2.9]) st(-4, y, z0 - .7, -4, y + (q() - .5) * .3, z1 + .7, .26); st(0, 4, z0 - .7, 0, 4.1, z1 + .7, .3); const rp = std({ color: '#c9a86a', roughness: 1 }); for (const z of [z0, z1]) at(mesh(new THREE.TorusGeometry(.42, .13, 6, 14), rp, g), 0, 3.95, z, .6, 1.2); }
      else { for (const z of [z0, z1]) at(mesh(new THREE.CylinderGeometry(.35, .35, 4.2, 18), M, g), 0, 2.1, z); at(mesh(new THREE.CylinderGeometry(.35, .35, 11.7, 18), M, g), 0, 4.2, 0, 0, Math.PI / 2); for (const z of [z0, z1]) { at(mesh(new THREE.CylinderGeometry(.16, .16, 4.2, 10), M, g), -4, 2.1 * .75, z).scale.y = .75; at(mesh(new THREE.CylinderGeometry(.16, .16, 4.2, 10), M, g), -2, 3.65, z, 0, 0, Math.PI / 2 + .27); }
        const pt = [], ln = (p, e) => pt.push(...p, ...e); for (let z = z0; z <= z1 + .01; z += .55) { ln([0, 4.1, z], [-4, 3.1, z]); ln([-4, 3.1, z], [-4, 0, z]); } for (let i = 0; i <= 7; i++) { const x = -4 * i / 7, y = 4.1 - i / 7; ln([x, y, z0], [x, y, z1]); for (const z of [z0, z1]) ln([x, y, z], [x, 0, z]); } for (let y = .5; y < 3.1; y += .55) { ln([-4, y, z0], [-4, y, z1]); for (const z of [z0, z1]) ln([0, y, z], [-4, y, z]); }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pt, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#f4efe2', transparent: true, opacity: .75 }))); }
    }
  }
  // adverts are painted to read upright from where the player sits, so they are redone when the view turns
  function paintFloor(p) {
    const c = p.floor.image, g = c.getContext('2d'), k = c.width / 70; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(p.src, 0, 0);
    if (opts.ads) {
      const e = document.createElement('canvas'); e.width = c.width; e.height = c.height; const a = e.getContext('2d'), q = rnd(11); if (tall) a.setTransform(0, k, -k, 0, 65 * k, 5 * k); else a.setTransform(k, 0, 0, k, 5 * k, 5 * k); opts.ads(a, tall);
      a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5200; i++) { a.fillStyle = `rgba(0,0,0,${.2 + q() * .6})`; a.beginPath(); a.ellipse(q() * c.width, q() * c.height, 1 + q() * q() * 9, .7 + q() * 3, q() * 3, 0, TAU); a.fill(); } // feet have worn the paint
      g.drawImage(e, 0, 0); a.globalCompositeOperation = 'source-in'; a.drawImage(p.src, 0, 0); g.globalAlpha = .55; g.globalCompositeOperation = 'soft-light'; g.drawImage(e, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; // let the ground show through
    }
    p.floor.needsUpdate = true; standBanner(p); dirty = true;
  }
  function standBanner(p) { const lie = look === 'top' ? -1.25 : tall ? -.75 : -.12; p.banner.rotation.set(0, tall ? -Math.PI / 2 : 0, 0); p.banner.position.set(tall ? 42 : 0, p.drop, tall ? 0 : -29.5); p.banner.rotation.order = 'YXZ'; p.banner.rotation.x = lie; p.banner.scale.setScalar(tall ? .66 : 1); }
  function free(o) { o.traverse(e => { if (e.geometry && e.geometry !== crownG && e.geometry !== linerG && e.geometry !== leafG && e.geometry !== pebG) e.geometry.dispose(); }); }
  async function setPlace(id) {
    const me = ++building; if (id === placeId) return; const p = await build(id); if (me !== building) { free(p.G); return; }
    if (place) { scene.remove(place.G); free(place.G); place.floor.dispose(); } place = p; placeId = id; paintFloor(p); scene.add(p.G); const F = p.F;
    sun.color.set(F.sun); sun.intensity = F.power; sun.map = F.shade ? p.can : null; scene.environment = F.hall ? envs.lobby : envs.park; scene.environmentIntensity = F.env; fill.intensity = F.hall ? .5 : .4; scene.background = new THREE.Color(F.hall ? '#1a1210' : '#b9a98d'); scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); dirty = true;
  }

  /* ---------- the hand ---------- */
  const hand = new THREE.Group(); let H = null; hand.visible = false; scene.add(hand);
  const skin = std({ color: '#ffffff', roughness: .58, vertexColors: true });
  await new GLTFLoader().parseAsync(handFile.buffer.slice(handFile.byteOffset, handFile.byteOffset + handFile.byteLength), '').then(gl => {
    const root = gl.scene; let sm; root.traverse(o => { if (o.isSkinnedMesh) sm = o; }); const B = {}; sm.skeleton.bones.forEach(b => { B[b.name] = b; }); root.updateMatrixWorld(true);
    for (const f of ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) { const ch = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(k => B[f + '-' + k]).filter(Boolean); let up = B.wrist; for (const b of ch) { up.attach(b); up = b; } }
    // brown skin: paler palm and nails, darker knuckles
    const g = sm.geometry, p = g.attributes.position, n = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, col = new Float32Array(p.count * 3), c = new THREE.Color(), dark = new THREE.Color(opts.skin || '#6a3d24'), pale = new THREE.Color('#b77a58'), nail = new THREE.Color('#d9a48c'); const names = sm.skeleton.bones.map(b => b.name);
    for (let i = 0; i < p.count; i++) { const down = THREE.MathUtils.smoothstep(-n.getY(i), .1, .8); c.copy(dark).lerp(pale, down * .75); let bi = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } if (/distal|tip/.test(names[bi]) && n.getY(i) > .75 && !/thumb/.test(names[bi])) { c.lerp(nail, .0); } c.toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); sm.material = skin; sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false; root.scale.setScalar(100); { const g2 = sm.geometry; g2.computeBoundingBox(); if (opts.debug) console.log('bbox', JSON.stringify(g2.boundingBox)); } const turn = new THREE.Group(); turn.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 1, 0), new V3(0, 0, 1), new V3(1, 0, 0))); turn.add(root); const tilt = new THREE.Group(); tilt.add(turn); hand.add(tilt); if (opts.debug) for (const k in B) if (/tip|wrist|index-finger-phalanx-prox/.test(k)) { const w = B[k].getWorldPosition(new V3()); console.log(k, w.toArray().map(v => v.toFixed(3)).join()); } H = { root: tilt, B, sm, rest: {} };
    { // forearm, and a rubber band in the club's colour
      const arm = new THREE.CylinderGeometry(2.2, 4.8, 90, 40, 8, true).rotateX(-Math.PI / 2).translate(0, 0, 45), cc = new Float32Array(arm.attributes.position.count * 3), k = new THREE.Color(opts.skin || '#6a3d24'); for (let i = 0; i < cc.length; i += 3) k.toArray(cc, i); arm.setAttribute('color', new THREE.BufferAttribute(cc, 3)); const am = mesh(arm, skin, tilt); am.scale.set(1.16, .84, 1); am.position.set(1.02, 3.9, 6.7); am.rotation.x = -.05; H.band = mesh(new THREE.TorusGeometry(1, .13, 12, 48), std({ color: '#f0641c', roughness: .45 }), tilt); H.band.scale.set(2.72, 2.02, 3.6); H.band.position.set(1.02, 3.9, 7.1); }
  }).catch(e => { console.warn('hand', e); });

  /* ---------- camera ---------- */
  let vw = 1, vh = 1, tall = false, look = 'low', shake = 0; const base = { p: new V3(), t: new V3() }, tmp = new V3();
  function frameCam() {
    // back off until the whole kerb fits, leaving some room above for the place itself
    cam.aspect = vw / vh; const el = (look === 'top' ? 80 : tall ? 54 : 40) * Math.PI / 180, dir = tall ? new V3(-Math.cos(el), Math.sin(el), 0) : new V3(0, Math.sin(el), Math.cos(el)); cam.fov = 28; cam.up.set(tall ? 1 : 0, look === 'top' ? .3 : 1, tall ? 0 : -(look === 'top')); if (look !== 'top') cam.up.set(0, 1, 0);
    const pts = []; for (const x of [-37, 37]) for (const z of [-26, 26]) pts.push(new V3(x, 1.2, z)); const topM = look === 'top' ? .97 : tall ? .76 : .68; let t = 0, d = 160;
    const test = () => { const T = tall ? new V3(t, 0, 0) : new V3(0, 0, t); cam.position.copy(T).addScaledVector(dir, d); cam.lookAt(T); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); let mx = 0, hi = -9, lo = 9; for (const p of pts) { tmp.copy(p).project(cam); mx = Math.max(mx, Math.abs(tmp.x)); hi = Math.max(hi, tmp.y); lo = Math.min(lo, tmp.y); } return [mx, hi, lo]; };
    for (let i = 0; i < 60; i++) { const [mx, hi, lo] = test(), k = Math.max(mx / .985, (hi - lo) / (topM + .975)); d *= 1 + (k - 1) * .8; const [, h2, l2] = test(); const free = topM + .975 - (h2 - l2), want = -.975 + free * (tall || look === 'top' ? .5 : .32), err = l2 - want; t += (tall ? 1 : -1) * err * d * .17; }
    test(); if (cam.view) cam.clearViewOffset(); base.p.copy(cam.position); base.t.copy(tall ? new V3(t, 0, 0) : new V3(0, 0, t)); dirty = true;
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new V3(0, 1, 0), 0), nd = new THREE.Vector2(), out = new V3();
  const api = {
    get place() { return placeId; }, setPlace, dress, R, scene, cam, hand, get H() { return H; },
    size(w, h, dpr, t, l) { const turned = t !== tall; vw = w; vh = h; tall = t; look = l; if (place) turned ? paintFloor(place) : standBanner(place); R.setPixelRatio(dpr); R.setSize(w, h, false); frameCam(); },
    project(x, y, z = 0) { tmp.set(X(x), z, Zz(y)).project(cam); return [(tmp.x + 1) / 2 * vw, (1 - tmp.y) / 2 * vh]; },
    unproject(px, py) { nd.set(px / vw * 2 - 1, 1 - py / vh * 2); ray.setFromCamera(nd, cam); return ray.ray.intersectPlane(plane, out) ? [out.x + L / 2, out.z + W / 2] : null; },
    /* a knock heard by the physics: tip the corks it touched a little */
    knock(e, w) { const k = Math.min(1, e.v / 110); for (const b of [e.a, e.b]) { const i = b ? w.bodies.indexOf(b) : -1, u = units[i]; if (!u || u.ball) continue; const dx = b.x - e.x, dz = b.y - e.y, d = Math.hypot(dx, dz) || 1; u.wz += -dx / d * k * 7; u.wx += dz / d * k * 7; if (k > .25) u.vy += k * 16 * (b.m > 1 ? .4 : 1); } if (e.kind === 'flip') { const j = w.bodies.findIndex(b => b.flip); if (units[j]) { units[j].vy = 62; units[j].fdir = [e.a.vx, e.a.vy]; } } },
    flicked(i, p) { const u = units[i]; if (u) { u.vy += 6 + p * 12; u.wx += (Math.random() - .5) * 5 * p; u.wz += (Math.random() - .5) * 5 * p; } },
    /* aim: {x,y,dx,dy,p} while pulling; go: seconds since release; side: which team is flicking */
    draw(w, pos, dt, o) {
      const B = w.bodies; if (units.length !== B.length || units.some((u, i) => u.team !== B[i].team || (u.h > 1) !== ((B[i].m || 1) > 1))) { for (const u of units) caps.remove(u.g); units = B.map(unit); }
      let busy = dirty || o.busy; dirty = false; const T = Math.min(dt, .033);
      B.forEach((b, i) => {
        const u = units[i], x = X(pos[i][0]), z = Zz(pos[i][1]);
        if (u.ball) {
          const want = o.button ? buttonO : ballO; if (u.body.children[0] !== want) { u.body.clear(); u.body.add(want); u.px = null; }
          if (u.px !== null) { const dx = x - u.px, dz = z - u.pz, d = Math.hypot(dx, dz); if (d > 1e-4 && d < 8 && !o.button) { u.q.premultiply(new THREE.Quaternion().setFromAxisAngle(tmp.set(dz / d, 0, -dx / d), d / b.r)); u.body.quaternion.copy(u.q); if (d / T > 45) u.vy += Math.random() * 9; } else if (o.button) u.body.rotation.set(0, -b.a, 0); if (d > 1e-4) busy = true; } else busy = true; u.px = x; u.pz = z;
          u.vy -= 480 * T; u.y += u.vy * T; if (u.y < 0) { u.y = 0; u.vy *= -.35; if (Math.abs(u.vy) < 6) u.vy = 0; } if (w.cover != null && !o.button) u.y = 0; u.g.position.set(x, u.y + (o.button ? .02 : .93), z); u.g.scale.setScalar(o.button ? 1 : 1); return;
        }
        // a cork placed by hand has no speed, but it has moved, so the picture must be drawn again
        if (Math.abs(x - u.lx) + Math.abs(z - u.lz) > 1e-4 || u.lx === undefined || b.flip !== u.lf) busy = true; u.lx = x; u.lz = z; u.lf = b.flip;
        // small hops and rocking, damped like tin on concrete
        const sp = Math.hypot(b.vx, b.vy); if (sp > 30 && u.y <= 0 && Math.random() < T * 9) { u.vy += sp * .06; u.wx += (Math.random() - .5) * sp * .03; u.wz += (Math.random() - .5) * sp * .03; }
        let floor = 0, lean = 0; if (w.cover === i) { const bl = B[B.length - 1], d = Math.hypot(bl.x - b.x, bl.y - b.y); floor = Math.max(0, 1.75 * (1 - d / 2.5)); lean = Math.min(1, d / 1.6) * .5; }
        u.vy -= 480 * T; u.y += u.vy * T; if (u.y < floor) { u.y = floor; u.vy *= -.28; if (Math.abs(u.vy) < 8) u.vy = 0; }
        u.wx += (-u.tx * 900 - u.wx * 22) * T; u.wz += (-u.tz * 900 - u.wz * 22) * T; u.tx = THREE.MathUtils.clamp(u.tx + u.wx * T, -.45, .45); u.tz = THREE.MathUtils.clamp(u.tz + u.wz * T, -.45, .45);
        const ft = b.flip ? 1 : 0; if (b.flip) u.flip = Math.min(1, u.flip + T * 3.6); else if (u.flip > 0) { u.flip = Math.max(0, u.flip - T * 3); if (u.y < .1) u.vy = Math.max(u.vy, 40 * u.flip); } if (u.flip > 0 && u.flip < 1) busy = true;
        const fa = u.flip * Math.PI, half = u.h / 2; u.body.rotation.set(0, 0, 0); u.body.position.set(0, 0, 0);
        const yaw = -b.a; u.g.position.set(x, u.y + Math.abs(Math.sin(u.tx)) * 1.3 + Math.abs(Math.sin(u.tz)) * 1.3 + (u.flip ? (1 - Math.cos(fa)) / 2 * (u.h - 0) + Math.sin(fa) * 1.1 : 0), z); u.g.rotation.set(u.tx + lean * .6, 0, u.tz + fa); u.body.rotation.y = yaw + (tall ? -Math.PI / 2 : 0);
        if (Math.abs(u.wx) + Math.abs(u.wz) > .02 || u.vy || sp > 0) busy = true;
      });
      busy = pose(o, dt) || busy;
      // a small nudge of the camera on a hard hit
      if (shake > .001) { shake *= Math.exp(-dt * 9); cam.position.copy(base.p).add(tmp.set((Math.random() - .5) * shake, (Math.random() - .5) * shake, 0)); cam.lookAt(base.t); busy = true; } else if (shake) { shake = 0; cam.position.copy(base.p); cam.lookAt(base.t); }
      if (busy) R.render(scene, cam); return busy;
    },
    /* a film camera for the title. c: {p, t} in scene centimetres, right and up: how far to move the middle of the picture, as a share of it. null goes back */
    film(c, right = 0, up = 0) { if (!c) { frameCam(); return; } base.p.set(...c.p); base.t.set(...c.t); cam.fov = tall ? 46 : 34; cam.up.set(0, 1, 0); cam.position.copy(base.p); cam.lookAt(base.t); cam.setViewOffset(vw, vh, -right * vw, up * vh, vw, vh); cam.updateMatrixWorld(); dirty = true; },
    shake(k) { shake = Math.min(1.1, shake + k); }, touch() { dirty = true; }
  };
  // finger pose: bend[f] = [base, middle, tip] in radians; index can be cocked (1) or let go (0)
  let show = 0, cock = 1; const hp = new V3(), hd = new V3(1, 0, 0), qx = new THREE.Quaternion(), ax = new V3(1, 0, 0);
  api.poseP = { pitch: .1, roll: -.25, yaw: 0 };
  function pose(o, dt) {
    if (!H) return false; const a = o.hand && o.aim && o.aim.p > 0 ? o.aim : null, go = o.hand && o.go != null && o.go < .5; const want = a || go ? 1 : 0, was = show; show += (want - show) * Math.min(1, dt * (want ? 14 : 9)); if (show < .02) { if (hand.visible) { hand.visible = false; return true; } return false; }
    hand.visible = true; const src = a || o.last; if (src) { if (src.band && H.band) H.band.material.color.set(src.band); hp.set(X(src.x), 0, Zz(src.y)); hd.set(src.dx, 0, src.dy).normalize(); } cock = go ? Math.max(0, 1 - o.go / .045) : a ? 1 : cock * (1 - Math.min(1, dt * 3));
    const p = a ? a.p : 0, P = api.poseP, away = (1 - show) * 26; hand.position.copy(hp).addScaledVector(hd, -(1.55 + away)); hand.position.y = away * .55 + (a ? Math.sin(performance.now() / 34) * .03 * p : 0); hand.rotation.set(0, Math.atan2(-hd.z, hd.x) - Math.PI / 2, 0); H.root.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
    if (!H.off) { bendAll(.3); H.root.position.set(0, 0, 0); hand.updateMatrixWorld(true); H.off = hand.worldToLocal(H.B['index-finger-tip'].getWorldPosition(new V3())).negate(); H.off.y += .75; H.root.position.copy(H.off); bendAll(1); grip(); }
    H.root.position.copy(H.off); bendAll(cock);
    return true;
  }
  // bring the thumb round until it holds the cocked finger back
  function grip() {
    const J = ['distal', 'proximal'].map(k => H.B['thumb-phalanx-' + k]).concat(H.B['thumb-metacarpal']), tip = H.B['thumb-tip'], a = new V3(), b = new V3(), c = new V3(), q = new THREE.Quaternion(), pq = new THREE.Quaternion(); hand.updateMatrixWorld(true);
    const goal = H.B['index-finger-tip'].getWorldPosition(new V3()).lerp(H.B['index-finger-phalanx-distal'].getWorldPosition(b), .15).add(new V3(1.1, .2, 0).applyQuaternion(hand.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2))));
    for (let i = 0; i < 24; i++) for (const j of J) { j.getWorldPosition(a); tip.getWorldPosition(b); b.sub(a).normalize(); c.copy(goal).sub(a).normalize(); q.setFromUnitVectors(b, c); q.slerp(new THREE.Quaternion(), .6); j.parent.getWorldQuaternion(pq); j.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); hand.updateMatrixWorld(true); }
  }
  function bendAll(c) {
    const bend = { 'index-finger': [.2 + c * .75, .12 + c * 1.35, .08 + c * .75], 'middle-finger': [.95, 1.2, .7], 'ring-finger': [1.05, 1.25, .7], 'pinky-finger': [1.1, 1.2, .7] };
    for (const f in bend) ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'].forEach((k, i) => { const n = f + '-' + k; H.B[n].quaternion.copy(H.rest[n + '#'] || (H.rest[n + '#'] = H.B[n].quaternion.clone())).multiply(qx.setFromAxisAngle(ax, -bend[f][i])); });
  }
  return api;
}
