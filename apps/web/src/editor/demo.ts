import demo from '@spgs/yard/demo.json';
import { parseYardDocument, type YardDocument } from '@spgs/yard';
import { forServer } from './state';

/** A fictional yard with a new id, so saving it can never replace a stored yard. */
export function demoYard(): YardDocument {
  const result = parseYardDocument(demo);
  if (!result.ok) throw new Error('The demo yard is invalid');
  return forServer({ doc: result.document, id: crypto.randomUUID() });
}
