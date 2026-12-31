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
        ({ polygon, roofColor }, i) =>
          polygon && <polygon key={i} className="scene-house" fill={roofColor} points={coords(polygon)} />,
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
        <g key={i} className={'scene-crown ' + kind} transform={`translate(${at.x} ${at.y}) scale(${crown / 2})`}>
          <circle className="canopy-shadow" cx={0.35} cy={0.35} r={1} />
          <circle r={1} />
          <circle className="canopy-light" cx={-0.2} cy={-0.2} r={0.72} />
        </g>
      ))}
    </g>
  );
}
