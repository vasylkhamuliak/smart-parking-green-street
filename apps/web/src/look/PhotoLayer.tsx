import type { MouseEvent } from 'react';
import type { YardPhoto } from '@spgs/shared';
import type { Point } from '@spgs/yard';
import { screen, world, type View } from '../editor/view';

/** The photo lies over the drawing, half clear, so that its outlines can be traced. */
export function PhotoLayer({
  photo,
  view,
  measure,
  mark,
}: {
  photo: YardPhoto;
  view: View;
  measure: Point[] | null;
  mark: (points: Point[]) => void;
}) {
  const { x, y, metresPerPixel, rotationDeg } = photo.placement;
  const corner = screen(view, { x, y });
  const scale = metresPerPixel * view.scale;
  function pick(event: MouseEvent<SVGRectElement>) {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const point = world(view, { x: event.clientX - box.x, y: event.clientY - box.y });
    mark([...(measure!.length < 2 ? measure! : []), point]);
  }
  return (
    <g>
      <image
        className="underlay"
        href={'data:image/jpeg;base64,' + photo.image}
        width={photo.width}
        height={photo.height}
        transform={`translate(${corner.x} ${corner.y}) rotate(${rotationDeg}) scale(${scale})`}
      />
      {measure && (
        <>
          <rect
            className="measure-target"
            data-testid="measure"
            width="100%"
            height="100%"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={pick}
          />
          {measure.map((point, i) => (
            <circle key={i} className="measure-point" r={6} cx={screen(view, point).x} cy={screen(view, point).y} />
          ))}
        </>
      )}
    </g>
  );
}
