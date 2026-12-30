import { AuthPage } from '../../editor/AuthPage';

export default async function Login({ searchParams }: { searchParams: Promise<{ yard?: string | string[] }> }) {
  const { yard } = await searchParams;
  const valid = typeof yard === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(yard);
  return <AuthPage {...(valid && { yard })} />;
}
