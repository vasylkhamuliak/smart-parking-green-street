import { Access } from '../../../../editor/Access';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Access id={(await params).id} edit />;
}
