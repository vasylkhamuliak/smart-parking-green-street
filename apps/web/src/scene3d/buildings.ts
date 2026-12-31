import * as T from 'three';
import { boundsOf, type Polygon, type SceneBuilding } from '@spgs/yard';
import type { Parts } from './parts';

// Rectangular pitched roofs have a ridge along the longer side. Keep a flat
// cap for irregular footprints so the roof never bridges an inner courtyard.
function pitchedRoof(outline: Polygon, hip: boolean) {
  if (outline.length !== 4) return;
  const corners = outline.map((p) => new T.Vector3(p.x, 0, p.y));
  const edges = corners.map((p, i) => corners[(i + 1) % 4]!.clone().sub(p));
  if (edges.some((v, i) => Math.abs(v.dot(edges[(i + 1) % 4]!)) > 0.001)) return;
  if (edges[0]!.length() > edges[1]!.length()) corners.push(corners.shift()!);
  const [p, q, r, s] = corners as [T.Vector3, T.Vector3, T.Vector3, T.Vector3];
  const rise = Math.min(3, p.distanceTo(q) * 0.26);
  const left = p.clone().lerp(q, 0.5),
    right = r.clone().lerp(s, 0.5);
  const inset = hip ? Math.min(0.5, (rise * 1.6) / left.distanceTo(right)) : 0;
  const u = left.clone().lerp(right, inset),
    v = right.clone().lerp(left, inset);
  u.y = v.y = rise;
  const points = [p, q, u, r, s, v, q, r, v, q, v, u, s, p, u, s, u, v];
  const geometry = new T.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

export function building(scene: T.Scene, parts: Parts, outline: Polygon, look: SceneBuilding) {
  const { paint, add, slab } = parts;
  const { height, roof } = look;
  const wall = look.wallColor ? new T.Color(look.wallColor) : paint(look.wall);
  const top = look.roofColor ? new T.Color(look.roofColor) : paint('roof');
  slab(outline, 0, height, wall, look.wall);
  const pitch = roof !== 'flat' && pitchedRoof(outline, roof === 'hip');
  if (pitch) {
    const mesh = new T.Mesh(pitch, new T.MeshStandardMaterial({ color: top, side: T.DoubleSide }));
    mesh.position.y = height;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  } else slab(outline, height, 0.16, top);

  const { minX, minY, width, depth } = boundsOf(outline);
  add('shade', paint('shadow'), [minX + width / 2, 0.06, minY + depth / 2], [width * 1.55, 1, depth * 1.6]);
  if (
    !pitch &&
    width > 5 &&
    depth > 5 &&
    outline.length === 4 &&
    outline.every(({ x, y }) => (x === minX || x === minX + width) && (y === minY || y === minY + depth))
  ) {
    const x = minX + width * 0.38,
      z = minY + depth * 0.43;
    add('box', wall, [x, height + 0.81, z], [2.7, 1.35, 2.1]);
    add('box', paint('metal'), [x, height + 1.53, z], [3, 0.15, 2.4]);
    for (let i = 0; i < 3; i++)
      add(
        'box',
        paint('trim'),
        [minX + width * 0.78, height + 0.39, minY + depth * 0.55 + i * 0.68],
        [0.65, 0.48, 0.42],
      );
  }
  const floors = Math.floor(height / 3);
  // The winding of the outline tells which side of a wall faces the street.
  const winding = outline.reduce((sum, a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    return sum + a.x * b.y - b.x * a.y;
  }, 0);
  const out = winding > 0 ? -1 : 1;
  for (const [index, a] of outline.entries()) {
    const b = outline[(index + 1) % outline.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const edge = new T.Matrix4().makeRotationY(-Math.atan2(b.y - a.y, b.x - a.x)).setPosition(a.x, 0, a.y);
    if (!pitch) add('box', paint('concrete'), [length / 2, height + 0.28, 0], [length + 0.15, 0.45, 0.22], 0, edge);
    add('box', paint('trim'), [length / 2, height - 0.15, 0], [length + 0.1, 0.18, 0.3], 0, edge);
    add('box', paint('metal'), [length / 2, 0.28, 0], [length, 0.56, 0.13], 0, edge);
    const columns = Math.min(64, Math.floor(length / 2.8));
    for (let floor = 0; floor < floors; floor++) {
      for (let column = 0; column < columns; column++) {
        const x = ((column + 0.5) * length) / columns;
        const y = ((floor + 0.54) * height) / floors;
        const entrance = floor === 0 && column === Math.floor(columns / 2) && columns >= 3;
        const variation = Math.abs(Math.sin(floor * 38.7 + column * 17.3 + index * 6.9 + height) * 43758.5453) % 1;
        const h = entrance ? 2.4 : 1.55;
        const center = entrance ? h / 2 : y;
        if (!entrance && floor > 0 && column % 3 === 1) {
          add('box', paint('concrete'), [x, y - 0.95, out * 0.5], [2.1, 0.14, 0.95], 0, edge);
          add('box', paint('metal'), [x, y - 0.06, out * 0.94], [2.1, 0.07, 0.07], 0, edge);
          for (let bar = 0; bar <= 8; bar++)
            add('box', paint('metal'), [x - 1.02 + bar * 0.255, y - 0.48, out * 0.94], [0.045, 0.84, 0.045], 0, edge);
        }
        add('box', paint('trim'), [x, center, 0], [1.77, h + 0.18, 0.125], 0, edge);
        add(
          'light',
          paint(variation < 0.37 ? 'lit' : 'pane')
            .clone()
            .multiplyScalar(0.62 + (variation % 0.37)),
          [x, center, 0],
          [1.55, h, 0.16],
          0,
          edge,
        );
        add('box', paint('trim'), [x, center, 0], [0.075, h, 0.185], 0, edge);
        add(
          'box',
          paint(entrance ? 'metal' : 'trim'),
          [x, entrance ? h + 0.18 : y - 0.82, 0],
          [entrance ? 2.5 : 1.85, 0.12, entrance ? 2.2 : 0.38],
          0,
          edge,
        );
      }
    }
  }
}
