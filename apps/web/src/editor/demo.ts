import demo from '@spgs/yard/demo.json';
import { parseYardDocument, type YardDocument } from '@spgs/yard';
import type { useTranslations } from 'next-intl';
import { forServer } from './state';

const labels = {
  'building-1': 'building',
  'playground-1': 'playground',
  'zone-2': 'guests',
  'zone-5': 'noParking',
} as const;

/**
 * A fictional yard with a new id, so saving it can never replace a stored yard.
 * Names belong to the yard, so they stay in the language in which it was opened.
 */
export function demoYard(t: ReturnType<typeof useTranslations<'demo'>>): YardDocument {
  const result = parseYardDocument(demo);
  if (!result.ok) throw new Error('The demo yard is invalid');
  const { document } = result;
  document.yard.name = t('name');
  for (const item of [...document.yard.obstacles, ...document.yard.parkingZones]) {
    const key = Object.entries(labels).find(([id]) => id === item.id)?.[1];
    if (key) item.label = t(key);
  }
  return forServer({ doc: document, id: crypto.randomUUID() });
}
