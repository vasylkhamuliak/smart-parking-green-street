import { AuthPage } from '../../editor/AuthPage';
import { returnPath } from '../../editor/return-path';

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <AuthPage next={returnPath((await searchParams).next)} />;
}
