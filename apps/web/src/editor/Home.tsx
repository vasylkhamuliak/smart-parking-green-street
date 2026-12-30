'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import preview from '@spgs/yard/demo.json';
import { boundsOf, parseYardDocument, vehicleFootprint } from '@spgs/yard';
import { PublicHeader } from './PublicHeader';
import { coords } from './Symbols';
import { inviteFromHash, useAccount } from './access-client';

const parsed = parseYardDocument(preview);
if (!parsed.ok) throw new Error('Invalid demo yard');
const { yard, snapshot } = parsed.document;
const { minX, minY, width, depth } = boundsOf(yard.boundary.vertices);
const cars = new Map(snapshot?.vehicles.map((vehicle) => [vehicle.id, vehicle]));

export function Home() {
  const t = useTranslations();
  // Unknown or unreachable counts as a guest: the public links always work.
  const { account } = useAccount();
  useEffect(() => {
    const invite = inviteFromHash(location.hash);
    if (invite) location.replace('/register#invite=' + invite);
  }, []);

  return (
    <main>
      <PublicHeader />
      <section className="start">
        <div className="home">
          <div className="home-copy">
            <h1>{t('home.title')}</h1>
            <p>{t('home.description')}</p>
            <div className="actions">
              <Link className="public-action primary" href="/demo">
                {t('start.demo')}
              </Link>
              <Link className="public-action" href="/yards">
                {t('yards.title')}
              </Link>
            </div>
            <nav className="actions" aria-label={t('access.account')}>
              {account ? (
                <>
                  <p>{t('access.signedIn', { username: account.username })}</p>
                  {account.appAdmin && (
                    <Link className="public-action" href="/admin">
                      {t('access.adminLink')}
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link className="public-action" href="/login">
                    {t('access.signIn')}
                  </Link>
                  <Link className="public-action" href="/register">
                    {t('access.registerTitle')}
                  </Link>
                </>
              )}
            </nav>
          </div>
          <svg
            className="home-plan"
            viewBox={`${minX - 2} ${minY - 2} ${width + 4} ${depth + 4}`}
            role="img"
            aria-label={t('home.plan')}
          >
            <polygon className="home-outline" points={coords(yard.boundary.vertices)} />
            {yard.parkingZones.map((zone) => (
              <polygon key={zone.id} className="home-zone" points={coords(zone.polygon)} />
            ))}
            {yard.obstacles.map((obstacle) => (
              <polygon key={obstacle.id} className="home-obstacle" points={coords(obstacle.polygon)} />
            ))}
            {snapshot?.positions.map((position) => {
              const car = cars.get(position.vehicleId);
              return (
                car && <polygon key={car.id} className="home-car" points={coords(vehicleFootprint(car, position))} />
              );
            })}
          </svg>
        </div>
      </section>
    </main>
  );
}
