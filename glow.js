// Glow around the ball, printed as a second "spot colour" ink on top of the halftone.
// Settings live in customization.js under the `glow` key (null = off).
//
// It costs one extra full-screen quad and no extra scene render: the ball is a sphere,
// so its outline on screen is a circle we can work out from the camera each frame.
import { THREE, root, halftone, post, camera, custom } from './app.js';

export const STYLES = ['off', 'halo', 'rim', 'neon'];
export const SWATCHES = ['#ff2e88', '#ff5a1f', '#ffc400', '#2bd96b', '#00b8ff', '#7a4dff'];
export const glowDefaults = {
  style: 'halo',     // 'off' | 'halo' (soft aura) | 'rim' (tight edge light) | 'neon' (both, punchy)
  color: '#ff2e88',
  intensity: 0.7,    // 0..1
  size: 0.5,         // 0..1, how far the light spreads
  finish: 'dots',    // 'dots' (printed spot colour) | 'smooth'
  pulse: false,      // slow breathing
};

/** The saved glow merged over the defaults. Saved `null` means the person never touched it: off. */
export function readGlow() {
  const g = custom.get().glow;
  if (!g) return { ...glowDefaults, style: 'off' };
  return { ...glowDefaults, ...g, style: STYLES.includes(g.style) ? g.style : glowDefaults.style };
}
export function setGlow(patch) {
  custom.set('glow', { ...readGlow(), ...patch });
}

const STYLE_ID = { off: 0, halo: 1, rim: 2, neon: 3 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const mat = new THREE.ShaderMaterial({
  uniforms: {
    res: { value: new THREE.Vector2(1, 1) },
    center: { value: new THREE.Vector2() },
    radius: { value: 100 },
    color: { value: new THREE.Vector3(1, 0.2, 0.5) },
    intensity: { value: 0.7 },
    size: { value: 0.5 },
    style: { value: 1 },
    dots: { value: 1 },
    cell: { value: 8 },
    angle: { value: THREE.MathUtils.degToRad(15) },
  },
  vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform vec2 res; uniform vec2 center; uniform float radius; uniform vec3 color;
    uniform float intensity; uniform float size; uniform float style; uniform float dots;
    uniform float cell; uniform float angle;

    float glowAt(vec2 px) {
      float d = length(px - center) / radius;         // 1.0 on the outline
      float out_ = max(d - 1.0, 0.0);
      float spread = mix(0.08, 0.5, size);
      float halo = exp(-out_ / (spread * 0.5)) * step(1.0, d)
                 + smoothstep(0.9, 1.0, d) * step(d, 1.0) * 0.3;   // a little light wraps onto the ball
      float w = mix(0.025, 0.09, size);
      float rim = exp(-abs(d - 1.0) / w);
      float g = style < 1.5 ? halo
              : style < 2.5 ? rim
              : max(rim * 1.15, halo * 0.9);
      return g * intensity;
    }

    void main() {
      vec2 px = gl_FragCoord.xy;
      float amt;
      if (dots > 0.5) {
        // own screen angle (15deg) so it reads as a second ink, not a tint of the black
        float ca = cos(angle), sa = sin(angle);
        vec2 p = vec2(ca * px.x - sa * px.y, sa * px.x + ca * px.y);
        vec2 cc = (floor(p / cell) + 0.5) * cell;
        vec2 cpx = vec2(ca * cc.x + sa * cc.y, -sa * cc.x + ca * cc.y);
        float g = clamp(glowAt(cpx), 0.0, 1.0);
        float r = sqrt(g) * 0.72;
        float aa = 0.9 / cell;
        // tiny dots fade out rather than stop at a hard edge
        amt = (1.0 - smoothstep(r - aa, r + aa, length(p - cc) / cell)) * smoothstep(0.0, 0.12, g);
      } else {
        amt = clamp(glowAt(px), 0.0, 1.0);
      }
      if (amt < 0.004) discard;
      gl_FragColor = vec4(color, amt);
    }`,
  transparent: true,
  depthTest: false,
  depthWrite: false,
});

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
quad.frustumCulled = false;
quad.renderOrder = 10; // after the halftone quad
post.add(quad);

// --- live state -------------------------------------------------------------
let cfg = readGlow();
let flare = 0;        // brief extra light when an answer appears
let charging = 0;     // builds while the ball is shaken
const tmpC = new THREE.Vector3();
const tmpE = new THREE.Vector3();
const camRight = new THREE.Vector3();

function apply() {
  cfg = readGlow();
  const c = new THREE.Color(cfg.color).getRGB({}, THREE.SRGBColorSpace);
  mat.uniforms.color.value.set(c.r, c.g, c.b);
  mat.uniforms.size.value = cfg.size;
  mat.uniforms.style.value = STYLE_ID[cfg.style] ?? 1;
  mat.uniforms.dots.value = cfg.finish === 'smooth' ? 0 : 1;
}
custom.onChange((_, key) => { if (key === 'glow') apply(); });
apply();

addEventListener('m8b:ask', () => { flare = 1; });

let last = performance.now();
// Runs on the post scene (not the quad), so it still runs while the quad is hidden.
const prevBefore = post.onBeforeRender;
post.onBeforeRender = (...args) => {
  prevBefore.apply(post, args);
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  const phase = window.ask8?.state?.phase;
  charging = THREE.MathUtils.damp(charging, phase === 'shake' || phase === 'rise' ? 1 : 0, 4, dt);
  flare = Math.max(0, flare - dt * 1.4);

  if (cfg.style === 'off') { quad.visible = false; return; }
  quad.visible = true;

  const pulse = cfg.pulse && !reduceMotion ? 0.78 + 0.22 * Math.sin(now * 0.0028) : 1;
  mat.uniforms.intensity.value = THREE.MathUtils.clamp(
    (0.25 + cfg.intensity * 1.05) * pulse + charging * 0.18 + flare * 0.45, 0, 1.6,
  );

  // Ball outline on screen: project its centre, and a point that lands on the silhouette.
  const res = halftone.uniforms.res.value;
  mat.uniforms.res.value.copy(res);
  mat.uniforms.cell.value = halftone.uniforms.cell.value;
  root.getWorldPosition(tmpC);
  const dist = tmpC.distanceTo(camera.position);
  const r = 1; // ball radius
  const reach = (r * dist) / Math.sqrt(Math.max(dist * dist - r * r, 1e-4));
  camRight.setFromMatrixColumn(camera.matrixWorld, 0);
  tmpE.copy(tmpC).addScaledVector(camRight, reach).project(camera);
  tmpC.project(camera);
  const cx = (tmpC.x * 0.5 + 0.5) * res.x, cy = (tmpC.y * 0.5 + 0.5) * res.y;
  const ex = (tmpE.x * 0.5 + 0.5) * res.x, ey = (tmpE.y * 0.5 + 0.5) * res.y;
  mat.uniforms.center.value.set(cx, cy);
  mat.uniforms.radius.value = Math.hypot(ex - cx, ey - cy) * 1.005;
};

export { mat as glowMaterial };
