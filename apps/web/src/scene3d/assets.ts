/** Files of the 3D view: car models from scripts/cars and CC0 textures from polyhaven.com. */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CARS = ['sedan', 'hatch', 'suv'] as const;
/** How many metres one repeat of a ground texture covers. */
const GROUND = { asphalt: 6, grass: 5, paving: 3 } as const;
export type GroundTexture = keyof typeof GROUND;

export interface CarPart {
  geometry: T.BufferGeometry;
  material: T.MeshStandardMaterial;
  /** The body takes the colour of each car. */
  paint: boolean;
}
export interface CarModel {
  /** Metres, nose along local -Z, standing on the ground. */
  parts: CarPart[];
  length: number;
  width: number;
}

async function car(kind: string): Promise<CarModel> {
  const { scene } = await new GLTFLoader().loadAsync(`/models/${kind}.glb`);
  // The models point along +X.
  const turn = new T.Matrix4().makeRotationY(Math.PI / 2);
  const bounds = new T.Box3();
  const parts: CarPart[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    const geometry = object.geometry.applyMatrix4(object.matrixWorld).applyMatrix4(turn) as T.BufferGeometry;
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox!);
    const material = object.material as T.MeshStandardMaterial;
    parts.push({ geometry, material, paint: material.name.startsWith('paint') });
  });
  const size = bounds.getSize(new T.Vector3());
  return { parts, length: size.z, width: size.x };
}

export async function loadAssets() {
  const loader = new T.TextureLoader();
  async function texture(name: string, color = true) {
    const map = await loader.loadAsync(`/textures/${name}.jpg`);
    if (color) map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  async function ground(name: GroundTexture) {
    const map = await texture(name);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    // Extruded faces are mapped in metres.
    map.repeat.setScalar(1 / GROUND[name]);
    return map;
  }
  const [cars, asphalt, grass, paving, leaves, leafShape] = await Promise.all([
    Promise.all(CARS.map(car)),
    ground('asphalt'),
    ground('grass'),
    ground('paving'),
    texture('leaves'),
    texture('leaves-alpha', false),
  ]);
  return { cars, ground: { asphalt, grass, paving }, leaves, leafShape };
}
export type Assets = Awaited<ReturnType<typeof loadAssets>>;
