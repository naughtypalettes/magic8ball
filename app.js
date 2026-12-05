import * as THREE from './vendor/three.module.min.js';
import * as custom from './customization.js';
import './color.js';
import './halftone-ui.js';

// ---------------------------------------------------------------------------
// Answers: 10 yes, 5 maybe, 5 no (original wording)
// ---------------------------------------------------------------------------
const ANSWERS = [
  'Absolutely', 'The stars agree', 'Go for it', 'Count on it', 'All signs say yes',
  'No doubt about it', 'Yes, clearly', 'Looking bright', 'Trust it', 'Odds are good',
  'Ask me later', 'The fog is thick', 'Too soon to tell', 'Shake again', 'Hmm… unclear',
  'Not a chance', 'Doubt it', 'Better skip it', 'The stars say no', 'Not today',
];

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (id) => document.getElementById(id);
const canvas = $('gl');
const stage = $('stage');
const hint = $('hint');
const live = $('live');
const motionBtn = $('motion');
const soundBtn = $('sound');

// ---------------------------------------------------------------------------
// Renderer, scene, camera
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(1, 1, 1);
const pmrem = new THREE.PMREMGenerator(renderer);
// A simple studio: dark room, one big softbox up and to the right, a dim floor bounce.
// One clean reflection reads much better in halftone than many small ones.
function studio() {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0x2a2a2a, side: THREE.BackSide }),
  ));
  const box = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  box.position.set(5.2, 5.8, 1.6);
  box.lookAt(0, 0, 0);
  env.add(box);
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ color: 0x8a8a8a }));
  fill.position.set(-4, -5, 2);
  fill.lookAt(0, 0, 0);
  env.add(fill);
  return pmrem.fromScene(env, 0.02).texture;
}
scene.environment = studio();
scene.environmentIntensity = 1;

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(4, 4.5, 2.2);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 0.9);
rim.position.set(-3, -2, -1.5);
scene.add(rim);
scene.add(new THREE.AmbientLight(0xffffff, 0.15));

// root: float, shake and drag. ball: the flip between the 8 side and the window side.
const root = new THREE.Group();
const ball = new THREE.Group();
root.add(ball);
scene.add(root);

// ---------------------------------------------------------------------------
// Ball shell with a round window cut out at the back (-Z)
// ---------------------------------------------------------------------------
const WIN = 0.62; // window half-angle in radians
const shellGeo = new THREE.SphereGeometry(1, 128, 96, 0, Math.PI * 2, WIN, Math.PI - WIN);
shellGeo.rotateX(-Math.PI / 2); // +Y pole (the hole) now points at -Z
const shellMat = new THREE.MeshPhysicalMaterial({
  color: 0x5a5a5a, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04,
  side: THREE.DoubleSide,
});
ball.add(new THREE.Mesh(shellGeo, shellMat));

// The white "8" disc on the front (+Z): a spherical cap with planar UVs
const CAP = 0.43;
const capGeo = new THREE.SphereGeometry(1.0015, 96, 24, 0, Math.PI * 2, 0, CAP);
capGeo.rotateX(Math.PI / 2);
{
  const p = capGeo.attributes.position, uv = capGeo.attributes.uv, s = 2 * Math.sin(CAP);
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s + 0.5, p.getY(i) / s + 0.5);
}
const capTex = new THREE.CanvasTexture(document.createElement('canvas'));
capTex.colorSpace = THREE.SRGBColorSpace;
capTex.anisotropy = 4;
const capMat = new THREE.MeshPhysicalMaterial({
  map: capTex, emissiveMap: capTex, emissive: 0xcfcfcf, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06,
});
ball.add(new THREE.Mesh(capGeo, capMat));

function drawEight() {
  const c = capTex.image;
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#000000';
  g.font = '900 330px Archivo, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('8', 256, 274);
  capTex.needsUpdate = true;
}

// Dark liquid that fills the inside
ball.add(new THREE.Mesh(
  new THREE.SphereGeometry(0.975, 64, 48),
  new THREE.MeshStandardMaterial({ color: 0x06070d, roughness: 1, side: THREE.BackSide }),
));

