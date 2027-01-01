import { useMemo, useState } from 'react';
import { CAR_SIZES, offerPlace, type MapSpace, type Placement, type Yard } from '@spgs/yard';
import type { ParkingState, YardCar } from '@spgs/shared';
import { lastCar, lastPlace, rememberParking, type Memory } from './memory';

/** A new mark keeps its id until it is stored, so a repeated tap cannot park twice. */
export type Draft = Placement & { id: string };

interface Input {
  yard: Yard | undefined;
  spaces: MapSpace[];
  state: ParkingState | null;
  memory: Memory;
  scope: string;
}

/** Which of the own cars to park, and where to suggest it. */
export function useOffer({ yard, spaces, state, memory, scope }: Input) {
  const [chosen, choose] = useState<string | null>(null);
  const [picked, pick] = useState<Placement | null>(null);
  /** Grows with each stored mark, so the same place offered again is a new mark. */
  const [stored, setStored] = useState(0);

  const cars = state?.cars ?? [];
  const parked = new Set(state?.marks.map((mark) => mark.carId));
  const away = cars.filter((car) => !parked.has(car.id));
  const preferred = chosen ?? lastCar(memory, scope);
  // The car used last stays chosen while it stands in the yard: another one is not offered unasked.
  const selected: YardCar | undefined = cars.find((car) => car.id === preferred) ?? away[0];
  const car = selected && !parked.has(selected.id) ? selected : undefined;

  const usual = car ? lastPlace(memory, scope, car.id) : null;
  const suggested = car && yard ? offerPlace(yard, spaces, car, state!.marks, usual) : null;
  const place = picked ?? suggested;
  const key = place ? `${stored}:${car?.id}:${place.center.x}:${place.center.y}:${place.headingDeg}` : '';
  // The key holds everything that makes this another mark.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const draft = useMemo(() => (place ? { ...place, id: crypto.randomUUID() } : null), [key]);

  return {
    car,
    /** Own cars that are not in the yard. */
    away,
    size: car ?? CAR_SIZES.medium,
    usual,
    draft,
    picked,
    moved: !!suggested && !!usual && suggested !== usual,
    pick,
    choose,
    remember(carId: string, at: Placement) {
      rememberParking(memory, scope, carId, at);
      choose(carId);
      pick(null);
      setStored((count) => count + 1);
    },
  };
}
export type Offer = ReturnType<typeof useOffer>;
