import * as THREE from '../vendor/three.module.min.js';
import { stickerCanvas } from './art.js';

// Stickers live as children of the ball mesh, in its local space, so they follow
// every shake, spin and wobble the app applies to the ball.
//
// Each sticker is a small grid bent onto the sphere: a flat square in the tangent
// plane at `dir`, with every vertex pushed out to the sphere's surface.

const SEGMENTS = 12;
const LIFT = 1.004; // just above the surface
const STACK_STEP = 0.0007; // later stickers sit a hair higher, so overlaps never flicker

export const MIN_SIZE = 0.18;
export const MAX_SIZE = 0.8;
export const DEFAULT_SIZE = 0.48;

let uid = 0;
const newId = () => `s${Date.now().toString(36)}${(uid++).toString(36)}`;

function tangentBasis(n, rot) {
  const up = Math.abs(n.y) < 0.99 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t = new THREE.Vector3().crossVectors(up, n).normalize();
  const b = new THREE.Vector3().crossVectors(n, t).normalize();
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const t2 = t.clone().multiplyScalar(c).addScaledVector(b, s);
  const b2 = b.clone().multiplyScalar(c).addScaledVector(t, -s);
  return { t: t2, b: b2 };
}

function buildGeometry(radius, sticker, stackIndex) {
  const n = new THREE.Vector3().fromArray(sticker.dir).normalize();
  const side = sticker.size * radius;
  const geo = new THREE.PlaneGeometry(side, side, SEGMENTS, SEGMENTS);
  const { t, b } = tangentBasis(n, sticker.rot);
  const r = radius * (LIFT + stackIndex * STACK_STEP);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    p.copy(n).multiplyScalar(radius).addScaledVector(t, x).addScaledVector(b, y);
    p.normalize().multiplyScalar(r);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const textureCache = new Map();
function stickerTexture(type) {
  if (textureCache.has(type)) return textureCache.get(type);
  const canvas = stickerCanvas(type);
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(type, tex);
  return tex;
}

let selectionTexture = null;
function getSelectionTexture() {
  if (selectionTexture) return selectionTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.setLineDash([22, 14]);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 240, 36);
  ctx.stroke();
  selectionTexture = new THREE.CanvasTexture(c);
  selectionTexture.colorSpace = THREE.SRGBColorSpace;
  return selectionTexture;
}

/**
 * Push a sticker's center out of the keep-out zones (the 8 disc, the answer window),
 * far enough that its whole footprint stays clear. Returns a new unit vector.
 */
export function clampDir(dir, size, keepOut) {
  const d = new THREE.Vector3().fromArray(dir).normalize();
  // Half the diagonal of the sticker, as an angle on a unit sphere, plus a small gap.
  const reach = size * 0.62 + 0.04;
  for (let pass = 0; pass < 3; pass++) {
    for (const zone of keepOut) {
      const z = new THREE.Vector3().fromArray(zone.dir).normalize();
      const min = zone.angle + reach;
      const a = d.angleTo(z);
      if (a >= min) continue;
      // Rotate d away from z along the great circle through both.
      let axis = new THREE.Vector3().crossVectors(z, d);
      if (axis.lengthSq() < 1e-8) axis = new THREE.Vector3(0, 1, 0).cross(z);
      if (axis.lengthSq() < 1e-8) axis = new THREE.Vector3(1, 0, 0);
      axis.normalize();
      d.copy(z).applyAxisAngle(axis, min);
    }
  }
  return d.toArray();
}

/**
 * @param {object} opts
 * @param {THREE.Object3D} opts.ball  The ball (a sphere centred on its local origin). Stickers become its children.
 * @param {number} [opts.radius=1]    Ball radius in its local space.
 * @param {{dir:number[], angle:number}[]} [opts.keepOut] Caps of the sphere no sticker may cover.
 * @param {THREE.Camera} opts.camera
 * @param {HTMLElement} opts.domElement The canvas, for pointer-to-ray conversion.
 * @param {(stickers: object[]) => void} [opts.onChange] Called after every committed edit.
 */