// Window parts, built facing +Z then turned to the back
const win = new THREE.Group();
win.rotation.y = Math.PI;
ball.add(win);
const winR = Math.sin(WIN), winZ = Math.cos(WIN);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(winR, 0.032, 20, 128),
  new THREE.MeshPhysicalMaterial({ color: 0x1c1c1c, metalness: 0.7, roughness: 0.25, clearcoat: 1 }),
);
ring.position.z = winZ;
win.add(ring);

const murkMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.9, depthWrite: false });
const murk = new THREE.Mesh(new THREE.CircleGeometry(winR, 64), murkMat);
murk.position.z = winZ - 0.04;
win.add(murk);

const glass = new THREE.Mesh(
  new THREE.CircleGeometry(winR * 0.99, 64),
  new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.03, clearcoat: 1, depthWrite: false,
  }),
);
glass.position.z = winZ - 0.02;
win.add(glass);

// ---------------------------------------------------------------------------
// The 20-sided die, rotated so face 0 looks at +Z with one corner pointing down
// ---------------------------------------------------------------------------
const DIE_R = 0.74;
const dieGeo = new THREE.IcosahedronGeometry(DIE_R, 0);
{
  const p = dieGeo.attributes.position;
  const a = new THREE.Vector3().fromBufferAttribute(p, 0);
  const b = new THREE.Vector3().fromBufferAttribute(p, 1);
  const c = new THREE.Vector3().fromBufferAttribute(p, 2);
  const n = a.clone().add(b).add(c).normalize();
  const q1 = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 0, 1));
  const a1 = a.clone().applyQuaternion(q1);
  const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2 - Math.atan2(a1.y, a1.x));
  dieGeo.applyQuaternion(new THREE.Quaternion().multiplyQuaternions(q2, q1));
  dieGeo.computeVertexNormals();
}
const dieMat = new THREE.MeshStandardMaterial({
  color: 0x39415e, roughness: 0.55, metalness: 0, flatShading: true, transparent: true, opacity: 0,
});
const die = new THREE.Group();
die.add(new THREE.Mesh(dieGeo, dieMat));

// Text plane on the front face
const dp = dieGeo.attributes.position;
const faceZ = dp.getZ(0);
const faceR = Math.hypot(dp.getX(0), dp.getY(0));
const triGeo = new THREE.BufferGeometry();
{
  const pos = [], uv = [];
  for (let i = 0; i < 3; i++) {
    const x = dp.getX(i), y = dp.getY(i);
    pos.push(x, y, faceZ + 0.003);
    uv.push(x / (2 * faceR) + 0.5, y / (2 * faceR) + 0.5);
  }
  triGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  triGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}
const textCanvas = document.createElement('canvas');
textCanvas.width = textCanvas.height = 1024;
const textTex = new THREE.CanvasTexture(textCanvas);
textTex.colorSpace = THREE.SRGBColorSpace;
textTex.anisotropy = 4;
const textMat = new THREE.MeshBasicMaterial({ map: textTex, transparent: true, opacity: 0, depthWrite: false });
die.add(new THREE.Mesh(triGeo, textMat));
win.add(die);

const DIE_UP = winZ - 0.075 - faceZ; // resting depth, just behind the glass
const DIE_DOWN = -0.12;

