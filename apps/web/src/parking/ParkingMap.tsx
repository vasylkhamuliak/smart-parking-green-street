'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, ChevronDown, ChevronRight, Car, Layers, Users, Pencil, Plus, Search } from 'lucide-react';
import { ReviewNote } from '../editor/ReviewNote';
import {
  boundsOf,
  coveredSpaceIndex,
  carsOverlap,
  fitsYard,
  spaceState,
  parkingSpaces,
  vehicleFootprint,
  zoneHeading,
  type Placement,
} from '@spgs/yard';
import type { Account, AddCarRequest, JoinRequestPage, ParkingMark, StoredYard } from '@spgs/shared';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { AccountButton } from '../editor/AccountButton';
import { Dialog, useYardPages } from '../editor/Dialogs';
import { tapTarget, type Target } from './tap3d';
import { ParkingPlan } from './ParkingPlan';
import { Stage } from '../scene3d/Stage';
import { FirstCar, OfferPanel } from './OfferPanel';
import { useOffer, type Draft } from './use-offer';
import { useSeries } from './use-series';
import { SeriesPanel } from './SeriesPanel';
import { Turns } from './Turns';
import { ChooseCar, MarkDetails, ParkedCars, MyCars, useAge } from './sheets';
import { DEMO_SCOPE } from './demo-source';
import { lastCar, rememberYard } from './memory';
import { apiSource, useParking, type ParkingError, type ParkingSource } from './use-parking';

/** How long a stored mark can be taken back with one button. */
const UNDO_MS = 8000;
type Sheet =
  { kind: 'park'; draft: Draft } | { kind: 'mark'; id: string } | { kind: 'standing' | 'cars' | 'free' } | null;

