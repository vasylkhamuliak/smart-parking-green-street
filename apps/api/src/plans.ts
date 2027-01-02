import { sketchOf, type Yard, type YardSketch } from '@spgs/yard';
import type { Prisma } from '../generated/prisma/client.ts';

/** A larger stored plan is not read for a list. */
const PLAN_LIMIT = 200_000;

/** The current plans, by yard. A plan was checked when it was saved. */
export async function plans(
  client: Pick<Prisma.TransactionClient, '$queryRaw'>,
  yardIds: string[],
): Promise<Map<string, Yard>> {
  if (!yardIds.length) return new Map();
  const rows = await client.$queryRaw<{ id: string; layout: Yard }[]>`
    SELECT yards.id, layout FROM yards JOIN layout_versions ON yard_id = yards.id AND layout_versions.revision = yards.revision
    WHERE yards.id = ANY(${yardIds}::uuid[]) AND octet_length(layout::text) <= ${PLAN_LIMIT}`;
  return new Map(rows.map(({ id, layout }) => [id, layout]));
}

/** Small drawings of the current plans, by yard. */
export async function sketches(...from: Parameters<typeof plans>): Promise<Map<string, YardSketch>> {
  return new Map(
    [...(await plans(...from))].flatMap(([id, layout]) => {
      const sketch = sketchOf(layout);
      return sketch ? [[id, sketch] as const] : [];
    }),
  );
}