// Lay the answer out inside a downward-pointing triangle
function drawAnswer(text) {
  const g = textCanvas.getContext('2d');
  const S = 1024, top = S / 4, cy = S / 2 - 30;
  const halfW = (S / 2) * Math.sin(Math.PI / 3);
  const widthAt = (y) => 2 * halfW * (S - y) / (S - top) * 0.78;
  const words = text.toUpperCase().split(/\s+/);
  let layout = null;
  for (let size = 190; size >= 60 && !layout; size -= 6) {
    g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    const lh = size * 0.92;
    for (let n = 1; n <= 4 && !layout; n++) {
      const y0 = cy - (n * lh) / 2;
      if (y0 < top + size * 0.12) break;
      const lines = [];
      let w = 0, ok = true;
      for (let i = 0; i < n && w < words.length; i++) {
        const max = widthAt(y0 + (i + 1) * lh);
        let line = words[w];
        if (g.measureText(line).width > max) { ok = false; break; }
        w++;
        while (w < words.length && g.measureText(line + ' ' + words[w]).width <= max) line += ' ' + words[w++];
        lines.push(line);
      }
      if (ok && w === words.length) layout = { size, lh, lines, y0: cy - (lines.length * lh) / 2 };
    }
  }
  g.clearRect(0, 0, S, S);
  // raised triangle edge, like a moulded die face
  const inset = 0.9;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.beginPath();
  [-90, 30, 150].forEach((deg, i) => {
    const r = (S / 2) * inset, a = (deg * Math.PI) / 180;
    const x = S / 2 + r * Math.cos(a), y = S / 2 - r * Math.sin(a);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.closePath();
  g.stroke();
  if (!layout) { textTex.needsUpdate = true; return; }
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  layout.lines.forEach((l, i) => g.fillText(l, S / 2, layout.y0 + (i + 0.5) * layout.lh));
  textTex.needsUpdate = true;
}

// Soft shadow on the "paper" below the ball
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const shadow = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 2.4),
  new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = -1.32;
shadow.scale.set(1, 0.55, 1);
scene.add(shadow);

// ---------------------------------------------------------------------------
// Halftone print pass
// ---------------------------------------------------------------------------
const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
const halftone = new THREE.ShaderMaterial({
  uniforms: {
    tScene: { value: rt.texture },
    res: { value: new THREE.Vector2(1, 1) },
    cell: { value: 8 },
    angle: { value: Math.PI / 4 },
    paper: { value: new THREE.Vector3(1, 1, 1) },
    ink: { value: new THREE.Vector3(0, 0, 0) },
    shape: { value: 0 },     // 0 dots, 1 lines, 2 squares, 3 diamonds, 4 cross-hatch
    contrast: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tScene; uniform vec2 res; uniform float cell; uniform float angle; uniform vec3 paper; uniform vec3 ink;
    uniform float shape; uniform float contrast;
    varying vec2 vUv;
    vec3 inkOf(vec2 uv) { return pow(clamp(texture2D(tScene, uv).rgb, 0.0, 1.0), vec3(1.0 / 2.2)); }
    // Key (black) plate tone: the pixel's value, so a grey scene prints exactly as luminance
    // and a coloured surface is shaded by its own darkness, leaving the hue to the spot plate.
    // On coloured surfaces the key plate is lifted, so the hue reads instead of drowning in black dots.
    float lum(vec2 uv) {
      vec3 c = inkOf(uv);
      float v = max(c.r, max(c.g, c.b)), chroma = v - min(c.r, min(c.g, c.b));
      float sat = (chroma / max(v, 1e-4)) * smoothstep(0.05, 0.14, chroma);
      float l = mix(v, pow(v, 0.5), sat);
      return clamp((l - 0.5) * contrast + 0.5, 0.0, 1.0);
    }
    // Spot (colour) plate: ink = the hue at full value, coverage = saturation.
    // Near-grey pixels get no spot ink, so the default black ball is untouched.
    vec4 spotOf(vec2 uv) {
      vec3 c = inkOf(uv);
      float v = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      float chroma = v - lo;
      float s = (chroma / max(v, 1e-4)) * smoothstep(0.05, 0.14, chroma);
      return vec4(c / max(v, 1e-4), s);
    }
    vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
    void main() {
      vec2 px = vUv * res;
      float aa = 0.9 / cell;

      // key plate
      vec2 p = rot(px, angle);
      vec2 cc = (floor(p / cell) + 0.5) * cell;
      // lines run along the screen angle, so sample tone along the line rather than per cell
      if (shape > 0.5 && shape < 1.5) cc.x = p.x;
      vec2 cpx = rot(cc, -angle);
      float l = lum(clamp(cpx / res, 0.0, 1.0));
      vec2 q = abs(p - cc) / cell;   // 0..0.5 inside the cell
      float k = 1.0 - l;             // ink coverage wanted
      float d, r;
      if (shape < 0.5)      { d = length(q);     r = sqrt(k) * 0.74; }           // round dots
      else if (shape < 1.5) { d = q.y;           r = k * 0.52; }                 // lines
      else if (shape < 2.5) { d = max(q.x, q.y); r = sqrt(k) * 0.52; }           // squares
      else if (shape < 3.5) { d = q.x + q.y;     r = sqrt(k) * 0.74; }           // diamonds
      else                  { d = min(q.x, q.y); r = (1.0 - sqrt(l)) * 0.52; }   // cross-hatch
      float amt = 1.0 - smoothstep(r - aa, r + aa, d);
      float L = lum(vUv);
      // where a hard edge crosses the cell (lettering, the 8, glints) print it sharp instead of as dots
      float edge = smoothstep(0.22, 0.42, abs(L - l));
      amt = mix(amt, 1.0 - smoothstep(0.45, 0.55, L), edge);
      amt = mix(amt, 1.0, smoothstep(0.1, 0.03, L));
      amt = mix(amt, 0.0, smoothstep(0.86, 0.96, L));

      // spot plate on its own screen angle, 30 degrees off the key plate
      float sAng = angle - 0.5236;
      vec2 sp = rot(px, sAng);
      vec2 sc = (floor(sp / cell) + 0.5) * cell;
      vec4 spot = spotOf(clamp(rot(sc, -sAng) / res, 0.0, 1.0));
      float sr = sqrt(spot.a) * 0.78;
      float sAmt = (1.0 - smoothstep(sr - aa, sr + aa, length(sp - sc) / cell)) * step(0.02, spot.a);
      vec4 here = spotOf(vUv);
      sAmt = mix(sAmt, step(0.5, here.a), smoothstep(0.3, 0.5, abs(here.a - spot.a)));

      vec3 col = mix(paper, ink, amt) * mix(vec3(1.0), spot.rgb, sAmt);
      gl_FragColor = vec4(col, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});
const post = new THREE.Scene();
post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), halftone));
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// ---------------------------------------------------------------------------
// Customisation (see customization.js)
// ---------------------------------------------------------------------------
let baseCell = 8;
// While the Customize sheet is open (body.customizing), the camera frames the ball smaller and higher,
// above the sheet, so every change previews live. Dots shrink with it to keep the same look.
const lift = { t: 0, scale: 1 };
function updateLift() {
  const target = document.body.classList.contains('customizing') ? 1 : 0;
  const w = stage.clientWidth, h = stage.clientHeight;
  if (lift.t === target && lift.w === w && lift.h === h) return;
  lift.w = w; lift.h = h;
  lift.t = reduceMotion ? target : lift.t + (target - lift.t) * 0.18;
  if (Math.abs(target - lift.t) < 0.002) lift.t = target;
  const k = ease.inOut(lift.t);
  lift.scale = 1 - 0.4 * k;
  camera.zoom = lift.scale;
  if (k === 0) camera.clearViewOffset();
  else camera.setViewOffset(w, h, 0, h * 0.2 * k, w, h);
  camera.updateProjectionMatrix();
  applyCustom();
}
const hexToVec = (hex, v) => { const c = new THREE.Color(hex).getRGB({}, THREE.SRGBColorSpace); return v.set(c.r, c.g, c.b); };
function applyCustom() {
  const c = custom.get();
  const h = { ...custom.defaults.halftone, ...(c.halftone || {}) };
  shellMat.color.set(c.color || custom.defaults.color);
  halftone.uniforms.cell.value = baseCell * (h.cellScale || 1) * lift.scale;
  halftone.uniforms.angle.value = THREE.MathUtils.degToRad(h.angle ?? 45);
  hexToVec(h.ink, halftone.uniforms.ink.value);
  hexToVec(h.paper, halftone.uniforms.paper.value);
  halftone.uniforms.shape.value = Math.max(0, custom.HALFTONE_STYLES.indexOf(h.style));
  halftone.uniforms.contrast.value = h.contrast ?? 1;
  // the page chrome prints in the same ink on the same paper as the ball
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--ink', h.ink);
  rootStyle.setProperty('--paper', h.paper);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', h.paper);
}
custom.onChange(applyCustom);

// ---------------------------------------------------------------------------
// Sizing
// ---------------------------------------------------------------------------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  const pr = renderer.getPixelRatio();
  rt.setSize(Math.round(w * pr), Math.round(h * pr));
  halftone.uniforms.res.value.set(Math.round(w * pr), Math.round(h * pr));
  camera.aspect = w / h;
  const half = THREE.MathUtils.degToRad(camera.fov / 2);
  const fit = Math.min(half, Math.atan(Math.tan(half) * camera.aspect));
  const pad = camera.aspect < 0.8 ? 1.22 : 1.95;
  const dist = (1 / Math.sin(fit)) * pad;
  camera.position.set(0, 0.15, dist);
  camera.lookAt(0, -0.12, 0);
  camera.updateProjectionMatrix();
  // dot size follows the ball's on-screen size, like a printed cut-out
  const ballPx = (h / (2 * Math.tan(half) * dist)) * 2;
  baseCell = THREE.MathUtils.clamp(ballPx / 70, 3.5, 7.5) * pr;
  applyCustom();
}
new ResizeObserver(resize).observe(stage);

