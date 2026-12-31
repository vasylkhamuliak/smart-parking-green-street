import { Injectable } from '@nestjs/common';
import type { YardPhotoState, YardSceneState } from '@spgs/shared';
import { parseYardDocument, parseYardScene, type Yard } from '@spgs/yard';
import type { Prisma, YardPhoto } from '../../generated/prisma/client.ts';
import { Database } from '../database.ts';
import { readPhoto, readScene } from '../envelope.ts';
import { RequestError, notFound } from '../errors.ts';

const photoState = (row: YardPhoto | null): YardPhotoState => ({
  photo: row && {
    image: Buffer.from(row.image).toString('base64'),
    width: row.width,
    height: row.height,
    placement: { x: row.x, y: row.y, metresPerPixel: row.metresPerPixel, rotationDeg: row.rotationDeg },
  },
});

/** The last write wins: one administrator edits the look of a yard. */
@Injectable()
export class SceneService {
  constructor(private readonly database: Database) {}

  private async plan(yardId: string): Promise<Yard> {
    const row = await this.database.client.layoutVersion.findFirst({
      where: { yardId },
      orderBy: { revision: 'desc' },
      select: { layout: true },
    });
    const result = parseYardDocument({ yard: row?.layout });
    if (!result.ok) throw new RequestError(500, 'internal', 'Internal error');
    return result.document.yard;
  }

  async scene(yardId: string): Promise<YardSceneState> {
    const row = await this.database.client.yardScene.findUnique({ where: { yardId } });
    if (!row) return { scene: null, warnings: [] };
    const result = parseYardScene(row.scene, await this.plan(yardId));
    if (!result.ok) throw new RequestError(500, 'internal', 'Internal error');
    return { scene: result.scene, warnings: result.warnings };
  }

  async storeScene(yardId: string, body: unknown): Promise<YardSceneState> {
    const { scene, warnings } = readScene(body, await this.plan(yardId));
    const json = scene as unknown as Prisma.InputJsonObject;
    await this.database.client.yardScene.upsert({
      where: { yardId },
      create: { yardId, scene: json },
      update: { scene: json },
    });
    return { scene, warnings };
  }

  async removeScene(yardId: string): Promise<YardSceneState> {
    await this.database.client.yardScene.deleteMany({ where: { yardId } });
    return { scene: null, warnings: [] };
  }

  async photo(yardId: string): Promise<YardPhotoState> {
    return photoState(await this.database.client.yardPhoto.findUnique({ where: { yardId } }));
  }

  async storePhoto(yardId: string, body: unknown): Promise<YardPhotoState> {
    const { placement, jpeg } = readPhoto(body);
    const picture = jpeg && { image: jpeg.data, width: jpeg.width, height: jpeg.height };
    if (picture) {
      const create = { yardId, ...picture, ...placement };
      return photoState(await this.database.client.yardPhoto.upsert({ where: { yardId }, create, update: create }));
    }
    const [row] = await this.database.client.yardPhoto.updateManyAndReturn({ where: { yardId }, data: placement });
    if (!row) throw notFound();
    return photoState(row);
  }

  async removePhoto(yardId: string): Promise<YardPhotoState> {
    await this.database.client.yardPhoto.deleteMany({ where: { yardId } });
    return { photo: null };
  }
}
