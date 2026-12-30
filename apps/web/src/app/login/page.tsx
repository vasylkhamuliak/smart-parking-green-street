import { AuthPage } from '../../editor/AuthPage';

type Query = { yard?: string | string[]; next?: string | string[] };

export default async function Login({ searchParams }: { searchParams: Promise<Query> }) {
  const { yard, next } = await searchParams;
  const valid = typeof yard === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(yard);
  // A fixed value, never an address from the query.
  return <AuthPage {...(valid && { yard })} admin={next === 'admin'} />;
}
