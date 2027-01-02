import { AuthPage } from '../../editor/AuthPage';

export default async function Register({ searchParams }: { searchParams: Promise<{ invited?: string }> }) {
  return <AuthPage register invited={(await searchParams).invited !== undefined} />;
}
