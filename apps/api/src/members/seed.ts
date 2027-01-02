/**
 * Fictional accounts, requests, yards, cars and parking history for trying the local application by hand.
 * It writes only rows with its own ids and `@seed.example.test` emails, and a repeated run replaces them.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parkingSpaces, type Yard } from '@spgs/yard';
import type { Prisma } from '../../generated/prisma/client.ts';
import { Database } from '../database.ts';
import { hashPassword } from './credentials.ts';

// Set only by the development compose file, so a server or a test stack cannot be filled by mistake.
if (process.env.SPGS_SEED !== 'allowed') {
  process.stderr.write('Seeding is only for the local development stack.\n');
  process.exit(1);
}

const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(import.meta.resolve(name)), 'utf8')) as T;
const demo = fixture<{ yard: Yard }>('@spgs/yard/demo.json').yard;
const scene = fixture<Prisma.InputJsonValue>('@spgs/yard/demo-scene.json');

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const email = (login: string) => `${login}@seed.example.test`;

/** login, name, phone, car */
const people = [
  ['admin', 'Вигаданий Суперадмін', null, null],
  ['olha', 'Ольга Вигадана', '+38 000 000 00 01', 'Білий кросовер'],
  ['petro', 'Петро Приклад', '+38 000 000 00 02', 'Сірий седан'],
  ['iryna', 'Ірина Тестова', '+38 000 000 00 03', 'Синій хетчбек'],
  ['andrii', 'Андрій Уявний', '+38 000 000 00 04', 'Чорний універсал'],
  ['sofiia', 'Софія Зразкова', null, 'Червоний компакт'],
  ['maksym', 'Максим Видуманий', '+38 000 000 00 06', 'Зелений пікап'],
  ['daryna', 'Дарина Демо', null, 'Жовте міні'],
  ['bohdan', 'Богдан Перевірка', null, 'Срібний ліфтбек'],
  ['kateryna', 'Катерина Заявниця', null, null],
  ['taras', 'Тарас Відхилений', null, null],
] as const;
type Login = (typeof people)[number][0];

const yards = [
  { id: '5eed0000-0000-4000-8000-000000000001', name: 'Тестовий двір «Липовий»', owner: 'olha' },
  {
    id: '5eed0000-0000-4000-8000-000000000002',
    name: 'Тестовий двір «Кленовий», довга назва біля парку',
    owner: 'petro',
  },
] as const;
/** Yards that wait for the application administrator, or were rejected. */
const reviewed = [
  { id: '5eed0000-0000-4000-8000-000000000003', name: 'Тестовий двір «Дубовий»', owner: 'kateryna', review: 'PENDING' },
  { id: '5eed0000-0000-4000-8000-000000000004', name: 'Тестовий двір «Вербовий»', owner: 'taras', review: 'REJECTED' },
] as const;

