import { AuthPage } from '../../editor/AuthPage';
import { returnPath } from '../../editor/return-path';

type Query = { yard?: string | string[]; next?: string | string[] };

export default async function Login({ searchParams }: { searchParams: Promise<Query> }) {
  const { yard, next } = await searchParams;
  const valid = typeof yard === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(yard);
  return <AuthPage next={valid ? '/yards/' + yard : returnPath(next)} />;
}