// ---------------------------------------------------------------------------
// Sound and haptics
// ---------------------------------------------------------------------------
let audio = null;
const SPEAKER = '<path fill="currentColor" d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/>';
const SOUND_ON_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${SPEAKER}<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${SPEAKER}<path d="m15.5 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
let soundOn = true;
try { soundOn = localStorage.getItem('ask8-sound') !== 'off'; } catch {}
function setSound(on) {
  soundOn = on;
  // icon button: the name stays "Sound", aria-pressed carries on/off for screen readers
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.title = on ? 'Sound on' : 'Sound off';
  soundBtn.innerHTML = on ? SOUND_ON_SVG : SOUND_OFF_SVG;
  try { localStorage.setItem('ask8-sound', on ? 'on' : 'off'); } catch {}
}
setSound(soundOn);
soundBtn.addEventListener('click', () => setSound(!soundOn));

function unlockAudio() {
  if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
}
function slosh() {
  if (!soundOn || !audio) return;
  const t = audio.currentTime, len = 0.7;
  const buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = audio.createBufferSource();
  src.buffer = buf;
  const bp = audio.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 3;
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.linearRampToValueAtTime(900, t + 0.2);
  bp.frequency.linearRampToValueAtTime(250, t + len);
  const gn = audio.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(gn).connect(audio.destination);
  src.start(t);
}
function chime() {
  if (!soundOn || !audio) return;
  const t = audio.currentTime;
  [392, 587.33].forEach((f, i) => {
    const o = audio.createOscillator();
    const gn = audio.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const s = t + i * 0.12;
    gn.gain.setValueAtTime(0.0001, s);
    gn.gain.exponentialRampToValueAtTime(0.16, s + 0.08);
    gn.gain.exponentialRampToValueAtTime(0.0001, s + 1.1);
    o.connect(gn).connect(audio.destination);
    o.start(s);
    o.stop(s + 1.2);
  });
}
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };

