import Link from 'next/link';
import { LanguageSwitch } from '../i18n/Language';
import { ThemeSwitch } from '../theme/ThemeSwitch';

export function PublicHeader() {
  return (
    <header>
      <Link className="brand" href="/">
        {'Green Street'}
      </Link>
      <div className="spacer" />
      <ThemeSwitch />
      <LanguageSwitch />
    </header>
  );
}
