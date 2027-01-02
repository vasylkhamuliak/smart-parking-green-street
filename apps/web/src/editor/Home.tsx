'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PublicHeader } from './PublicHeader';
import { inviteFromHash, useAccount } from './access-client';
import { openingYard } from './opening-yard';

function watchTheme(update: () => void) {
  const media = matchMedia('(prefers-color-scheme:dark)');
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  media.addEventListener('change', update);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', update);
  };
}
type Light = 'day' | 'dusk';
function currentLight(): Light {
  const choice = document.documentElement.dataset.theme;
  return (choice ? choice === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches) ? 'dusk' : 'day';
}

function YardPicture({ view, light }: { view: 'hero' | 'closeup' | 'plan'; light: Light }) {
  const t = useTranslations('home');
  const plan = view === 'plan';
  const name = plan ? 'plan' : 'hero';
  return (
    <picture className={'yard-picture ' + view + '-picture'}>
      {view !== 'closeup' && (
        <source
          media="(max-width: 759px)"
          srcSet={`/home/${name}p-${light}.webp`}
          width={plan ? 1240 : 875}
          height={plan ? 1680 : 1320}
        />
      )}
      <img
        src={`/home/${name}-${light}.webp`}
        width={plan ? 1680 : 1882}
        height={plan ? 1240 : 1080}
        alt={t(view === 'hero' ? 'street' : view)}
        loading={view === 'hero' ? 'eager' : 'lazy'}
      />
    </picture>
  );
}

/** Set after the first visit, so that the way back to this page from inside the application stays open. */
let visited = false;
/** True when the application was opened at its bare address, not reached by a link inside it. */
function openedHere() {
  const [entry] = performance.getEntriesByType('navigation');
  if (visited || !entry) return false;
  const { pathname, search } = new URL(entry.name);
  return pathname === '/' && !search;
}

export function Home() {
  const t = useTranslations();
  const { account, unavailable } = useAccount();
  const theme = useSyncExternalStore(watchTheme, currentLight, () => 'day' as const);
  const [lighting, setLighting] = useState<Light>();
  const light = lighting ?? theme;
  useEffect(() => {
    const invite = inviteFromHash(location.hash);
    if (invite) location.replace('/register#invite=' + invite);
  }, []);
  // Someone signed in opens the application to park, so the map of their yard comes first.
  const accountId = account?.id;
  useEffect(() => {
    if (!accountId || !openedHere()) return;
    visited = true;
    void openingYard(accountId)
      .then((yard) => yard && location.replace('/yards/' + encodeURIComponent(yard)))
      .catch(() => {});
  }, [accountId]);

  return (
    <main className="home">
      <PublicHeader account={account} guest={account !== undefined || unavailable} />
      <section className="home-intro">
        <h1>{t('home.title')}</h1>
        <div className="home-copy">
          <p>{t('home.description')}</p>
          <div className="home-actions">
            <Link className="public-action primary" href="/demo">
              {t('start.demo')}
            </Link>
            <Link className="public-action" href={account ? '/yards' : '/login'}>
              {t(account ? 'cabinet.section.yards' : 'access.signIn')}
            </Link>
          </div>
        </div>
        <div className="home-render">
          <YardPicture view="hero" light={light} />
          <div className="lighting" role="group" aria-label={t('home.when')}>
            {(['day', 'dusk'] as const).map((value) => (
              <button key={value} aria-pressed={value === light} onClick={() => setLighting(value)}>
                {t(`home.${value}`)}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="home-car">
        <YardPicture view="closeup" light={light} />
        <div>
          <h2>{t('home.who')}</h2>
          <p>{t('home.whoText')}</p>
          <dl>
            <div>
              <dt>{t('parking.spot')}</dt>
              <dd>14</dd>
            </div>
            <div>
              <dt>{t('home.duration')}</dt>
              <dd>{t('home.durationValue')}</dd>
            </div>
            <div>
              <dt>{t('parking.confirmed')}</dt>
              <dd>{t('parking.minutes', { n: 30 })}</dd>
            </div>
          </dl>
        </div>
      </section>
      <section className="home-overview">
        <h2>{t('home.planTitle')}</h2>
        <p>{t('home.planText')}</p>
        <YardPicture view="plan" light={light} />
      </section>
      <section className="home-create">
        <h2>{t('home.draw')}</h2>
        <div>
          <p>{t('home.drawText')}</p>
          <Link className="public-action primary" href={account ? '/yards/new' : '/register'}>
            {t('home.create')}
          </Link>
        </div>
      </section>
      <footer>
        <span>{t('home.brand')}</span>
        <span>{t('home.foot')}</span>
      </footer>
    </main>
  );
}
