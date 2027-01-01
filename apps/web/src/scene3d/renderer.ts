import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { boundsOf, type Point } from '@spgs/yard';
import { populate, type View } from './yard';
import { palette, type Paint } from './palette';
import type { Assets } from './assets';
import { clearScene } from './parts';

const FOV = 24;
/** A finger that moves further than this turns the camera and does not choose anything. */
const TAP_PX = 8;

/** The spot under the finger on a level above the ground, or null above the horizon. */
export type PointAt = (height: number) => Point | null;

/** A sky above and warm ground below, for the reflections on cars and windows. */
function reflections(generator: T.PMREMGenerator, color: Paint) {
  const geometry = new T.SphereGeometry(10, 24, 16);
  const [up, horizon, down] = [color('sky'), color('horizon'), color('bounce')];
  const colors = new Float32Array(geometry.attributes.position!.count * 3);
  for (let i = 0; i < geometry.attributes.position!.count; i++) {
    const y = geometry.attributes.position!.getY(i) / 10;
    horizon
      .clone()
      .lerp(y > 0 ? up : down, Math.min(1, Math.abs(y) * 2.5))
      .toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide });
  const sky = new T.Scene().add(new T.Mesh(geometry, material));
  const target = generator.fromScene(sky, 0.04);
  geometry.dispose();
  material.dispose();
  return target;
}

/** Grass around the yard, out to the haze. */
function lawn(assets: Assets, tint: T.Color, center: T.Vector3, span: number) {
  const size = span * 30;
  const geometry = new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  // The ground textures are mapped in metres.
  const uv = geometry.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size, uv.getY(i) * size);
  const material = new T.MeshStandardMaterial({ color: tint, map: assets.ground.grass, roughness: 0.95 });
  const mesh = new T.Mesh(geometry, material);
  mesh.position.copy(center).y = -0.32;
  mesh.receiveShadow = true;
  return mesh;
}

export interface Controller {
  update(view: View): void;
  /** Flies back to the view of the plan. */
  leave(done: () => void): void;
  dispose(): void;
}

/** A turn of the camera around the middle of the yard. Zero polar angle looks straight down. */
type Pose = { polar: number; azimuth: number; distance: number };
const FLIGHT_MS = 900;

