import { Color } from 'three';
import type { SurfaceMaterial, WallMaterial } from '@spgs/yard';

type Finish =
  | SurfaceMaterial
  | WallMaterial
  | 'sky'
  | 'sun'
  | 'bounce'
  | 'roof'
  | 'trim'
  | 'pane'
  | 'lit'
  | 'lamp'
  | 'leaf'
  | 'pine'
  | 'wood'
  | 'tire'
  | 'silver'
  | 'red'
  | 'blue'
  | 'white'
  | 'shadow'
  | 'marking'
  | 'kerb'
  | 'horizon'
  | 'free'
  | 'tint-asphalt'
  | 'tint-grass'
  | 'tint-paving';

// Resolve light-dark() in the browser before converting sRGB to linear light.
export function palette(host: HTMLElement) {
  const probe = document.createElement('span');
  host.append(probe);
  const cache = new Map<Finish, Color>();
  function color(name: Finish) {
    const known = cache.get(name);
    if (known) return known;
    probe.style.color = getComputedStyle(host).getPropertyValue('--scene-' + name);
    const value = new Color(getComputedStyle(probe).color);
    cache.set(name, value);
    return value;
  }
  return { color, remove: () => probe.remove() };
}
export type Paint = ReturnType<typeof palette>['color'];
