import Link from 'next/link';
import type { Account } from '@spgs/shared';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { AccountButton } from './AccountButton';

export function PublicHeader({ account }: { account?: Account | null | undefined }) {
  return (
    <header>
      <Link className="brand" href="/">
        {'Green Street'}
      </Link>
      <div className="spacer" />
      <ThemeSwitch />
      <LanguageSwitch />
      {account && <AccountButton account={account} />}
    </header>
  );
}
