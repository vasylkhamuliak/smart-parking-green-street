import { memo, useEffect, useRef, useState } from 'react';
import { boundsOf, openingWidth, resizePoints, summarize, type YardDocument, type Point } from '@spgs/yard';
import { useTranslations } from 'next-intl';
import { useNumbers } from '../i18n/numbers';
import {
  CarFront,
  SquareParking,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Dot,
  DoorOpen,
  Fence,
  Layers,
  Plus,
  Scan,
  SquareDashed,
  Trash2,
  Trees,
} from 'lucide-react';
import {
  base,
  boundary,
  findObject,
  findSpace,
  insert,
  kinds,
  lengthen,
  lists,
  moveTo,
  options,
  patchCar,
  patchObject,
  points,
  remove,
  reshape,
  resizeOpening,
  same,
  translate,
  vehicle,
  type Kind,
  type Target,
} from './objects';
import { distance, middle } from './view';
import { Field, Numeric } from './Fields';
import { SpaceProperties } from './SpaceProperties';
import type { State, Send } from './state';
interface Props {
  state: State;
  send: Send;
  jump: (t: Target) => void;
}
function withoutThickness<T extends { thickness?: number }>(item: T) {
  const copy = { ...item };
  delete copy.thickness;
  return copy;
}
const icons = {
  entrances: DoorOpen,
  barriers: Fence,
  obstacles: Trees,
  parkingZones: SquareDashed,
  parkingSpaces: SquareParking,
  vehicles: CarFront,
  boundary: Scan,
};
function Objects({ doc, target, choose }: { doc: YardDocument; target: Target; choose: (t: Target) => void }) {
  const text = useTranslations('inspector');
  const kindName = useTranslations('kinds');
  const objects = lists.flatMap((list) =>
    doc.yard[list].map((o, i) => ({ list, id: o.id, name: o.label || kindName(o.kind) + ' ' + (i + 1) })),
  );
  const spaces =
    doc.yard.parkingSpaces?.map((s, i) => ({
      list: 'parkingSpaces' as const,
      id: s.id,
      name: s.label || text('space') + ' ' + (i + 1),
    })) ?? [];
  const cars =
    doc.snapshot?.vehicles.map((v, i) => ({
      list: 'vehicles' as const,
      id: v.id,
      name: v.label || text('car') + ' ' + (i + 1),
    })) ?? [];
  return (
    <div className="object-list">
      {[{ ...boundary, name: text('boundary') }, ...objects, ...spaces, ...cars].map(({ list, id, name }) => {
        const Icon = icons[list];
        return (
          <button key={list + id} onClick={() => choose({ list, id })} aria-pressed={same(target, { list, id })}>
            <Icon />
            <span>{name}</span>
          </button>
        );
      })}
    </div>
  );
}
function Coordinates({ point, change }: { point: Point; change: (p: Point) => void }) {
  return (
    <div className="pair">
      <Numeric label="X" value={point.x} change={(x) => change({ ...point, x })} />
      <Numeric label="Y" value={point.y} change={(y) => change({ ...point, y })} />
    </div>
  );
}
function Figures({ doc }: { doc: YardDocument }) {
  const text = useTranslations('inspector');
  const numbers = useNumbers();
  const { area, perimeter } = summarize(doc);
  const { width, depth } = boundsOf(doc.yard.boundary.vertices);
  return (
    <dl className="figures">
      <dt>{text('area')}</dt>
      <dd>{numbers.area(area)}</dd>
      <dt>{text('perimeter')}</dt>
      <dd>{numbers.metres(perimeter)}</dd>
      <dt>{text('size')}</dt>
      <dd>{numbers.size(width, depth)}</dd>
    </dl>
  );
}
const VertexRow = memo(function VertexRow({
  i,
  length,
  activeVertex,
  activeEdge,
  id,
  list,
  send,
}: {
  i: number;
  length: number | null;
  activeVertex: boolean;
  activeEdge: boolean;
  id: string;
  list: Target['list'];
  send: Send;
}) {
  const text = useTranslations('inspector');
  const { metres } = useNumbers();
  return (
    <div className="vertex-row">
      <button
        aria-label={text('vertex', { n: i + 1 })}
        aria-pressed={activeVertex}
        onClick={() => send({ type: 'select', target: { list, id, vertex: i } })}
      >
        <Dot />
        {i + 1}
      </button>
      {length !== null && (
        <button
          aria-label={text('side', { n: i + 1 })}
          aria-pressed={activeEdge}
          onClick={() => send({ type: 'select', target: { list, id, edge: i } })}
        >
          {metres(length)}
        </button>
      )}
    </div>
  );
});
function Properties(props: Props) {
  const space = findSpace(props.state.doc, props.state.target);
  return space ? <SpaceProperties key={space.id} {...props} space={space} /> : <ObjectProperties {...props} />;
}
function ObjectProperties({ state, send, jump }: Props) {
  const { doc, target: t } = state;
  const text = useTranslations('inspector');
  const kindName = useTranslations('kinds');
  const [mode, setMode] = useState<'side' | 'vertex'>('side');
  const edit = (value: YardDocument, target = t) => send({ type: 'edit', doc: value, target });
  const yard = t.list === 'boundary',
    line = t.list === 'barriers';
  const shape = points(doc, t);
  const item = findObject(doc, t),
    v = vehicle(doc, t);
  const { width, depth, minX, minY } = boundsOf(shape);
  const origin = item && 'start' in item ? middle(item.start, item.end) : { x: minX, y: minY };
  const vertex = t.vertex !== undefined ? shape[t.vertex] : undefined;
  const count = line ? shape.length - 1 : shape.length;
  const len = (i: number) => distance(shape[i]!, shape[(i + 1) % shape.length]!);
  const canDelete = vertex ? shape.length > (line ? 2 : 3) : !yard && t.edge === undefined;
  const select = (target: Target) => send({ type: 'select', target });
  const detail = t.vertex !== undefined || t.edge !== undefined;
  const label = yard ? text('boundary') : item ? kindName(item.kind) : text('car');
  const title = vertex
    ? text('vertex', { n: t.vertex! + 1 })
    : t.edge !== undefined
      ? text('side', { n: t.edge + 1 })
      : label;
  return (
    <>
      <section key={JSON.stringify(t)}>
        <div className="row">
          {detail && (
            <button aria-label={text('back')} title={label} onClick={() => select(base(t))}>
              <ChevronLeft />
            </button>
          )}
          <h2>{title}</h2>
          <button title={text('show')} aria-label={text('show')} onClick={() => jump(t)}>
            <Scan />
          </button>
        </div>
        {vertex ? (
          <Coordinates point={vertex} change={(p) => edit(moveTo(doc, t, p))} />
        ) : t.edge !== undefined ? (
          <>
            {len(t.edge) > 0 ? (
              <Numeric
                label={text('sideLength')}
                value={len(t.edge)}
                positive
                change={(n) => edit(lengthen(doc, t, t.edge!, n, mode))}
              />
            ) : (
              <p>{text('spread')}</p>
            )}
            {yard && (
              <>
                <label className="field">
                  {text('resizeMode')}
                  <select value={mode} onChange={(e) => setMode(e.target.value === 'side' ? 'side' : 'vertex')}>
                    <option value="side">{text('moveSide')}</option>
                    <option value="vertex">{text('moveVertex')}</option>
                  </select>
                </label>
                <p>{text(mode === 'side' ? 'moveSideHint' : 'moveVertexHint')}</p>
              </>
            )}
            <button
              className="outline-btn"
              onClick={() => edit(insert(doc, t, t.edge!), { ...base(t), vertex: t.edge! + 1 })}
            >
              <Plus />
              {text('addVertex')}
            </button>
          </>
        ) : yard ? (
          <Field
            label={text('yardName')}
            value={doc.yard.name}
            accept={(raw) => {
              if (!raw.trim()) return false;
              edit({ ...doc, yard: { ...doc.yard, name: raw.trim() } });
              return true;
            }}
          />
        ) : (
          <>
            <Field
              label={text('label')}
              value={item?.label ?? v?.car.label ?? ''}
              accept={(label) => {
                edit(item ? patchObject(doc, t, { label }) : patchCar(doc, t, { label }));
                return true;
              }}
            />
            {item && (
              <>
                <label className="field">
                  {text('kind')}
                  <select
                    value={item.kind}
                    onChange={(e) => edit(patchObject(doc, t, { kind: e.target.value as Kind }))}
                  >
                    {options
                      .filter((k) => kinds[k] === t.list)
                      .map((k) => (
                        <option key={k} value={k}>
                          {kindName(k)}
                        </option>
                      ))}
                  </select>
                </label>
                <Coordinates
                  point={origin}
                  change={(p) => edit(translate(doc, t, { x: p.x - origin.x, y: p.y - origin.y }))}
                />
                {'start' in item ? (
                  <>
                    <Numeric
                      label={text('openingWidth')}
                      positive
                      value={openingWidth(item)}
                      change={(n) => edit(resizeOpening(doc, t, n))}
                    />
                    <p>{text('openingHint')}</p>
                  </>
                ) : (
                  <>
                    <div className="pair">
                      {width > 0 && (
                        <Numeric
                          label={text('width')}
                          positive
                          value={width}
                          change={(n) => edit(reshape(doc, t, resizePoints(shape, n, depth)))}
                        />
                      )}
                      {depth > 0 && (
                        <Numeric
                          label={text('depth')}
                          positive
                          value={depth}
                          change={(n) => edit(reshape(doc, t, resizePoints(shape, width, n)))}
                        />
                      )}
                    </div>
                    {'path' in item && (
                      <Numeric
                        label={text('thickness')}
                        positive
                        value={item.thickness}
                        change={(n) => edit(patchObject(doc, t, { thickness: n }))}
                        clear={() => {
                          const yard = doc.yard;
                          edit({
                            ...doc,
                            yard: {
                              ...yard,
                              barriers: yard.barriers.map((b) => (b.id === item.id ? withoutThickness(b) : b)),
                            },
                          });
                        }}
                      />
                    )}
                  </>
                )}
              </>
            )}
            {v && (
              <>
                {v.position ? (
                  <Coordinates point={v.position.center} change={(center) => edit(patchCar(doc, t, {}, { center }))} />
                ) : (
                  <p>{text('noPosition')}</p>
                )}
                <div className="pair">
                  <Numeric
                    label={text('length')}
                    positive
                    value={v.car.length}
                    change={(length) => edit(patchCar(doc, t, { length }))}
                  />
                  <Numeric
                    label={text('width')}
                    positive
                    value={v.car.width}
                    change={(width) => edit(patchCar(doc, t, { width }))}
                  />
                </div>
                {v.position && (
                  <>
                    <Numeric
                      label={text('heading')}
                      unit="°"
                      value={v.position.headingDeg}
                      change={(headingDeg) => edit(patchCar(doc, t, {}, { headingDeg }))}
                    />
                    <p>{text('headingHint')}</p>
                  </>
                )}
              </>
            )}
          </>
        )}
        {canDelete && (
          <button className="delete" onClick={() => edit(remove(doc, t), vertex ? base(t) : boundary)}>
            <Trash2 />
            {text(vertex ? 'deleteVertex' : 'deleteObject')}
          </button>
        )}
      </section>
      {yard && (
        <section>
          <Figures doc={doc} />
        </section>
      )}
      {t.list !== 'vehicles' && t.list !== 'entrances' && (
        <section className="vertices">
          <div className="row">
            <h3>{text('vertices')}</h3>
            <h3>{text('sides')}</h3>
          </div>
          {shape.map((_, i) => (
            <VertexRow
              key={i}
              i={i}
              length={i < count ? len(i) : null}
              id={t.id}
              list={t.list}
              activeVertex={t.vertex === i}
              activeEdge={t.edge === i}
              send={send}
            />
          ))}
        </section>
      )}
    </>
  );
}
export function Inspector(props: Props) {
  const { state, send } = props;
  const [list, showList] = useState(false);
  const [open, expand] = useState(false);
  const { target: t, doc } = state;
  const text = useTranslations('inspector');
  const kindName = useTranslations('kinds');
  useEffect(() => {
    if (state.tool !== 'select') expand(false);
  }, [state.tool]);
  const item = findObject(doc, t);
  const title =
    t.vertex !== undefined
      ? text('vertex', { n: t.vertex + 1 })
      : t.edge !== undefined
        ? text('side', { n: t.edge + 1 })
        : item
          ? kindName(item.kind)
          : t.list === 'vehicles'
            ? text('car')
            : findSpace(doc, t)
              ? text('space')
              : text('boundary');
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    showList(false);
    scroll.current?.scrollTo(0, 0);
  }, [t]);
  const creating = !doc.yard.boundary.vertices.length;
  return (
    <aside className={'inspector ' + (open ? 'expanded' : '')} aria-label={text('title')}>
      <div className="tabs">
        <button
          className="mobile"
          aria-expanded={open}
          onClick={() => {
            expand(!open || list);
            showList(false);
          }}
        >
          {open && !list ? <ChevronDown /> : <ChevronUp />}
          <span>{title}</span>
        </button>
        <button className="desktop" aria-pressed={!list} onClick={() => showList(false)}>
          {text('properties')}
        </button>
        <button
          aria-pressed={list}
          aria-label={text('objects')}
          disabled={creating}
          onClick={() => {
            showList(!list);
            expand(window.matchMedia('(max-width:760px)').matches);
          }}
        >
          <Layers />
          <span>{text('objects')}</span>
        </button>
      </div>
      <div className="scroll" ref={scroll}>
        {creating ? (
          <section>
            <h2>{text('boundary')}</h2>
            <p>{text('drawHint')}</p>
            <p>{text('keyboardHint')}</p>
          </section>
        ) : list ? (
          <Objects
            doc={doc}
            target={t}
            choose={(target) => {
              send({ type: 'select', target });
              document.querySelector<SVGSVGElement>('.canvas')?.focus({ preventScroll: true });
            }}
          />
        ) : (
          <Properties {...props} />
        )}
      </div>
    </aside>
  );
}
