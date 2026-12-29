import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import type { StoredYard, YardListItem } from '@spgs/shared';
import { readId } from './envelope.ts';
import { YardsService } from './yards.service.ts';

@Controller('yards')
export class YardsController {
  private readonly yards: YardsService;

  constructor(yards: YardsService) {
    this.yards = yards;
  }

  @Get()
  list(): Promise<YardListItem[]> {
    return this.yards.list();
  }

  @Post()
  create(@Body() body: unknown): Promise<StoredYard> {
    return this.yards.create(body);
  }

  @Get(':id')
  get(@Param('id') id: string): Promise<StoredYard> {
    return this.yards.get(readId(id));
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown): Promise<StoredYard> {
    return this.yards.update(readId(id), body);
  }
}
