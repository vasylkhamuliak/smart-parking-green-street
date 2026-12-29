import type { Issue, YardDocument } from '@spgs/yard';
import { boundary, lists, type Target } from './objects';

export const messages: Record<Issue['code'], string> = {
  invalid_type: 'Перевірте тип і значення поля.',
  missing_field: 'Бракує обов’язкового поля.',
  unknown_field: 'Приберіть зайве поле.',
  unsupported_version: 'Потрібен файл першої версії.',
  unsupported_convention:
    'Використайте метри, відлік від лівого верхнього кута й кути за годинниковою стрілкою від вертикалі.',
  invalid_number: 'Перевірте число. Координати мають бути в межах ±1 000 000 м.',
  invalid_size: 'Вкажіть розмір від 0,01 до 1 000 000 м.',
  invalid_text: 'Перевірте назву й обмежте текст до 120 символів.',
  too_many_items: 'Скоротіть список до 1000 елементів.',
  duplicate_id: 'Ідентифікатор повторюється. Вкажіть унікальний.',
  too_few_vertices: 'Для контуру потрібно три точки, для лінії — дві.',
  duplicate_vertex: 'Сусідні точки збігаються. Розсуньте їх.',
  zero_area: 'Фігура не має площі. Перемістіть одну з вершин.',
  self_intersection: 'Сторони перетинаються. Перемістіть вершину.',
  entrance_off_boundary: 'Перенесіть проїзд на межу двору.',
  zone_outside_boundary: 'Перемістіть зону повністю в межі двору.',
  unknown_vehicle: 'Для цієї позиції немає авто в списку.',
  duplicate_position: 'Залиште одну позицію для кожного авто.',
  yard_mismatch: 'Авто належать до іншого двору. Перевірте ідентифікатор.',
  vehicle_outside_boundary: 'Авто виходить за межі двору.',
  vehicle_overlaps_obstacle: 'Авто накладається на перешкоду.',
  vehicle_crosses_barrier: 'Авто перетинає огорожу або шлагбаум.',
  vehicles_overlap: 'Авто накладаються одне на одне.',
  obstacle_outside_boundary: 'Перешкода виходить за межі двору.',
  barrier_outside_boundary: 'Огорожа або шлагбаум виходить за межі двору.',
  draft_size_mismatch: 'Розміри у файлі відрізняються від контуру. Збережено координати.',
};
export function locate(doc: YardDocument, issue: Issue): Target {
  const { path } = issue;
  const [, key, index] = path.match(/\.(\w+)\[(\d+)\]/) ?? [];
  const i = Number(index);
  if (key === 'vehicles' || key === 'positions') {
    const id = key === 'vehicles' ? doc.snapshot?.vehicles[i]?.id : doc.snapshot?.positions[i]?.vehicleId;
    if (id) return { list: 'vehicles', id };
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
