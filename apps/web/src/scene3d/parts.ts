import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Polygon, SurfaceMaterial, WallMaterial } from '@spgs/yard';
import type { Paint } from './palette';

type Shape = 'box' | 'body' | 'crown' | 'cone' | 'wheel' | 'light' | 'shade' | 'pool';
type Triple = [number, number, number];
type Part = { matrix: T.Matrix4; color: T.Color };

function geometry(kind: Shape) {
  switch (kind) {
    case 'body':
      return new RoundedBoxGeometry(1, 1, 1, 2, 0.16);
    case 'crown':
      return new T.IcosahedronGeometry(0.5, 1);
    case 'cone':
      return new T.ConeGeometry(0.5, 1, 10);
    case 'wheel':
      return new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateZ(Math.PI / 2);
    case 'shade':
    case 'pool':
      return new T.PlaneGeometry().rotateX(-Math.PI / 2);
    default:
      return new T.BoxGeometry();
  }
}

function falloff(kind: 'shade' | 'pool') {
  const pixels = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < 128 * 128; i++) {
    const distance = Math.hypot((i % 128) - 63.5, Math.floor(i / 128) - 63.5) / 64;
    const alpha = Math.min(1, Math.max(0, (1 - distance) * (kind === 'shade' ? 1.9 : 1)));
    pixels.set([255, 255, 255, Math.round(255 * alpha * alpha)], i * 4);
  }
  const map = new T.DataTexture(pixels, 128, 128);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({
    map,
    depthWrite: false,
    transparent: true,
    opacity: kind === 'shade' ? 0.38 : 0.48,
    blending: kind === 'shade' ? T.NormalBlending : T.AdditiveBlending,
  });
}

// A neutral, repeating grain preserves the supplied wall color.
// Extrusion UVs are in metres, so the joints keep their scale on every face.
type Finish = SurfaceMaterial | WallMaterial;
function grain(finish: Finish) {
  const pixels = new Uint8Array(256 * 256 * 4);
  let seed = 7;
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256,
      y = Math.floor(i / 256);
    seed = (seed * 16807) % 2147483647;
    const joint =
      finish === 'brick'
        ? y % 8 === 0 || (x + Math.floor(y / 8) * 8) % 16 === 0
        : finish === 'paving' && (x % 32 === 0 || y % 32 === 0);
    const light = joint ? 161 : 204 + Math.floor((51 * seed) / 2147483647);
    pixels.set([light, light, light, 255], i * 4);
  }
  const texture = new T.DataTexture(pixels, 256, 256);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(0.25, 0.25);
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// All repeated details of the same shape share one draw, including the window frames.
export function parts(scene: T.Scene, paint: Paint) {
  const textures = new Map<Finish, T.DataTexture>();
  const batches = new Map<Shape, Part[]>();
  // Bound generated details even for very long facades in a small input file.
  let batchSize = 0;
  function add(kind: Shape, color: T.Color, position: Triple, size: Triple, angle = 0, parent?: T.Matrix4) {
    if (batchSize++ >= 50000) throw new RangeError('Scene detail limit exceeded');
    const matrix = new T.Matrix4()
      .makeRotationY(angle)
      .scale(new T.Vector3(...size))
      .setPosition(...position);
    if (parent) matrix.premultiply(parent);
    const batch = batches.get(kind) ?? [];
    batch.push({ matrix, color });
    batches.set(kind, batch);
  }
  function finish() {
    for (const [kind, batch] of batches) {
      const flat = kind === 'shade' || kind === 'pool';
      const material = flat
        ? falloff(kind)
        : kind === 'light'
          ? new T.MeshBasicMaterial()
          : new T.MeshStandardMaterial({ roughness: kind === 'body' ? 0.32 : 0.86 });
      const mesh = new T.InstancedMesh(geometry(kind), material, batch.length);
      batch.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color);
      });
      mesh.castShadow = mesh.receiveShadow = !flat && kind !== 'light';
      scene.add(mesh);
    }
  }
  function slab(outline: Polygon, base: number, height: number, color: T.Color, finish?: Finish) {
    const shape = new T.Shape(outline.map(({ x, y }) => new T.Vector2(x, -y)));
    const geometry = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
    if (finish && !textures.has(finish)) textures.set(finish, grain(finish));
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ color, map: finish ? textures.get(finish)! : null }),
    );
    mesh.position.y = base;
    mesh.castShadow = height > 0.1;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  return { add, slab, paint, finish };
}
export type Parts = ReturnType<typeof parts>;

export function clearScene(scene: T.Scene) {
  scene.traverse((object) => {
    if (object instanceof T.DirectionalLight) object.shadow.dispose();
    if (!(object instanceof T.Mesh)) return;
    if (object instanceof T.InstancedMesh) object.dispose();
    object.geometry.dispose();
    object.material.map?.dispose();
    object.material.dispose();
  });
  scene.clear();
}
