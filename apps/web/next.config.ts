import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  devIndicators: false,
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
