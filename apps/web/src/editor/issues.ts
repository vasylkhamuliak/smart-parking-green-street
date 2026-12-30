import type { Issue, YardDocument } from '@spgs/yard';
import { boundary, lists, type Target } from './objects';

export function locate(doc: YardDocument, issue: Issue): Target {
  const { path } = issue;
  const [, key, index] = path.match(/\.(\w+)\[(\d+)\]/) ?? [];
  const i = Number(index);
  if (key === 'vehicles' || key === 'positions') {
    const id = key === 'vehicles' ? doc.snapshot?.vehicles[i]?.id : doc.snapshot?.positions[i]?.vehicleId;
    if (id) return { list: 'vehicles', id };
  }
  if (key === 'parkingSpaces') {
    const id = doc.yard.parkingSpaces?.[i]?.id;
    if (id) return { list: 'parkingSpaces', id };
  }
  const list = lists.find((l) => l === key);
  const id = list && doc.yard[list][i]?.id;
  const target = list && id ? { list, id } : boundary;
  const vertex = path.match(/\.(?:vertices|polygon|path)\[(\d+)\]/)?.[1];
  if (vertex !== undefined) return { ...target, vertex: Number(vertex) };
  if (issue.code === 'self_intersection') {
    const edge = issue.message.match(/edges (\d+)/)?.[1];
    if (edge !== undefined) return { ...target, edge: Number(edge) };
  }
  return target;
}
