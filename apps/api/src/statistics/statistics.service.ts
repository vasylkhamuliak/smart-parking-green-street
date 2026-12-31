import { Injectable } from '@nestjs/common';
import type { StatisticsHour, StatisticsMetric, YardStatistics } from '@spgs/shared';
import { CAR_SIZES, coveredSpaceIndex, parkingSpaces, vehicleFootprint, type Yard } from '@spgs/yard';
import { Database } from '../database.ts';
import { notFound } from '../errors.ts';

const blank = (day: string, status: 'suppressed' | 'unavailable'): YardStatistics => ({
  status,
  day,
  timezone: 'Europe/Kyiv',
  hours: [],
  meanSessionMinutes: null,
});

const metric = (value: unknown): value is StatisticsMetric => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    ['occupiedMinutes', 'unknownMinutes', 'coverage', 'averageOccupied'].every(
      (key) => typeof item[key] === 'number' && Number.isFinite(item[key]) && item[key] >= 0,
    ) && (item.coverage as number) <= 1
  );
};

function validResponse(value: unknown, day: string, spaces: string[]): value is YardStatistics {
  if (!value || typeof value !== 'object') return false;
  const result = value as Record<string, unknown>;
  if (result.status !== 'ok' || result.day !== day || result.timezone !== 'Europe/Kyiv' || !Array.isArray(result.hours))
    return false;
  if (result.hours.length < 23 || result.hours.length > 25) return false;
  if (
    result.meanSessionMinutes !== null &&
    (typeof result.meanSessionMinutes !== 'number' || !Number.isFinite(result.meanSessionMinutes))
  )
    return false;
  return result.hours.every(
    (hour: StatisticsHour) =>
      typeof hour.start === 'string' &&
      typeof hour.localHour === 'string' &&
      typeof hour.offsetMinutes === 'number' &&
      hour.durationMinutes === 60 &&
      metric(hour.yard) &&
      hour.spaces &&
      typeof hour.spaces === 'object' &&
      Object.keys(hour.spaces).length === spaces.length &&
      spaces.every((space) => metric(hour.spaces[space])),
  );
}

@Injectable()
export class Statistics {
  constructor(private readonly database: Database) {}

  async get(yardId: string, day: string): Promise<YardStatistics> {
    const layout = await this.database.client.layoutVersion.findFirst({
      where: { yardId },
      orderBy: { revision: 'desc' },
      select: { layout: true },
    });
    if (!layout) throw notFound();
    const plan = layout.layout as unknown as Yard;
    // The same spaces as on the map: drawn in the plan, or computed from its allowed zones.
    const spaces = parkingSpaces(plan);
    if (spaces.length < 5) return blank(day, 'suppressed');
    const tokens = spaces.map((_, index) => `space-${index + 1}`);
    const anchor = new Date(day + 'T00:00:00Z');
    const to = new Date(anchor.getTime() + 2 * 86_400_000);
    const from = new Date(to.getTime() - 30 * 86_400_000);
    const rows = await this.database.client.parkingSession.findMany({
      where: { yardId, startedAt: { lt: to }, OR: [{ endedAt: null }, { endedAt: { gt: from } }] },
      select: {
        spaceId: true,
        x: true,
        y: true,
        headingDeg: true,
        car: { select: { length: true, width: true } },
        startedAt: true,
        endedAt: true,
        confirmedAt: true,
        reportedById: true,
      },
      orderBy: { startedAt: 'asc' },
      take: 10_001,
    });
    if (rows.length > 10_000) return blank(day, 'unavailable');
    const reporters = new Set(
      rows
        .filter((row) => row.startedAt >= from && row.startedAt < to)
        .map((row) => row.reportedById)
        .filter(Boolean),
    );
    if (reporters.size < 5) return blank(day, 'suppressed');
    const url = process.env.SPGS_ANALYTICS_URL;
    if (!url) return blank(day, 'unavailable');
    const now = new Date();
    // A computed space has no ID to store, so the position of the car tells which one it took.
    const tokenOf = ({ spaceId, x, y, headingDeg, car }: (typeof rows)[number]) => {
      let index = spaceId ? spaces.findIndex((space) => space.id === spaceId) : -1;
      if (!plan.parkingSpaces?.length && x !== null && y !== null && headingDeg !== null) {
        const shape = vehicleFootprint(car ?? CAR_SIZES.medium, { center: { x, y }, headingDeg });
        index = coveredSpaceIndex(spaces, shape);
      }
      return tokens[index] ?? null;
    };
    const intervals = rows.flatMap((row) => {
      const end = row.endedAt && row.endedAt < now ? row.endedAt : now;
      if (end <= row.startedAt) return [];
      return [
        {
          space_id: tokenOf(row),
          start: row.startedAt.toISOString(),
          end: end.toISOString(),
          confirmed_at: row.confirmedAt.toISOString(),
          completed: row.endedAt !== null && row.endedAt <= now,
        },
      ];
    });
    try {
      const response = await fetch(new URL('/summaries', url), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day, timezone: 'Europe/Kyiv', spaces: tokens, intervals }),
        signal: AbortSignal.timeout(1500),
      });
      if (!response.ok || Number(response.headers.get('content-length')) > 1_000_000) return blank(day, 'unavailable');
      const result: unknown = await response.json();
      return validResponse(result, day, tokens) ? result : blank(day, 'unavailable');
    } catch {
      return blank(day, 'unavailable');
    }
  }
}
