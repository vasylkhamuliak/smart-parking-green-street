import * as T from 'three';
import type { Polygon, SurfaceMaterial, WallMaterial } from '@spgs/yard';
import type { Paint } from './palette';
import type { Assets, GroundTexture } from './assets';

type Shape = 'box' | 'trunk' | 'leaf' | 'light' | 'shade' | 'pool';
type Triple = [number, number, number];
type Part = { matrix: T.Matrix4; color: T.Color };

/** The part of the leaf picture that holds two leafy twigs. */
const TWIGS = { left: 0.41, right: 0.8, bottom: 0.4, top: 0.96 };

function geometry(kind: Shape) {
  switch (kind) {
    case 'trunk':
      return new T.CylinderGeometry(0.35, 0.6, 1, 7);
    case 'leaf': {
      // Tilted cards catch the sun from above and are seen from any side.
      const card = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 3);
      const { left, right, bottom, top } = TWIGS;
      card.setAttribute('uv', new T.Float32BufferAttribute([left, top, right, top, left, bottom, right, bottom], 2));
      return card;
    }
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
    const light = joint ? 150 : 200 + Math.floor((55 * seed) / 2147483647);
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
export function parts(scene: T.Scene, paint: Paint, assets: Assets) {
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
  function material(kind: Shape) {
    if (kind === 'shade' || kind === 'pool') return falloff(kind);
    if (kind === 'light') return new T.MeshBasicMaterial();
    if (kind !== 'leaf') return new T.MeshStandardMaterial({ roughness: 0.86 });
    return new T.MeshStandardMaterial({
      map: assets.leaves,
      alphaMap: assets.leafShape,
      alphaTest: 0.5,
      side: T.DoubleSide,
      roughness: 0.8,
    });
  }
  function finish() {
    for (const [kind, batch] of batches) {
      const flat = kind === 'shade' || kind === 'pool';
      const mesh = new T.InstancedMesh(geometry(kind), material(kind), batch.length);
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
    let map: T.Texture | null = null;
    let tint = color;
    if (finish && finish in assets.ground) {
      map = assets.ground[finish as GroundTexture];
      // The photograph gives the colour, and the light of the day or evening shades it.
      tint = paint(`tint-${finish as GroundTexture}`);
    } else if (finish) {
      if (!textures.has(finish)) textures.set(finish, grain(finish));
      map = textures.get(finish)!;
    }
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: tint, map, roughness: 0.92 }));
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
    object.material.alphaMap?.dispose();
    object.material.dispose();
  });
  scene.clear();
}
