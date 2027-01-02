import { Invitations } from '../../../../../cabinet/Invitations';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Invitations yardId={(await params).id} />;
}
