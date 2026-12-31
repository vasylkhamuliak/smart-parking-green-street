import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { boundsOf } from '@spgs/yard';
import { populate, type View } from './yard';
import { palette } from './palette';
import { clearScene } from './parts';

export function mount(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  view: View,
  ready: () => void,
  failed: () => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  const scene = new T.Scene();
  const { minX, minY, width, depth } = boundsOf(view.yard.boundary.vertices);
  const span = Math.max(width, depth, 1);
  const center = new T.Vector3(minX + width / 2, 0, minY + depth / 2);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, span * 10 + 500);
  const controls = new OrbitControls(camera, canvas);

  const portrait = canvas.clientWidth < canvas.clientHeight;
  controls.target.copy(center).add(new T.Vector3(portrait ? -span * 0.07 : -span * 0.12, span * 0.17, -span * 0.055));
  camera.position
    .set(portrait ? 1 : 0.47, portrait ? 1.35 : 0.98, portrait ? 0.27 : 1)
    .normalize()
    .multiplyScalar(span * 3 + 160)
    .add(controls.target);
  controls.minZoom = 0.55;
  controls.maxZoom = 6;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.minPolarAngle = 0.04;
  controls.screenSpacePanning = false;
  controls.update();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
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
      }
    } catch {
      failed();
    }
  }
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    const half = Math.max(span * (portrait ? 0.67 : 0.6), (span * (portrait ? 0.48 : 0.73)) / aspect);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    invalidate();
  }
  function relight() {
    const colors = palette(canvas.parentElement!);
    try {
      clearScene(scene);
      const evening = (document.documentElement.dataset.theme ?? (system.matches ? 'dark' : 'light')) === 'dark';
      const { color } = colors;
      const sky = new T.HemisphereLight(color('sky'), color('bounce'), evening ? 1.08 : 1.85);
      const sun = new T.DirectionalLight(color('sun'), evening ? 0.66 : 2.55);
      sun.target.position.copy(center);
      sun.position.copy(center).addScaledVector(new T.Vector3(0.72, 1.24, 0.58), span * 2);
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
      const base = new T.Mesh(
        new T.PlaneGeometry(span * 24, span * 24),
        new T.MeshStandardMaterial({ color: color('panel') }),
      );
      base.rotation.x = -Math.PI / 2;
      base.position.copy(center).y = -0.36;
      base.receiveShadow = true;
      scene.add(sky, sun, sun.target, base);
      populate(scene, view, color, evening);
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
  return () => {
    cancelAnimationFrame(frame);
    theme.disconnect();
    size.disconnect();
    system.removeEventListener('change', relight);
    canvas.removeEventListener('webglcontextlost', failed);
    canvas.removeEventListener('keydown', key);
    controls.removeEventListener('change', invalidate);
    controls.dispose();
    clearScene(scene);
    renderer.dispose();
  };
}