// ---------------------------------------------------------------------------
// Ask: shake -> die sinks -> ball turns to the window -> die rises with answer
// ---------------------------------------------------------------------------
const SHAKE_MS = reduceMotion ? 250 : 700;
const RISE_MS = reduceMotion ? 500 : 1900;
const RETURN_MS = 900;
const IDLE_RETURN_MS = 15000;

const st = {
  phase: 'idle', t0: 0, dieP: 0, dieFrom: 0, flipFrom: 0, last: -1, shownAt: 0,
  fromQ: new THREE.Quaternion(),
};
const ease = {
  out: (k) => 1 - (1 - k) ** 3,
  inOut: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const tmpQ = new THREE.Quaternion();
const ID_Q = new THREE.Quaternion();

function ask(via = 'tap') {
  if (st.phase === 'shake' || st.phase === 'rise' || st.hold) return;
  unlockAudio();
  slosh();
  buzz([25, 40, 25]);
  st.phase = 'shake';
  st.t0 = performance.now();
  st.dieFrom = st.dieP;
  st.via = via;
  live.textContent = '';
}

function pickAnswer() {
  let i;
  do { i = Math.floor(Math.random() * ANSWERS.length); } while (i === st.last);
  st.last = i;
  return ANSWERS[i];
}

function update(now) {
  const t = now - st.t0;
  root.position.set(0, reduceMotion ? 0 : Math.sin(now * 0.0012) * 0.035, 0);
  let shakeX = 0, shakeZ = 0;

  if (st.phase === 'shake') {
    const k = clamp01(t / SHAKE_MS);
    const env = Math.sin(Math.PI * k);
    if (!reduceMotion) {
      shakeX = Math.sin(t * 0.065) * 0.09 * env;
      shakeZ = Math.sin(t * 0.05 + 1) * 0.14 * env;
    }
    st.dieP = st.dieFrom * (1 - ease.out(k));
    if (k >= 1) {
      const answer = pickAnswer();
      drawAnswer(answer);
      st.answer = answer;
      st.phase = 'rise';
      st.t0 = now;
      st.flipFrom = ball.rotation.y;
      st.fromQ.setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28));
    }
  } else if (st.phase === 'rise') {
    const k = clamp01(t / RISE_MS);
    ball.rotation.y = THREE.MathUtils.lerp(st.flipFrom, Math.PI, ease.inOut(clamp01(k * 1.7)));
    st.dieP = ease.out(clamp01((k - 0.12) / 0.88));
    if (k >= 1) {
      st.phase = 'idle';
      st.shownAt = now;
      chime();
      buzz(15);
      live.textContent = st.answer;
      // Other features (e.g. collector rewards) listen for this
      window.dispatchEvent(new CustomEvent('m8b:ask', { detail: { via: st.via, answer: st.answer } }));
    }
  } else if (st.phase === 'return') {
    const k = clamp01(t / RETURN_MS);
    ball.rotation.y = THREE.MathUtils.lerp(st.flipFrom, 0, ease.inOut(k));
    if (k >= 1) st.phase = 'idle';
  } else if (st.shownAt && ball.rotation.y > 3 && now - st.shownAt > IDLE_RETURN_MS && !drag.on && !st.hold) {
    st.phase = 'return';
    st.t0 = now;
    st.flipFrom = ball.rotation.y;
  }

  // die depth, spin and opacity
  const p = st.dieP;
  const bob = st.phase === 'idle' && !reduceMotion ? Math.sin(now * 0.0016) * 0.01 : 0;
  die.position.z = THREE.MathUtils.lerp(DIE_DOWN, DIE_UP, p) + bob;
  tmpQ.copy(st.fromQ).slerp(ID_Q, p);
  die.quaternion.copy(tmpQ);
  if (st.phase === 'idle' && !reduceMotion) die.rotation.z += Math.sin(now * 0.0011) * 0.03;
  dieMat.opacity = p ** 0.6;
  textMat.opacity = clamp01((p - 0.35) / 0.65);
  murkMat.opacity = 0.92 * (1 - p);

  // drag tilt springs back when released
  if (!drag.on) {
    drag.yaw *= 0.9;
    drag.pitch *= 0.9;
  }
  root.rotation.set(drag.pitch + shakeX, drag.yaw, shakeZ);
  root.position.x = shakeX * 0.6;
  shadow.scale.set(1 - root.position.y * 0.6, 0.55 - root.position.y * 0.3, 1);
}