export function createStickerLayer({ ball, radius = 1, keepOut = [], camera, domElement, onChange = () => {} }) {
  const fit = (dir, size) => clampDir(dir, size, keepOut);
  const group = new THREE.Group();
  group.name = 'stickers';
  ball.add(group);

  /** @type {{id:string,type:string,dir:number[],rot:number,size:number}[]} */
  let stickers = [];
  const meshes = new Map();
  let selectedId = null;

  const selection = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ map: getSelectionTexture(), transparent: true, depthWrite: false })
  );
  selection.visible = false;
  selection.renderOrder = 10000;
  group.add(selection);

  function rebuild(sticker) {
    const index = stickers.indexOf(sticker);
    let mesh = meshes.get(sticker.id);
    if (!mesh) {
      mesh = new THREE.Mesh(
        undefined,
        new THREE.MeshStandardMaterial({
          map: stickerTexture(sticker.type),
          roughness: 0.45,
          metalness: 0,
          envMapIntensity: 0.6,
          emissive: 0xffffff,
          emissiveMap: stickerTexture(sticker.type),
          emissiveIntensity: 0.35,
          transparent: true,
          alphaTest: 0.02,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      mesh.userData.stickerId = sticker.id;
      meshes.set(sticker.id, mesh);
      group.add(mesh);
    } else {
      mesh.geometry.dispose();
    }
    mesh.geometry = buildGeometry(radius, sticker, index);
    mesh.renderOrder = 1 + index;
    if (sticker.id === selectedId) refreshSelection();
  }

  function refreshSelection() {
    const s = stickers.find((x) => x.id === selectedId);
    if (!s) {
      selection.visible = false;
      return;
    }
    selection.geometry.dispose();
    selection.geometry = buildGeometry(
      radius,
      { ...s, size: s.size * 1.18 },
      stickers.length + 1
    );
    selection.visible = true;
  }

  function emit() {
    onChange(stickers.map((s) => ({ ...s, dir: [...s.dir] })));
  }

  function removeMesh(id) {
    const mesh = meshes.get(id);
    if (!mesh) return;
    group.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    meshes.delete(id);
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function setRay(clientX, clientY) {
    const rect = domElement.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }

  const api = {
    group,
    radius,
    fit,

    list: () => stickers.map((s) => ({ ...s, dir: [...s.dir] })),

    /** Replace everything, e.g. from saved settings. Ignores unknown sticker types. */
    load(saved = []) {
      for (const id of [...meshes.keys()]) removeMesh(id);
      stickers = (Array.isArray(saved) ? saved : [])
        .filter((s) => s && stickerCanvas(s.type) && Array.isArray(s.dir) && s.dir.length === 3)
        .map((s) => ({
          id: typeof s.id === 'string' ? s.id : newId(),
          type: s.type,
          rot: Number(s.rot) || 0,
          size: THREE.MathUtils.clamp(Number(s.size) || DEFAULT_SIZE, MIN_SIZE, MAX_SIZE),
          dir: s.dir.map(Number),
        }))
        .map((s) => ({ ...s, dir: fit(s.dir, s.size) }));
      stickers.forEach(rebuild);
      api.select(null);
    },

    add(type, dir, { rot = 0, size = DEFAULT_SIZE } = {}) {
      if (!stickerCanvas(type)) return null;
      const s = { id: newId(), type, dir: fit(dir, size), rot, size };
      stickers.push(s);
      rebuild(s);
      api.select(s.id);
      emit();
      return s.id;
    },

    update(id, patch, { silent = false } = {}) {
      const s = stickers.find((x) => x.id === id);
      if (!s) return;
      if (patch.dir) s.dir = [...patch.dir];
      if (patch.rot !== undefined) s.rot = Math.atan2(Math.sin(patch.rot), Math.cos(patch.rot));
      if (patch.size !== undefined) s.size = THREE.MathUtils.clamp(patch.size, MIN_SIZE, MAX_SIZE);
      s.dir = fit(s.dir, s.size);
      rebuild(s);
      if (!silent) emit();
    },

    /** Move a sticker to the top of the stack. */
    bringToFront(id) {
      const i = stickers.findIndex((x) => x.id === id);
      if (i < 0 || i === stickers.length - 1) return;
      const [s] = stickers.splice(i, 1);
      stickers.push(s);
      stickers.forEach(rebuild);
      emit();
    },

    remove(id) {
      stickers = stickers.filter((s) => s.id !== id);
      removeMesh(id);
      stickers.forEach(rebuild);
      if (selectedId === id) api.select(null);
      emit();
    },

    clear() {
      for (const id of [...meshes.keys()]) removeMesh(id);
      stickers = [];
      api.select(null);
      emit();
    },

    select(id) {
      selectedId = id && stickers.some((s) => s.id === id) ? id : null;
      refreshSelection();
    },

    get selected() {
      const s = stickers.find((x) => x.id === selectedId);
      return s ? { ...s, dir: [...s.dir] } : null;
    },

    setSelectionVisible(v) {
      selection.visible = v && !!selectedId;
    },

    /**
     * What is under a screen point: the top sticker, the bare ball, or nothing.
     * `dir` is the unit direction from the ball's center in its local space.
     */
    pick(clientX, clientY) {
      setRay(clientX, clientY);
      ball.updateMatrixWorld(true);
      const dirFrom = (point) => ball.worldToLocal(point.clone()).normalize().toArray();
      // The ball is a sphere: intersect it exactly rather than against its (holed) shell mesh.
      const center = ball.getWorldPosition(new THREE.Vector3());
      const worldR = radius * ball.getWorldScale(new THREE.Vector3()).x;
      const sphereHit = raycaster.ray.intersectSphere(new THREE.Sphere(center, worldR), new THREE.Vector3());
      const sphereDist = sphereHit ? sphereHit.distanceTo(raycaster.ray.origin) : Infinity;
      const stickerHits = raycaster
        .intersectObjects([...meshes.values()], false)
        .filter((h) => h.distance <= sphereDist + worldR * 0.05);
      if (stickerHits.length) {
        // Hits are sorted by distance; on a sphere the stacked ones are nearly equal,
        // so prefer whichever sits highest in the stack.
        const near = stickerHits.filter((h) => h.distance - stickerHits[0].distance < radius * 0.05);
        near.sort((a, b) => b.object.renderOrder - a.object.renderOrder);
        const hit = near[0];
        return { kind: 'sticker', id: hit.object.userData.stickerId, dir: dirFrom(hit.point) };
      }
      if (sphereHit) return { kind: 'ball', dir: dirFrom(sphereHit) };
      return { kind: 'none' };
    },

    dispose() {
      for (const id of [...meshes.keys()]) removeMesh(id);
      ball.remove(group);
      selection.geometry.dispose();
      selection.material.dispose();
    },
  };

  return api;
}
