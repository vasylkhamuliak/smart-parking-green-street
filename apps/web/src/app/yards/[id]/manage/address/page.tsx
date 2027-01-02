import { AddressPage } from '../../../../../cabinet/AddressPage';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AddressPage yardId={(await params).id} />;
}
