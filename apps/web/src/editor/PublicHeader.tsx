import Link from 'next/link';
import { ChevronDown, Layers } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Account } from '@spgs/shared';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { AccountButton } from './AccountButton';

/** `guest` offers sign-in on the home page. */
export function PublicHeader({
  account,
  guest,
  yardId,
}: {
  account?: Account | null | undefined;
  guest?: boolean;
  /** The yard of the page, for the menu. */
  yardId?: string;
}) {
  const t = useTranslations('access');
  return (
    <header>
      <Link className="brand" href="/">
        <Layers />
        {'Green Street'}
      </Link>
      <div className="spacer" />
      {/* Text of another length in another language stays to the left of the controls, so they do not move. */}
      {!account && guest && (
        <nav className="header-links" aria-label={t('account')}>
          <Link className="access-link" href="/login">
            {t('signIn')}
          </Link>
        </nav>
      )}
      <ThemeSwitch />
      <LanguageSwitch />
      {account && <AccountButton account={account} {...(yardId && { yardId })} />}
      {/* The place of the account while it loads, so the controls do not move when it arrives. */}
      {account === undefined && (
        <span className="account-button pending" aria-hidden="true">
          <i className="avatar" />
          <ChevronDown />
        </span>
      )}
    </header>
  );
}
