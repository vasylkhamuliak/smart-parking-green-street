import { boundsOf, type YardSketch } from '@spgs/yard';
import type { OwnYard } from '@spgs/shared';
import { coords } from '../editor/Symbols';
import { Body } from './ParkingPlan';

/** What stands in a yard now, in the order of the spaces of its sketch. */
type Now = Pick<OwnYard, 'spaces' | 'cars'>;

/** A still drawing of a plan: small in a list, or large with the numbers of the spaces. */
export function PlanPicture({ sketch, label, now }: { sketch: YardSketch | null; label?: string; now?: Now }) {
  const className = 'parking-plan scenic plan-picture' + (label ? ' large' : '');
  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  if (!sketch) return <span className={className} {...named} />;
  const { minX, minY, width, depth } = boundsOf(sketch.boundary);
  const margin = Math.max(width, depth) * 0.04;
  return (
    <svg
      className={className}
      viewBox={[minX - margin, minY - margin, width + margin * 2, depth + margin * 2].join(' ')}
      {...named}
    >
      <polygon className="yard-ground scene-fill asphalt" points={coords(sketch.boundary)} />
      {sketch.obstacles.map(({ tree, polygon }, i) => (
        <polygon key={i} className={'yard-obstacle' + (tree ? ' tree' : '')} points={coords(polygon)} />
      ))}
      {sketch.spaces.map(({ center, headingDeg, length, width, label: number }, i) => (
        <g
          key={i}
          className={'bay ' + (now?.spaces[i] ?? 'free')}
          transform={`translate(${center.x} ${center.y}) rotate(${headingDeg})`}
        >
          <rect x={-width / 2 + 0.1} y={-length / 2} width={width - 0.2} height={length} />
          {label && now?.spaces[i] !== 'taken' && (
            <text transform={`rotate(${-headingDeg})`} dy="0.35em">
              {number || i + 1}
            </text>
          )}
        </g>
      ))}
      {now?.cars.map((car, i) => (
        <g
          key={i}
          className={'parked' + (car.own ? ' own' : '') + (car.fresh ? '' : ' stale')}
          transform={`translate(${car.center.x} ${car.center.y}) rotate(${car.headingDeg})`}
        >
          <Body length={car.length} width={car.width} />
        </g>
      ))}
    </svg>
  );
}
