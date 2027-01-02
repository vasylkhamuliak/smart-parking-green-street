import { sketchOf, type Yard, type YardSketch } from '@spgs/yard';
import type { PrismaClient } from '../../generated/prisma/client.ts';

/** A larger stored plan is not read for a list. */
const PLAN_LIMIT = 200_000;

/** Small drawings of the current plans, by yard. A plan was checked when it was saved. */
export async function sketches(client: PrismaClient, yardIds: string[]): Promise<Map<string, YardSketch>> {
  if (!yardIds.length) return new Map();
  const rows = await client.$queryRaw<{ id: string; layout: Yard }[]>`
    SELECT yards.id, layout FROM yards JOIN layout_versions ON yard_id = yards.id AND layout_versions.revision = yards.revision
    WHERE yards.id = ANY(${yardIds}::uuid[]) AND octet_length(layout::text) <= ${PLAN_LIMIT}`;
  return new Map(
    rows.flatMap(({ id, layout }) => {
      const sketch = sketchOf(layout);
      return sketch ? [[id, sketch] as const] : [];
    }),
  );
}
