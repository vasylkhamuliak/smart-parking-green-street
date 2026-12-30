import { useTranslations } from 'next-intl';
import { Scan, Trash2 } from 'lucide-react';
import { SPACE_KINDS, type ParkingSpace, type SpaceKind } from '@spgs/yard';
import { Field, Numeric } from './Fields';
import { boundary, patchSpace, remove, type Target } from './objects';
import { LENGTH_M, WIDTH_M, within } from './RowTool';
import type { State, Send } from './state';

export function SpaceProperties({
  state: { doc, target },
  send,
  jump,
  space,
}: {
  state: State;
  send: Send;
  jump: (t: Target) => void;
  space: ParkingSpace;
}) {
  const text = useTranslations('inspector');
  const t = useTranslations('spaces');
  const change = (patch: Partial<ParkingSpace>) => send({ type: 'edit', doc: patchSpace(doc, target, patch) });
  const { center } = space;
  return (
    <section>
      <div className="row">
        <h2>{text('space')}</h2>
        <button title={text('show')} aria-label={text('show')} onClick={() => jump(target)}>
          <Scan />
        </button>
      </div>
      <Field
        label={text('label')}
        value={space.label ?? ''}
        accept={(label) => {
          change({ label });
          return true;
        }}
      />
      <label className="field">
        {t('kind')}
        <select value={space.kind} onChange={(e) => change({ kind: e.target.value as SpaceKind })}>
          {SPACE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(kind)}
            </option>
          ))}
        </select>
      </label>
      <div className="pair">
        <Numeric label="X" value={center.x} change={(x) => change({ center: { ...center, x } })} />
        <Numeric label="Y" value={center.y} change={(y) => change({ center: { ...center, y } })} />
      </div>
      <div className="pair">
        <Numeric
          label={t('width')}
          positive
          value={space.width}
          change={(n) => change({ width: within(n, WIDTH_M) })}
        />
        <Numeric
          label={t('length')}
          positive
          value={space.length}
          change={(n) => change({ length: within(n, LENGTH_M) })}
        />
      </div>
      <Numeric
        label={text('heading')}
        unit="°"
        value={space.headingDeg}
        change={(headingDeg) => change({ headingDeg })}
      />
      <button className="delete" onClick={() => send({ type: 'edit', doc: remove(doc, target), target: boundary })}>
        <Trash2 />
        {text('deleteObject')}
      </button>
    </section>
  );
}