// ---------------------------------------------------------------------------
// Input: tap to ask, drag to turn, keyboard, shake
// ---------------------------------------------------------------------------
const drag = { on: false, moved: false, x: 0, y: 0, yaw: 0, pitch: 0, id: null };
stage.addEventListener('pointerdown', (e) => {
  drag.on = true; drag.moved = false; drag.x = e.clientX; drag.y = e.clientY; drag.id = e.pointerId;
  try { stage.setPointerCapture(e.pointerId); } catch {}
});
stage.addEventListener('pointermove', (e) => {
  if (!drag.on || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 10) drag.moved = true;
  if (drag.moved) {
    drag.yaw = THREE.MathUtils.clamp(dx * 0.01, -1.2, 1.2);
    drag.pitch = THREE.MathUtils.clamp(dy * 0.008, -0.7, 0.7);
  }
});
const endDrag = (e, cancelled) => {
  if (!drag.on || e.pointerId !== drag.id) return;
  drag.on = false;
  if (!drag.moved && !cancelled) {
    requestMotion();
    ask('tap');
  }
};
stage.addEventListener('pointerup', (e) => endDrag(e, false));
stage.addEventListener('pointercancel', (e) => endDrag(e, true));
// Keyboard (Enter / Space) arrives as a click with detail 0
stage.addEventListener('click', (e) => { if (e.detail === 0) ask(); });
addEventListener('keydown', (e) => {
  if (e.target === document.body && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); ask(); }
});

