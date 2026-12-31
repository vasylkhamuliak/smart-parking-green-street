'use client';
import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { demoSource } from '../../parking/demo-source';
import { ParkingMap } from '../../parking/ParkingMap';

export default function Demo() {
  const t = useTranslations('demo');
  const source = useMemo(() => demoSource(t), [t]);
  return <ParkingMap demo={source} />;
}
