import type { SpaceKind } from '@spgs/yard';

/** An upright sign in metres: a bolt for charging, a wheel and a rider for accessible places. */
export function SpaceSign({ kind, turn }: { kind: Exclude<SpaceKind, 'standard'>; turn: number }) {
  return (
    <g className="bay-kind" transform={`rotate(${turn})`}>
      {kind === 'electric' ? (
        <path d="M0.2 -0.9 L-0.55 0.15 H-0.05 L-0.2 0.9 L0.55 -0.15 H0.05 Z" />
      ) : (
        <>
          <circle cx={-0.05} cy={-0.7} r={0.22} />
          <path className="line" d="M-0.05 -0.35 V0.2 H0.4 L0.65 0.75 M-0.3 0 A0.55 0.55 0 1 0 0.35 0.65" />
        </>
      )}
    </g>
  );
}
