import type { YardScene } from '@spgs/yard';
import { coords } from '../editor/Symbols';

/** The surfaces, buildings, trees and lamps of the scene, seen from above in the colours of the 3D view. */
export function SceneLayer({ scene }: { scene: YardScene }) {
  return (
    <g className="scene-layer" aria-hidden="true">
      {scene.surfaces.map(({ material, polygon }, i) => (
        <polygon key={i} className={'scene-fill ' + material} points={coords(polygon)} />
      ))}
      {scene.buildings.map(
        ({ polygon, wallColor }, i) =>
          polygon && <polygon key={i} className="scene-house" fill={wallColor} points={coords(polygon)} />,
      )}
      {scene.lamps.map(({ at }, i) => (
        <circle key={i} className="scene-lamp" cx={at.x} cy={at.y} r={0.25} />
      ))}
    </g>
  );
}

/** Drawn over the cars, as the crowns hang over them. */
export function SceneTrees({ scene }: { scene: YardScene }) {
  return (
    <g className="scene-layer" aria-hidden="true">
      {scene.trees.map(({ at, crown, kind }, i) => (
        <circle key={i} className={'scene-crown ' + kind} cx={at.x} cy={at.y} r={crown / 2} />
      ))}
    </g>
  );
}
