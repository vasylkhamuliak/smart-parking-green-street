import type { NextConfig } from 'next';

// The content security policy is in src/proxy.ts, because it needs a new nonce for every page.
const securityHeaders = Object.entries({
  'X-Content-Type-Options': 'nosniff',
  // Addresses contain yard ids, which other sites must not see.
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()',
}).map(([key, value]) => ({ key, value }));

const config: NextConfig = {
  output: 'standalone',
  devIndicators: false,
  // The development server refuses other host names unless they are listed here.
  ...(process.env.SPGS_PHONE_HOST && { allowedDevOrigins: [process.env.SPGS_PHONE_HOST] }),
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  // The repository has its own AGENTS.md, so Next.js must not write another one.
  agentRules: false,
  experimental: { agentUpgrade: false },
  transpilePackages: ['@spgs/yard', '@spgs/shared'],
  // The browser talks to one origin. The API is not published on the host.
  rewrites: async () => [
    { source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://127.0.0.1:3001'}/api/:path*` },
  ],
};

export default config;
