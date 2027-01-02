import type { AdminYard, YardDecision } from '@spgs/shared';
import { post } from '../editor/access-client';
import { readRecord } from './records';

/**
 * Sends a decision. When the server refuses it because the yard is no longer in the expected state, the answer
 * tells what is true now: our first try may have arrived, or somebody else decided.
 */
export async function decide(id: string, decision: YardDecision): Promise<AdminYard> {
  try {
    const response = await post('admin/yards/' + encodeURIComponent(id), decision, 'PUT');
    return (await response.json()) as AdminYard;
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'not_found') throw error;
    const current = await readRecord<AdminYard>('admin/yards', id);
    if (current?.status === decision.status) return current;
    throw error;
  }
}