export function mount(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  view: View,
  assets: Assets,
  ready: () => void,
  failed: () => void,
  tap: (pointAt: PointAt) => void,
): Controller {
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  const scene = new T.Scene();
  const { minX, minY, width, depth } = boundsOf(view.yard.boundary.vertices);
  const span = Math.max(width, depth, 1);
  const center = new T.Vector3(minX + width / 2, 0, minY + depth / 2);
  const camera = new T.PerspectiveCamera(FOV, 1, 1, span * 40 + 500);
  const controls = new OrbitControls(camera, canvas);

  // A phone shows the long side of the yard from top to bottom, as the plan does.
  const portrait = canvas.clientHeight > canvas.clientWidth;
  const turned = portrait !== depth > width;
  const from = turned ? new T.Vector3(1, 1.5, 0.22) : new T.Vector3(0.2, 1.05, 1);
  const angled = new T.Spherical().setFromVector3(from);
  controls.target.copy(center);
  controls.maxPolarAngle = Math.PI * 0.42;
  controls.screenSpacePanning = false;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const generator = new T.PMREMGenerator(renderer);
  let environment: T.WebGLRenderTarget | undefined;
  let shaderFailed = false;
  renderer.debug.onShaderError = () => {
    shaderFailed = true;
  };
  const system = matchMedia('(prefers-color-scheme: dark)');
  let frame = 0;
  let first = true;
  function draw() {
    frame = 0;
    try {
      renderer.render(scene, camera);
      if (shaderFailed || context.isContextLost()) return failed();
      if (first) {
        first = false;
        ready();
        fly(flat(), perspective());
      }
    } catch {
      failed();
    }
  }
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  /** The pose that shows the ground exactly as the flat plan does, with its margin of a metre. */
  function flat(): Pose {
    const [across, down] = turned ? [depth, width] : [width, depth];
    const scale = Math.min(canvas.clientWidth / (across + 2), canvas.clientHeight / (down + 2));
    const distance = canvas.clientHeight / scale / 2 / Math.tan((FOV * Math.PI) / 360);
    return { polar: 0.001, azimuth: turned ? Math.PI / 2 : 0, distance };
  }
  /** Far enough for the yard to fill the narrower side of the screen, its far side foreshortened. */
  function perspective(): Pose {
    const [across, down] = turned ? [depth, width] : [width, depth];
    const half = Math.tan((FOV * Math.PI) / 360);
    const distance = Math.max((across * 0.56) / (half * camera.aspect), (down * 0.54) / half);
    return { polar: angled.phi, azimuth: angled.theta, distance };
  }
  function place({ polar, azimuth, distance }: Pose) {
    camera.position.setFromSphericalCoords(distance, polar, azimuth).add(center);
    camera.lookAt(center);
  }
  let flight = 0;
  function fly(start: Pose, end: Pose, done?: () => void) {
    cancelAnimationFrame(flight);
    controls.enabled = false;
    controls.target.copy(center);
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FLIGHT_MS;
    let began: number | undefined;
    function step(time: number) {
      began ??= time;
      const passed = duration ? Math.min(1, (time - began) / duration) : 1;
      // Reveal the plan only as the camera approaches the matching overhead pose.
      if (done) canvas.style.opacity = String(Math.min(1, (1 - passed) * 4));
      const eased = passed * passed * (3 - 2 * passed);
      const between = (a: number, b: number) => a + (b - a) * eased;
      place({
        polar: between(start.polar, end.polar),
        azimuth: between(start.azimuth, end.azimuth),
        distance: between(start.distance, end.distance),
      });
      invalidate();
      if (passed < 1) flight = requestAnimationFrame(step);
      else if (done) done();
      else {
        controls.enabled = true;
        controls.minDistance = end.distance / 5;
        controls.maxDistance = end.distance * 1.8;
        controls.update();
      }
    }
    flight = requestAnimationFrame(step);
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    invalidate();
  }
  function relight() {
    const colors = palette(canvas.parentElement!);
    try {
      clearScene(scene);
      environment?.dispose();
      const evening = (document.documentElement.dataset.theme ?? (system.matches ? 'dark' : 'light')) === 'dark';
      const { color } = colors;
      renderer.toneMappingExposure = evening ? 1.25 : 0.95;
      environment = reflections(generator, color);
      scene.environment = environment.texture;
      scene.environmentIntensity = evening ? 0.45 : 0.55;
      scene.background = color('horizon');
      scene.fog = new T.Fog(color('horizon'), span * 4, span * 14);
      const sky = new T.HemisphereLight(color('sky'), color('bounce'), evening ? 1 : 0.9);
      const sun = new T.DirectionalLight(color('sun'), evening ? 1.1 : 3.1);
      sun.target.position.copy(center);
      sun.position.copy(center).addScaledVector(new T.Vector3(-0.75, 1.05, 0.55), span * 2);
      sun.castShadow = true;
      const radius = span * 1.1;
      Object.assign(sun.shadow.camera, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        far: span * 6 + 200,
      });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.normalBias = 0.045;
      sun.shadow.bias = -0.00008;
      sun.shadow.radius = 3.5;
      scene.add(sky, sun, sun.target, lawn(assets, color('tint-grass'), center, span));
      populate(scene, view, assets, color, evening);
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    } catch {
      failed();
    } finally {
      colors.remove();
    }
  }
  function key(event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowLeft':
        controls.rotateLeft(0.13);
        break;
      case 'ArrowRight':
        controls.rotateLeft(-0.13);
        break;
      case 'ArrowUp':
        controls.rotateUp(0.13);
        break;
      case 'ArrowDown':
        controls.rotateUp(-0.13);
        break;
      case '+':
      case '=':
        controls.dollyIn(0.85);
        break;
      case '-':
        controls.dollyOut(0.85);
        break;
      default:
        return;
    }
    event.preventDefault();
  }
  const ray = new T.Raycaster();
  let pressed: { id: number; x: number; y: number } | null = null;
  function press(event: PointerEvent) {
    // A second finger means zooming, and only the main button chooses.
    pressed =
      event.isPrimary && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }
  function release(event: PointerEvent) {
    const from = pressed;
    pressed = null;
    if (!controls.enabled || from?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > TAP_PX) return;
    const box = canvas.getBoundingClientRect();
    const screen = new T.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(screen, camera);
    tap((height) => {
      const hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -height), new T.Vector3());
      return hit && { x: hit.x, y: hit.z };
    });
  }
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointerup', release);
  const size = new ResizeObserver(resize);
  const theme = new MutationObserver(relight);
  size.observe(canvas);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  system.addEventListener('change', relight);
  controls.addEventListener('change', invalidate);
  canvas.addEventListener('keydown', key);
  canvas.addEventListener('webglcontextlost', failed);
  resize();
  relight();
  place(flat());
  let shown = JSON.stringify(view);
  function update(next: View) {
    const content = JSON.stringify(next);
    if (content === shown) return;
    shown = content;
    view = next;
    relight();
  }
  function leave(done: () => void) {
    const offset = camera.position.clone().sub(controls.target);
    const { phi, theta, radius } = new T.Spherical().setFromVector3(offset);
    fly({ polar: phi, azimuth: theta, distance: radius }, flat(), done);
  }
  function dispose() {
    cancelAnimationFrame(flight);
    cancelAnimationFrame(frame);
    theme.disconnect();
    size.disconnect();
    system.removeEventListener('change', relight);
    canvas.removeEventListener('webglcontextlost', failed);
    canvas.removeEventListener('keydown', key);
    canvas.removeEventListener('pointerdown', press);
    canvas.removeEventListener('pointerup', release);
    controls.removeEventListener('change', invalidate);
    controls.dispose();
    clearScene(scene);
    environment?.dispose();
    generator.dispose();
    renderer.dispose();
  }
  return { update, leave, dispose };
}