/** The cabinet of a signed-in account, or the demo, which has none and keeps everything in the browser. */
export function ParkingMap(props: { yardId: string; account: Account } | { demo: ParkingSource }) {
  const account = 'account' in props ? props.account : undefined;
  const yardId = 'yardId' in props ? props.yardId : '';
  const demo = 'demo' in props ? props.demo : undefined;
  const source = useMemo(() => demo ?? apiSource(yardId), [demo, yardId]);
  const t = useTranslations('parking');
  const cabinet = useTranslations('cabinet');
  const locale = useLocale();
  const { yard, scene, state, failure, busy, reload, change } = useParking(source);
  const [sheet, setSheet] = useState<Sheet>(null);
  /** The car is being placed by hand, with the buttons that turn it. */
  const [placing, setPlacing] = useState(false);
  /** An administrator places cars one after another: every tap stores one. */
  const [inRow, setInRow] = useState(false);
  const returnToRow = useRef(false);
  /** A standing car that an administrator is moving: its mark and the new place. */
  const [moving, setMoving] = useState<(Placement & { id: string; length: number; width: number }) | null>(null);
  const [done, setDone] = useState<{ id: string; number: string | null } | null>(null);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [done]);
  const [error, setError] = useState<ParkingError | null>(null);
  const preference = account ? `parking:${account.id}:${yardId}` : DEMO_SCOPE;

  const layout = yard?.document.yard;
  const places = useMemo(() => (layout ? parkingSpaces(layout) : []), [layout]);
  const now = state ? Date.parse(state.now) : 0;
  const age = useAge(now);
  // Opening the application next time starts at this yard.
  const accountId = account?.id;
  const openedYard = yard?.id;
  useEffect(() => {
    if (accountId && openedYard) rememberYard(source.memory, accountId, openedYard);
  }, [source, accountId, openedYard]);
  const offer = useOffer({ yard: layout, spaces: places, state, memory: source.memory, scope: preference });

  const open = (next: Sheet) => {
    setError(null);
    setSheet(next);
  };
  const close = () => open(null);
  /** Runs one change, and leaves the sheet open with the reason when it is refused. */
  async function run(path: string, body: object, done: () => void, method?: string) {
    setError(null);
    const refused = await change(path, body, method);
    // A wrong value is shown next to its field by the form that sent it.
    if (refused && refused !== 'invalid_request') setError(refused);
    else if (!refused) done();
    return refused;
  }
  const addCar = (car: AddCarRequest) => run('cars', car, () => {});
  const series = useSeries(state?.marks ?? [], run, reload);

  if (!yard || !state || !layout)
    return (
      <Frame account={account}>
        <section className="start">
          {failure ? (
            <div>
              <p role="alert">{t(failure === 'notFound' ? 'notFound' : 'loadFailed')}</p>
              <button onClick={() => void reload()}>{t('retry')}</button>
            </div>
          ) : (
            <p role="status">{t('loading')}</p>
          )}
        </section>
      </Frame>
    );

  const spaceOf = (mark: Placement & { length: number; width: number }) => {
    const index = coveredSpaceIndex(places, vehicleFootprint(mark, mark));
    return index >= 0 ? String(places[index]?.label || index + 1) : null;
  };
  const titleOf = (mark: ParkingMark) => {
    if (mark.label) return mark.label;
    const number = spaceOf(mark);
    return number ? t('unknownAtSpace', { number }) : t('unknownAtPoint', { x: mark.center.x, y: mark.center.y });
  };
  const nameOf = (mark: ParkingMark) => {
    let label = titleOf(mark);
    if (mark.plate) label = `${label}, ${mark.plate}`;
    return mark.own ? t('mine', { label }) : label;
  };
  const marks = state.marks.map((mark) => ({
    ...mark,
    name: t('car', { label: nameOf(mark), age: age(mark.confirmedAt) }),
  }));
  const spaces = places.map((space) => ({ ...space, state: spaceState(space, state.marks) }));
  const free = spaces.filter((space) => space.state === 'free');
  const taken = spaces.filter((space) => space.state === 'taken').length;
  const counts = { free: free.length, taken, unknown: spaces.length - free.length - taken };
  const parkedCars = new Set(state.marks.map((mark) => mark.carId));
  // The car that is not in the yard yet comes first.
  const cars = [...state.cars].sort((a, b) => Number(parkedCars.has(a.id)) - Number(parkedCars.has(b.id)));
  // A mark without a car is an observation of somebody's car, not the car of the driver.
  const own = marks.filter((mark) => mark.own && mark.carId);
  const named = cars.filter((car) => car.label !== null);

  const { size } = offer;
  // By hand only the shown place counts; otherwise the suggestion stands in until another place is tapped.
  const draft = inRow || (placing && !offer.picked) ? null : offer.draft;
  // Someone else may have taken the car away while it was being moved.
  if (moving && !state.marks.some((mark) => mark.id === moving.id)) setMoving(null);
  // A moved car is drawn only at its new place, and does not stand in its own way.
  const standing = state.marks.filter((mark) => mark.id !== moving?.id);
  const placed = moving ?? (draft && { ...draft, length: size.length, width: size.width });
  const shape = placed && vehicleFootprint(placed, placed);
  const blocked =
    !!shape &&
    (!fitsYard(layout, shape) ||
      standing.some(
        (mark) =>
          mark.fresh &&
          (!!moving || !mark.carId || mark.carId !== offer.car?.id) &&
          carsOverlap(shape, vehicleFootprint(mark, mark)),
      ));
  const replaces = !!shape && standing.some((mark) => !mark.fresh && carsOverlap(shape, vehicleFootprint(mark, mark)));
  const numberAt = (place: Placement) => spaceOf({ ...place, length: size.length, width: size.width });
  const move = (next: Partial<Placement>) => draft && offer.pick({ ...draft, ...next });
  const turn = (degrees: number) => {
    if (moving) setMoving({ ...moving, headingDeg: (moving.headingDeg + degrees) % 360 });
    else if (draft) move({ headingDeg: (draft.headingDeg + degrees) % 360 });
  };
  /** The heading of the zone under a tapped point, else of the car as it was turned or last stood. */
  const at = (center: Placement['center']): Placement => ({
    center,
    headingDeg: zoneHeading(layout, center) ?? offer.picked?.headingDeg ?? offer.usual?.headingDeg ?? 0,
  });
  const moveDone = () =>
    run(`parking/${moving!.id}/move`, { ...moving!.center, headingDeg: moving!.headingDeg }, stopPlacing);
  const stopPlacing = () => {
    setMoving(null);
    setPlacing(false);
    offer.pick(null);
  };
  const startRow = () => {
    stopPlacing();
    setDone(null);
    setError(null);
    series.reset();
    setInRow(true);
  };

  const park = async (at: Draft, carId: string | null) => {
    setDone(null);
    const number = numberAt(at);
    const refused = await run(
      'parking',
      { id: at.id, carId, x: at.center.x, y: at.center.y, headingDeg: at.headingDeg },
      () => {
        if (carId) {
          offer.remember(carId, at);
          setDone({ id: at.id, number });
        }
        stopPlacing();
        close();
      },
    );
    // The place may be gone: the next offer comes from the reloaded yard.
    if (refused && !sheet) stopPlacing();
  };
  const chooseSpace = (index: number) => {
    const { center, headingDeg } = spaces[index]!;
    if (moving) {
      setMoving({ ...moving, center, headingDeg });
      return close();
    }
    // With a car of one's own to park the panel confirms; otherwise the dialog asks whose car it is.
    if (viewer) close();
    else if (offer.car) {
      offer.pick({ center, headingDeg });
      close();
    } else open({ kind: 'park', draft: { center, headingDeg, id: crypto.randomUUID() } });
  };
  const other = () => draft && open({ kind: 'park', draft });
  const ghost = placed ? { ...placed, blocked } : null;
  /** A tap on free ground chooses that point. */
  // An application administrator who is not a member parks nothing here.
  const viewer = yard.viewer;
  const ground = !!moving || (!viewer && (placing || inRow || !!offer.car));
  const pick = (target: Target) => {
    if (moving) {
      if ('point' in target) setMoving({ ...moving, center: target.point });
      else if ('space' in target) chooseSpace(target.space);
    } else if ('mark' in target) {
      const mark = state.marks.find((item) => item.id === target.mark)!;
      // In a row, a tap on an old car without a name says that a car stands there now.
      if (inRow && !mark.fresh && !mark.label && fitsYard(layout, vehicleFootprint(mark, mark))) series.store(mark);
      else open({ kind: 'mark', id: mark.id });
    } else if (inRow) {
      if ('space' in target) series.store(spaces[target.space]!);
      else {
        const { point } = target;
        series.store({ center: point, headingDeg: zoneHeading(layout, point) ?? series.heading ?? 0 });
      }
    } else if ('space' in target) chooseSpace(target.space);
    else {
      offer.pick(at(target.point));
      setPlacing(true);
    }
  };
  // The same rules as on the plan: while placing, a space is ground like any other.
  const tap3d = (pointAt: (height: number) => Placement['center'] | null) => {
    const open =
      placing || moving ? [] : spaces.flatMap((space, index) => (space.state === 'free' ? { ...space, index } : []));
    const target = tapTarget(pointAt, standing, open);
    if (target && (ground || !('point' in target))) pick(target);
  };
  const chosen = sheet?.kind === 'mark' ? marks.find((mark) => mark.id === sheet.id) : undefined;

  return (
    <Frame account={account} yard={yard}>
      {failure && (
        <p className="parking-offline" role="alert">
          {t('offline', { time: new Date(now).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
        </p>
      )}
      <ReviewNote
        yardId={yard.id}
        review={yard.review}
        reason={yard.reviewNote}
        viewer={viewer}
        manages={yard.role === 'ADMIN'}
      />
      {account && (yard.role === 'ADMIN' || account.appAdmin) && <Waiting yardId={yard.id} />}
      <Stage
        yard={layout}
        scene={scene}
        cars={standing}
        free={free}
        ghost={ghost}
        onTap={tap3d}
        panel={(switcher) => (
          <section className="parking-panel">
            {placing || moving ? (
              <>
                <div className="placement-status">
                  <p role="status">
                    {blocked ? t('blocked') : replaces ? t('replaces') : t(moving ? 'movePlace' : 'place')}
                  </p>
                  {switcher}
                </div>
                <Turns disabled={!placed} turn={turn} />
                {moving && error && <p role="alert">{t(error)}</p>}
                <div className="row">
                  <div className="spacer" />
                  {/* A change that is already sent cannot be cancelled. */}
                  <button disabled={busy} onClick={stopPlacing}>
                    {t('cancel')}
                  </button>
                  <button
                    className="primary"
                    disabled={!placed || blocked || busy}
                    onClick={() => {
                      if (moving) void moveDone();
                      else if (draft && offer.car) void park(draft, offer.car.id);
                      else if (draft) other();
                    }}
                  >
                    {t(moving ? 'moveHere' : offer.car ? 'parkNow' : 'parkHere')}
                  </button>
                </div>
              </>
            ) : inRow ? (
              <SeriesPanel
                series={series}
                error={error}
                switcher={switcher}
                done={() => {
                  returnToRow.current = true;
                  setError(null);
                  setInRow(false);
                }}
              />
            ) : (
              <>
                <div className="parking-summary">
                  {spaces.length ? (
                    <button
                      className="free-count"
                      disabled={!counts.free}
                      aria-haspopup="dialog"
                      onClick={() => open({ kind: 'free' })}
                    >
                      <strong>{counts.free}</strong> {t('freeCount', { free: counts.free, total: spaces.length })}
                      {counts.free > 0 && <ChevronDown />}
                    </button>
                  ) : (
                    <p>{t('noSpaces')}</p>
                  )}
                  {switcher}
                  <ul className="legend">
                    {(['free', 'taken', 'unknown'] as const).map((item) => (
                      <li key={item} className={item}>
                        {t(item)} <b>{counts[item]}</b>
                      </li>
                    ))}
                  </ul>
                </div>
                {done && (
                  <div className="parking-done" role="status">
                    <span>{done.number ? t('savedAtSpace', { number: done.number }) : t('saved')}</span>
                    <button
                      disabled={busy}
                      onClick={() => void run(`parking/${done.id}/leave`, {}, () => setDone(null))}
                    >
                      {t('undo')}
                    </button>
                  </div>
                )}
                {!viewer && !state.cars.length && !sheet && <FirstCar busy={busy} add={addCar} />}
                {!viewer && (
                  <OfferPanel
                    offer={offer}
                    numberAt={numberAt}
                    usualNumber={offer.usual && numberAt(offer.usual)}
                    blocked={blocked}
                    busy={busy}
                    park={() => draft && offer.car && void park(draft, offer.car.id)}
                    other={other}
                  />
                )}
                {own.map((mark) => (
                  <div key={mark.id} className="parking-own">
                    <button onClick={() => open({ kind: 'mark', id: mark.id })}>
                      <span>{nameOf(mark)}</span>
                      <small>{mark.fresh ? age(mark.confirmedAt) : t('stale')}</small>
                    </button>
                    {mark.canConfirm && (
                      <button
                        className="outline-btn"
                        disabled={busy}
                        onClick={() => void run(`parking/${mark.id}/confirm`, {}, () => {})}
                      >
                        {t('still')}
                      </button>
                    )}
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => void run(`parking/${mark.id}/leave`, {}, () => {})}
                    >
                      {t('leave')}
                    </button>
                  </div>
                ))}
                {error && !sheet && <p role="alert">{t(error)}</p>}
                <nav className="parking-links">
                  <button onClick={() => open({ kind: 'standing' })}>
                    <Users />
                    {t('standing')}
                    <ChevronRight />
                  </button>
                  {!viewer && (
                    <button onClick={() => open({ kind: 'cars' })}>
                      <Car />
                      {t('cars')}
                      <ChevronRight />
                    </button>
                  )}
                </nav>
                <div className="row">
                  {account && yard.role === 'ADMIN' && (
                    <Link className="access-link" href={`/yards/${yardId}/manage`}>
                      {cabinet('manage')}
                    </Link>
                  )}
                  <div className="spacer" />
                  {!viewer && (
                    <button
                      className={offer.car || spaces.length ? 'outline-btn park' : 'primary park'}
                      onClick={(event) => {
                        setError(null);
                        const { minX, minY, width, depth } = boundsOf(layout.boundary.vertices);
                        // A keyboard cannot tap the map, so its car starts in the middle and is moved from there.
                        offer.pick(event.detail === 0 ? at({ x: minX + width / 2, y: minY + depth / 2 }) : null);
                        setPlacing(true);
                      }}
                    >
                      {t('manual')}
                    </button>
                  )}
                </div>
                {!viewer && yard.role === 'ADMIN' && (
                  <button
                    className="outline-btn"
                    ref={(node) => {
                      if (node && returnToRow.current) {
                        node.focus();
                        returnToRow.current = false;
                      }
                    }}
                    onClick={startRow}
                  >
                    <Plus />
                    {t('series')}
                  </button>
                )}
              </>
            )}
          </section>
        )}
      >
        <ParkingPlan
          yard={layout}
          scene={scene}
          spaces={spaces}
          marks={marks.filter((mark) => mark.id !== moving?.id)}
          ghost={ghost}
          placing={placing || !!moving}
          ground={ground}
          pick={pick}
          nudge={(dx, dy) => {
            if (moving) return setMoving({ ...moving, center: { x: moving.center.x + dx, y: moving.center.y + dy } });
            if (!draft) return;
            move({ center: { x: draft.center.x + dx, y: draft.center.y + dy } });
            setPlacing(true);
          }}
        />
      </Stage>
      {sheet?.kind === 'free' && (
        <Dialog title={t('freeSpaces')} close={close}>
          <div className="free-spaces">
            {spaces.map(
              (space, index) =>
                space.state === 'free' && (
                  <button key={space.id ?? index} className="outline-btn" onClick={() => chooseSpace(index)}>
                    {t('spotShort', { number: space.label || index + 1 })}
                    {space.kind !== 'standard' && <small>{t(space.kind)}</small>}
                  </button>
                ),
            )}
          </div>
        </Dialog>
      )}
      {sheet?.kind === 'park' && (
        <ChooseCar
          last={lastCar(source.memory, preference)}
          cars={named}
          parked={parkedCars}
          busy={busy}
          error={error}
          close={close}
          park={(carId) => void park(sheet.draft, carId)}
          add={addCar}
        />
      )}
      {chosen && (
        <MarkDetails
          key={chosen.id}
          mark={chosen}
          title={titleOf(chosen)}
          space={spaceOf(chosen)}
          age={age(chosen.confirmedAt)}
          car={state.cars.find((car) => car.id === chosen.carId)}
          contact={state.contact}
          changeCar={(body) => run(`cars/${chosen.carId}`, body, () => {}, 'PUT')}
          saveContact={(body) => run('contact', { ...body, told: true }, () => {}, 'PUT')}
          busy={busy}
          error={error}
          close={close}
          act={(action) => void run(`parking/${chosen.id}/${action}`, {}, close)}
          move={() => {
            const { id, center, headingDeg, length, width } = chosen;
            stopPlacing();
            setMoving({ id, center, headingDeg, length, width });
            close();
          }}
        />
      )}
      {sheet?.kind === 'standing' && (
        <ParkedCars
          close={close}
          open={(id) => open({ kind: 'mark', id })}
          marks={state.marks.map((mark) => {
            const number = mark.label ? spaceOf(mark) : null;
            const when = mark.fresh ? age(mark.confirmedAt) : `${age(mark.confirmedAt)}, ${t('unknown')}`;
            return {
              id: mark.id,
              name: mark.own ? t('mine', { label: titleOf(mark) }) : titleOf(mark),
              plate: mark.plate,
              detail: number ? `${t('spotShort', { number })}, ${when}` : when,
            };
          })}
        />
      )}
      {sheet?.kind === 'cars' && (
        <MyCars
          cars={state.cars.map((car) => {
            const mark = state.marks.find((item) => item.carId === car.id);
            const number = mark && spaceOf(mark);
            return { ...car, status: number ? t('atSpot', { number }) : t(mark ? 'inYard' : 'away') };
          })}
          busy={busy}
          error={error}
          close={close}
          add={addCar}
          changeCar={(carId, body) => run(`cars/${carId}`, body, () => {}, 'PUT')}
          contact={state.contact}
          saveContact={(contact) => run('contact', { ...contact, told: true }, () => {}, 'PUT')}
          remove={(carId) => void run('cars/' + carId, {}, () => {}, 'DELETE')}
        />
      )}
    </Frame>
  );
}

/** Who waits to join, for those who decide. Nothing is shown while nobody waits. */
function Waiting({ yardId }: { yardId: string }) {
  const t = useTranslations('joinRequests');
  const [pending, setPending] = useState(0);
  useEffect(() => {
    let current = true;
    const load = () =>
      fetch(`/api/yards/${encodeURIComponent(yardId)}/join-requests?limit=1`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : response.status < 500 ? { pending: 0 } : Promise.reject()))
        .then((page: Pick<JoinRequestPage, 'pending'>) => current && setPending(page.pending))
        // The map works without this note, which comes back with the next look.
        .catch(() => {});
    void load();
    window.addEventListener('focus', load);
    return () => {
      current = false;
      window.removeEventListener('focus', load);
    };
  }, [yardId]);
  if (!pending) return null;
  return (
    <div className="review-note">
      <Link className="public-action" href={`/yards/${yardId}/manage`}>
        {t('count', { count: pending })}
      </Link>
    </div>
  );
}

