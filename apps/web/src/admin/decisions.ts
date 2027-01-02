import type { AdminYard, ReviewState, YardDecision } from '@spgs/shared';
import { post } from '../editor/access-client';
import { readRecord } from './records';

/**
 * Sends a decision on the yard as it is on the screen. The server refuses it when somebody else decided meanwhile.
 * The same answer comes when our own first try arrived and only its reply was lost, so the yard is read again.
 */
export async function decide(yard: AdminYard, status: ReviewState, note: string | null = null): Promise<AdminYard> {
  const decision: YardDecision = { status, note, from: yard.status, decidedAt: yard.decidedAt };
  try {
    const response = await post('admin/yards/' + encodeURIComponent(yard.id), decision, 'PUT');
    return (await response.json()) as AdminYard;
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'not_found') throw error;
    const current = await readRecord<AdminYard>('admin/yards', yard.id);
    if (current?.status === status && current.note === note) return current;
    throw error;
  }
}
