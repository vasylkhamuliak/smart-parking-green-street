import { People } from '../../../../cabinet/People';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <People yardId={(await params).id} />;
}