/** The name of the yard, which opens the other yards of the account. */
function YardSwitch({ yard }: { yard: StoredYard }) {
  const t = useTranslations('yards');
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* The picker stays outside the heading, so that it does not take the heading's type. */}
      <h1>
        <button className="yard-switch" title={t('title')} aria-label={t('title')} onClick={() => setOpen(true)}>
          <span>{yard.document.yard.name}</span>
          <ChevronDown />
        </button>
      </h1>
      {open && <YardPicker current={yard.id} close={() => setOpen(false)} />}
    </>
  );
}

function YardPicker({ current, close }: { current: string; close: () => void }) {
  const t = useTranslations();
  const { yards, error, after, pending, load } = useYardPages();
  return (
    <Dialog title={t('yards.title')} close={close}>
      <ul className="mark-list">
        {yards?.map((item) => (
          <li key={item.id}>
            <Link
              className="access-link"
              href={'/yards/' + item.id}
              aria-current={item.id === current ? 'page' : undefined}
              onClick={close}
            >
              <span>
                {item.name}
                {item.review !== 'APPROVED' && <small>{t(`review.badge.${item.review}`)}</small>}
              </span>
              {item.id === current ? <Check /> : <ChevronRight />}
            </Link>
          </li>
        ))}
      </ul>
      <Link className="public-action" href="/yards/find">
        <Search />
        {t('find.title')}
      </Link>
      <Link className="public-action" href="/yards/new">
        <Plus />
        {t('start.create')}
      </Link>
      {pending && <p role="status">{t('app.loading')}</p>}
      {error && <p role="alert">{t('yards.failed')}</p>}
      {(error || after) && (
        <button disabled={pending} onClick={load}>
          {error ? t('app.retry') : t('yards.more')}
        </button>
      )}
    </Dialog>
  );
}

function Frame({
  account,
  yard,
  children,
}: {
  account?: Account | undefined;
  yard?: StoredYard;
  children: React.ReactNode;
}) {
  const t = useTranslations('parking');
  const status = useTranslations('status');
  const edit = account ? yard && `/yards/${yard.id}/edit` : '/demo/edit';
  return (
    <main className="parking">
      <header>
        <Link className="brand" href="/" aria-label={'Green Street'}>
          <Layers />
        </Link>
        {yard && account ? <YardSwitch yard={yard} /> : <h1>{yard?.document.yard.name}</h1>}
        <div className="spacer" />
        {!account && (
          <span className="status" role="status" title={status('demo')}>
            <b />
            <span>{status('demo')}</span>
          </span>
        )}
        {yard?.role === 'ADMIN' && edit && (
          <Link className="access-link" href={edit} aria-label={t('edit')} title={t('edit')}>
            <Pencil className="lucide" />
          </Link>
        )}
        <ThemeSwitch />
        <LanguageSwitch />
        {account && <AccountButton account={account} {...(yard && { yardId: yard.id })} />}
      </header>
      {children}
    </main>
  );
}
