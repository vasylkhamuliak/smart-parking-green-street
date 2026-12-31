import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanJpeg } from '../../src/scene/jpeg.ts';

const segment = (marker: number, data: number[]) => [0xff, marker, 0, data.length + 2, ...data];
const text = (value: string) => [...Buffer.from(value)];
const table = segment(0xdb, [0, 1, 2]);
const frame = segment(0xc0, [8, 0, 3, 0, 4, 1, 1, 0x11, 0]);
const scan = [...segment(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0xff, 0x00, 0xff, 0xd0, 0x34];
const picture = [0xff, 0xd8, ...table, ...frame, ...scan, 0xff, 0xd9];
const private_ = [...segment(0xe1, text('Exif GPS secret')), ...segment(0xfe, text('camera secret'))];

test('drops metadata and anything after the picture, and reads the size', () => {
  const dirty = Buffer.from([0xff, 0xd8, ...private_, ...picture.slice(2), ...text('appended secret')]);
  const result = cleanJpeg(dirty);
  assert.ok(result);
  assert.deepEqual([...result.data], picture);
  assert.deepEqual([result.width, result.height], [4, 3]);
});

test('refuses what is not a whole JPEG', () => {
  for (const bytes of [
    [],
    text('<svg onload=alert(1)>'),
    picture.slice(0, -2),
    [0xff, 0xd8, ...table, 0xff, 0xd9],
    [0xff, 0xd8, ...frame, 0xff, 0xd9],
    [0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1],
    [0xff, 0xd8, ...segment(0xc3, [1]), ...picture.slice(2)],
  ]) {
    assert.equal(cleanJpeg(Buffer.from(bytes)), undefined);
  }
});
