import { Suspense } from 'react';
import { Access } from '../../editor/Access';

export default function Yards() {
  return (
    <Suspense>
      <Access />
    </Suspense>
  );
}