const password = process.env.SPGS_SEED_PASSWORD || randomBytes(9).toString('base64url');
const database = new Database();
try {
  const passwordHash = await hashPassword(password);
  await database.client.$transaction(async (tx) => {
    const yardIds = [...yards, ...reviewed].map((yard) => yard.id);
    await tx.parkingSession.deleteMany({ where: { yardId: { in: yardIds } } });
    await tx.car.deleteMany({ where: { yardId: { in: yardIds } } });
    await tx.yard.deleteMany({ where: { id: { in: yardIds } } });
    await tx.user.deleteMany({ where: { email: { endsWith: '@seed.example.test' } } });

    const now = Date.now();
    const ids = new Map<Login, string>();
    for (const [login, name, phone] of people) {
      const id = randomUUID();
      ids.set(login, id);
      await tx.user.create({
        data: {
          id,
          username: email(login),
          email: email(login),
          name,
          phone,
          phoneTold: true,
          passwordHash,
          isAdmin: login === 'admin',
        },
      });
    }

    const residents = people.filter(([, , , car]) => car);
    // The accounts that already administer the application also get to see the seeded yards.
    const owners = await tx.user.findMany({
      where: { isAdmin: true, email: null },
      select: { id: true },
    });
    for (const { id, name, owner } of yards) {
      const layout: Yard = { ...demo, id, name };
      await tx.yard.create({ data: { id, name, revision: 1, creatorId: ids.get(owner)!, review: 'APPROVED' } });
      await tx.layoutVersion.create({
        data: { yardId: id, revision: 1, layout: layout as unknown as Prisma.InputJsonValue },
      });
      await tx.yardScene.create({ data: { yardId: id, scene } });
      await tx.membership.createMany({
        data: [
          ...residents.map(([login, , phone]) => ({
            yardId: id,
            userId: ids.get(login)!,
            role: login === owner ? ('ADMIN' as const) : ('RESIDENT' as const),
            sharePhone: !!phone,
          })),
          ...owners.map((user) => ({ yardId: id, userId: user.id, role: 'ADMIN' as const })),
        ],
      });
    }

    for (const { id, name, owner, review } of reviewed) {
      const userId = ids.get(owner)!;
      const layout: Yard = { ...demo, id, name };
      await tx.yard.create({
        data: {
          id,
          name,
          revision: 1,
          creatorId: userId,
          review,
          reviewRequestedAt: new Date(now - HOUR),
          reviewedAt: review === 'PENDING' ? null : new Date(now),
          address: 'вул. Вигадана, 1',
        },
      });
      await tx.layoutVersion.create({
        data: { yardId: id, revision: 1, layout: layout as unknown as Prisma.InputJsonValue },
      });
      await tx.membership.create({ data: { yardId: id, userId, role: 'ADMIN' } });
    }

    // The first yard is busy and has a month of history. The second one stays almost empty.
    const yardId = yards[0].id;
    const spaces = parkingSpaces({ ...demo, id: yardId });
    const cars = new Map<Login, string>();
    for (const [index, [login, , , label]] of residents.entries()) {
      const id = randomUUID();
      cars.set(login, id);
      await tx.car.create({
        data: { yardId, id, label, plate: `DEMO ${100 + index}`, length: 4.5, width: 1.8, ownerId: ids.get(login)! },
      });
    }
    const session = (login: Login, space: number, startedAt: number, endedAt: number | null) => {
      const { id: spaceId, center, headingDeg } = spaces[space % spaces.length]!;
      return {
        yardId,
        layoutRevision: 1,
        carId: cars.get(login)!,
        spaceId: spaceId ?? null,
        x: center.x,
        y: center.y,
        headingDeg,
        reportedById: ids.get(login)!,
        startedAt: new Date(startedAt),
        confirmedAt: new Date(startedAt),
        endedAt: endedAt === null ? null : new Date(endedAt),
      };
    };
    const history = [];
    for (let day = 30; day >= 1; day--)
      for (const [index, [login]] of residents.entries()) {
        if ((day + index) % 4 === 0) continue;
        const start = now - day * DAY + index * HOUR;
        history.push(session(login, index, start, start + (2 + ((day + index) % 7)) * HOUR));
      }
    // Parked now: some just arrived, one long ago and so of unknown state. Two residents are away.
    const parked = residents
      .slice(0, -2)
      .map(([login], index) => session(login, index * 3, now - (index === 0 ? 20 * HOUR : (index * HOUR) / 2), null));
    await tx.parkingSession.createMany({ data: [...history, ...parked] });
  });

  process.stdout.write(
    `Test data is ready. Password of every account: ${password}\n` +
      `  ${email('admin')}  administrator of the application\n` +
      `  ${email('olha')}  administrator of the first yard\n` +
      `  ${email('iryna')}  resident\n` +
      `  ${email('kateryna')}  has a yard that waits for review\n`,
  );
} catch (error) {
  process.stderr.write(`Seeding failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exitCode = 1;
} finally {
  await database.onModuleDestroy();
}
