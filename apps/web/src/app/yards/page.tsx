import { redirect } from 'next/navigation';
import { MyYards } from '../../cabinet/MyYards';

export default async function Page({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  // The former address of a new yard.
  if ((await searchParams).new !== undefined) redirect('/yards/new');
  return <MyYards />;
}
