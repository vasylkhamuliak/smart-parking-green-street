const id = '[a-f\\d]{8}(?:-[a-f\\d]{4}){3}-[a-f\\d]{12}';
const yard = `yards/${id}(?:/edit|/statistics|/manage(?:/invitations|/address)?)?`;
const pages = new RegExp(
  `^/(?:(?:admin(?:/yards|/users)?|yards(?:/find|/new)?|cars|profile)(?:\\?id=${id})?|${yard})$`,
  'i',
);

/** The page to open after sign-in. Only known addresses of this application pass, never any address from the query. */
export const returnPath = (value: unknown): string | null =>
  typeof value === 'string' && pages.test(value) ? value : null;

/** The address of sign-in that leads back to the page on the screen. */
export function signInPath(): string {
  const record = new URLSearchParams(location.search).get('id');
  const path = returnPath(location.pathname + (record ? '?id=' + record : '')) ?? returnPath(location.pathname);
  return '/login' + (path ? '?next=' + encodeURIComponent(path) : '');
}
