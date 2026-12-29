import { type Point } from '@spgs/yard';
import { boundary } from './objects';
import { useNumbers } from '../i18n/numbers';
import { distance, middle } from './view';
import { hit } from './Symbols';

export function Dimensions({
  outline,
  lengths,
  edge,
}: {
  outline: Point[];
  lengths: number[];
  edge: number | undefined;
}) {
  const { metres } = useNumbers();
  const winding =
    outline.reduce((sum, p, i) => {
      const q = outline[(i + 1) % outline.length]!;
      return sum + p.x * q.y - p.y * q.x;
    }, 0) > 0
      ? 1
      : -1;
  const occupied: Point[] = [];
  const labels = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length]!,
      len = distance(a, b),
      m = middle(a, b);
    const angle = Math.atan2(b.y - a.y, b.x - a.x),
      flip = Math.cos(angle) < -1e-6 ? -1 : 1;
    const active = edge === i;
    const x = m.x + Math.sin(angle) * 28 * winding,
      y = m.y - Math.cos(angle) * 28 * winding;
    const text = metres(lengths[i]!),
      w = text.length * 7 + 12;
    if (!active && (len < w + 4 || occupied.some((p) => distance(p, { x, y }) < w))) return null;
    occupied.push({ x, y });
    const turn = (angle * 180) / Math.PI + (flip < 0 ? 180 : 0);
    const end = len / 2;
    return (
      <g
        key={i}
        {...hit({ ...boundary, edge: i })}
        className={'dimension ' + (active ? 'active' : '')}
        transform={'translate(' + x + ' ' + y + ') rotate(' + turn + ')'}
        data-testid={'dimension-' + i}
      >
        {len > w && (
          <g stroke="currentColor" strokeWidth="1" opacity={active ? 1 : 0.56}>
            <line x1={-end} x2={end} />
            {[-end, end].map((k) => (
              <path key={k} transform={'translate(' + k + ' 0) scale(1 ' + winding * flip + ')'} d="M0 -4V6" />
            ))}
          </g>
        )}
        <rect x={-w / 2} y="-11" width={w} height={22} rx={2} />
        <text textAnchor="middle" y="4">
          {text}
        </text>
      </g>
    );
  });
  return <>{labels}</>;
}
