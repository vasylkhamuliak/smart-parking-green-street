import { NextResponse, type NextRequest } from 'next/server';

/** Allows only our own files and the scripts that Next.js marks with the nonce of this response. */
export function contentSecurityPolicy(nonce: string, development: boolean): string {
  return Object.entries({
    'default-src': "'none'",
    // React needs eval for its messages during development only.
    'script-src': `'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    'style-src': development ? "'self' 'unsafe-inline'" : `'self' 'nonce-${nonce}'`,
    'img-src': "'self' data:",
    'font-src': "'self'",
    'connect-src': "'self'",
    'manifest-src': "'self'",
    'form-action': "'self'",
    'base-uri': "'none'",
    'frame-ancestors': "'none'",
  })
    .map((directive) => directive.join(' '))
    .join('; ');
}

export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === 'development');
  const headers = new Headers(request.headers);
  // Next.js reads the nonce from the request header and adds it to its scripts.
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

// The API sets its own headers. Its requests must not pass here, because the proxy keeps request bodies in memory.
export const config = { matcher: '/((?!api/|_next/static/).*)' };