// Shake detection
const shake = { hits: 0, last: 0, listening: false };
function onMotion(e) {
  let m;
  const a = e.acceleration;
  if (a && a.x != null) m = Math.hypot(a.x, a.y, a.z);
  else {
    const g = e.accelerationIncludingGravity;
    if (!g || g.x == null) return;
    m = Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81);
  }
  if (m < 12) return;
  const now = performance.now();
  if (now - shake.last < 90) return;
  shake.hits = now - shake.last < 650 ? shake.hits + 1 : 1;
  shake.last = now;
  if (shake.hits >= 3) {
    shake.hits = 0;
    ask('shake');
  }
}
function listenMotion() {
  if (shake.listening) return;
  shake.listening = true;
  addEventListener('devicemotion', onMotion);
  motionBtn.hidden = true;
  hint.textContent = 'Think of a yes-or-no question, then shake your phone or tap the ball.';
}
const needsPermission = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
const touchDevice = matchMedia('(pointer: coarse)').matches;
let asked = false;
function requestMotion() {
  if (!touchDevice || !needsPermission || shake.listening || asked) return;
  asked = true;
  DeviceMotionEvent.requestPermission()
    .then((r) => { if (r === 'granted') listenMotion(); else motionBtn.hidden = true; })
    .catch(() => { motionBtn.hidden = true; });
}
if (!touchDevice) {
  hint.textContent = 'Think of a yes-or-no question, then click the ball or press Space.';
} else if (needsPermission) {
  motionBtn.hidden = false;
  motionBtn.addEventListener('click', () => { asked = false; requestMotion(); });
} else if (typeof DeviceMotionEvent !== 'undefined') {
  listenMotion();
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
function frame(now) {
  update(now);
  updateLift();
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(post, postCam);
  requestAnimationFrame(frame);
}

const fontsReady = Promise.race([
  Promise.all([
    document.fonts.load('900 330px Archivo'),
    document.fonts.load('700 100px "Barlow Condensed"'),
  ]),
  new Promise((r) => setTimeout(r, 2500)),
]).catch(() => {});

fontsReady.then(() => {
  drawEight();
  drawAnswer('Ask away');
  resize();
  $('loading').hidden = true;
  requestAnimationFrame(frame);
});

// Hooks for tests and for features that build on the ball (stickers, colours...).
// `ball` turns between the 8 side (+Z) and the window side (-Z); add decals to `ball`.
// Set `state.hold = true` to pause asking and the auto-turn back (e.g. while editing stickers).
export { THREE, scene, camera, post, root, ball, shellMat, capMat, halftone, ask, custom, st as state, CAP, WIN };
window.ask8 = { THREE, scene, camera, post, root, ball, shellMat, capMat, halftone, ask, custom, state: st };
