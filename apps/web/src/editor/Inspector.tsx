import { memo, useEffect, useRef, useState } from 'react';
import { boundsOf, openingWidth, resizePoints, summarize, type YardDocument, type Point } from '@spgs/yard';
import {
  CarFront,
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
import { distance, format, middle } from './view';
import { Field, Numeric } from './Fields';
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
  vehicles: CarFront,
  boundary: Scan,
};
function Objects({ doc, target, choose }: { doc: YardDocument; target: Target; choose: (t: Target) => void }) {
  const objects = lists.flatMap((list) =>
    doc.yard[list].map((o, i) => ({ list, id: o.id, name: o.label || kinds[o.kind][1] + ' ' + (i + 1) })),
  );
  const cars =
    doc.snapshot?.vehicles.map((v, i) => ({
      list: 'vehicles' as const,
      id: v.id,
      name: v.label || 'Авто ' + (i + 1),
    })) ?? [];
  return (
    <div className="object-list">
      {[{ ...boundary, name: 'Контур двору' }, ...objects, ...cars].map(({ list, id, name }) => {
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
  const { area, perimeter } = summarize(doc);
  const { width, depth } = boundsOf(doc.yard.boundary.vertices);
  return (
    <dl className="figures">
      <dt>Площа</dt>
      <dd>{format(area)} м²</dd>
      <dt>Периметр</dt>
      <dd>{format(perimeter)} м</dd>
      <dt>Ширина × глибина</dt>
      <dd>
        {format(width)} × {format(depth)} м
      </dd>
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
  return (
    <div className="vertex-row">
      <button
        aria-label={'Вершина ' + (i + 1)}
        aria-pressed={activeVertex}
        onClick={() => send({ type: 'select', target: { list, id, vertex: i } })}
      >
        <Dot />
        {i + 1}
      </button>
      {length !== null && (
        <button
          aria-label={'Сторона ' + (i + 1)}
          aria-pressed={activeEdge}
          onClick={() => send({ type: 'select', target: { list, id, edge: i } })}
        >
          {format(length)} м
        </button>
      )}
    </div>
  );
});
function Properties({ state, send, jump }: Props) {
  const { doc, target: t } = state;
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
  const canDelete = !!vertex ? shape.length > (line ? 2 : 3) : !yard && t.edge === undefined;
  const select = (target: Target) => send({ type: 'select', target });
  const detail = t.vertex !== undefined || t.edge !== undefined;
  const label = yard ? 'Контур двору' : item ? kinds[item.kind][1] : 'Авто';
  const title = vertex ? 'Вершина ' + (t.vertex! + 1) : t.edge !== undefined ? 'Сторона ' + (t.edge + 1) : label;
  return (
    <>
      <section key={JSON.stringify(t)}>
        <div className="row">
          {detail && (
            <button aria-label={'Назад до об’єкта'} title={label} onClick={() => select(base(t))}>
              <ChevronLeft />
            </button>
          )}
          <h2>{title}</h2>
          <button title="Показати на карті" aria-label="Показати на карті" onClick={() => jump(t)}>
            <Scan />
          </button>
        </div>
        {vertex ? (
          <Coordinates point={vertex} change={(p) => edit(moveTo(doc, t, p))} />
        ) : t.edge !== undefined ? (
          <>
            {len(t.edge) > 0 ? (
              <Numeric
                label="Довжина сторони"
                value={len(t.edge)}
                positive
                change={(n) => edit(lengthen(doc, t, t.edge!, n, mode))}
              />
            ) : (
              <p>Розсуньте сусідні вершини.</p>
            )}
            {yard && (
              <>
                <label className="field">
                  Як змінити довжину
                  <select value={mode} onChange={(e) => setMode(e.target.value === 'side' ? 'side' : 'vertex')}>
                    <option value="side">Зсунути наступну сторону</option>
                    <option value="vertex">Зсунути кінцеву вершину</option>
                  </select>
                </label>
                <p>
                  {mode === 'side'
                    ? 'Обидва кінці наступної сторони змістяться разом. Прямокутник збереже форму.'
                    : 'Зміниться лише кінець вибраної сторони. Кут може змінитися.'}
                </p>
              </>
            )}
            <button
              className="outline-btn"
              onClick={() => edit(insert(doc, t, t.edge!), { ...base(t), vertex: t.edge! + 1 })}
            >
              <Plus />
              Додати вершину
            </button>
          </>
        ) : yard ? (
          <Field
            label="Назва двору"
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
              label="Підпис"
              value={item?.label ?? v?.car.label ?? ''}
              accept={(label) => {
                edit(item ? patchObject(doc, t, { label }) : patchCar(doc, t, { label }));
                return true;
              }}
            />
            {item && (
              <>
                <label className="field">
                  Тип
                  <select
                    value={item.kind}
                    onChange={(e) => edit(patchObject(doc, t, { kind: e.target.value as Kind }))}
                  >
                    {options
                      .filter((k) => kinds[k][0] === t.list)
                      .map((k) => (
                        <option key={k} value={k}>
                          {kinds[k][1]}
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
                      label="Ширина проїзду"
                      positive
                      value={openingWidth(item)}
                      change={(n) => edit(resizeOpening(doc, t, n))}
                    />
                    <p>Центр проїзду рухається вздовж межі двору.</p>
                  </>
                ) : (
                  <>
                    <div className="pair">
                      {width > 0 && (
                        <Numeric
                          label="Ширина"
                          positive
                          value={width}
                          change={(n) => edit(reshape(doc, t, resizePoints(shape, n, depth)))}
                        />
                      )}
                      {depth > 0 && (
                        <Numeric
                          label="Глибина"
                          positive
                          value={depth}
                          change={(n) => edit(reshape(doc, t, resizePoints(shape, width, n)))}
                        />
                      )}
                    </div>
                    {'path' in item && (
                      <Numeric
                        label="Товщина"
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
                  <Coordinates
                    point={v.position.center}
                    change={(center) => edit(patchCar(doc, t, {}, { center }))}
                  />
                ) : (
                  <p>Позиція авто не вказана.</p>
                )}
                <div className="pair">
                  <Numeric
                    label="Довжина"
                    positive
                    value={v.car.length}
                    change={(length) => edit(patchCar(doc, t, { length }))}
                  />
                  <Numeric
                    label="Ширина"
                    positive
                    value={v.car.width}
                    change={(width) => edit(patchCar(doc, t, { width }))}
                  />
                </div>
                {v.position && (
                  <>
                    <Numeric
                      label="Кут повороту"
                      unit="°"
                      value={v.position.headingDeg}
                      change={(headingDeg) => edit(patchCar(doc, t, {}, { headingDeg }))}
                    />
                    <p>Від вертикалі за годинниковою стрілкою.</p>
                  </>
                )}
              </>
            )}
          </>
        )}
        {canDelete && (
          <button className="delete" onClick={() => edit(remove(doc, t), vertex ? base(t) : boundary)}>
            <Trash2 />
            {vertex ? 'Видалити вершину' : 'Видалити об’єкт'}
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
            <h3>Вершини</h3>
            <h3>Сторони</h3>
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
  useEffect(() => {
    if (state.tool !== 'select') expand(false);
  }, [state.tool]);
  const item = findObject(doc, t);
  const title =
    t.vertex !== undefined
      ? 'Вершина ' + (t.vertex + 1)
      : t.edge !== undefined
        ? 'Сторона ' + (t.edge + 1)
        : item
          ? kinds[item.kind][1]
          : t.list === 'vehicles'
            ? 'Авто'
            : 'Контур двору';
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    showList(false);
    scroll.current?.scrollTo(0, 0);
  }, [t]);
  const creating = !doc.yard.boundary.vertices.length;
  return (
    <aside className={'inspector ' + (open ? 'expanded' : '')} aria-label="Панель властивостей">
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
          Властивості
        </button>
        <button
          aria-pressed={list}
          aria-label="Об’єкти"
          disabled={creating}
          onClick={() => {
            showList(!list);
            expand(window.matchMedia('(max-width:760px)').matches);
          }}
        >
          <Layers />
          <span>Об’єкти</span>
        </button>
      </div>
      <div className="scroll" ref={scroll}>
        {creating ? (
          <section>
            <h2>Контур двору</h2>
            <p>Поставте щонайменше три точки. Натисніть першу точку або Enter, щоб замкнути контур.</p>
            <p>З клавіатури рухайтеся стрілками, додавайте точки через Shift + Enter.</p>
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
