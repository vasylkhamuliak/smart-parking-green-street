import demo from '@spgs/yard/demo.json';
import { parseYardDocument, type YardDocument } from '@spgs/yard';
import type { useTranslations } from 'next-intl';
import { catalogs } from '../i18n/messages';
import { forServer } from './state';

type Text = ReturnType<typeof useTranslations<'demo'>>;

const labels = {
  'building-1': 'building',
  'playground-1': 'playground',
  'zone-2': 'guests',
  'zone-5': 'noParking',
} as const;

/** A fictional yard with a new id, so saving it can never replace a stored yard. */
export function demoYard(t: Text): YardDocument {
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

/**
 * Puts the demo names that are still the original ones, in any language, into the language of `t`.
 * A name that someone typed stays. Returns the same object when nothing changes.
 */
export function translateDemo(doc: YardDocument, t: Text): YardDocument {
  let changed = false;
  function text(value: string): string {
    for (const { demo: names } of Object.values(catalogs)) {
      const key = (Object.keys(names) as (keyof typeof names)[]).find((k) => names[k] === value);
      if (key && t(key) !== value) {
        changed = true;
        return t(key);
      }
    }
    return value;
  }
  const items = <T extends { label?: string }>(list: T[]) =>
    list.map((item) => (item.label ? { ...item, label: text(item.label) } : item));
  const yard = {
    ...doc.yard,
    name: text(doc.yard.name),
    obstacles: items(doc.yard.obstacles),
    parkingZones: items(doc.yard.parkingZones),
  };
  return changed ? { ...doc, yard } : doc;
}
