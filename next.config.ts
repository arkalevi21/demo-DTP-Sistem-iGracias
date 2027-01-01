import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === 'production';
const rawApiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
const apiOrigin = (() => {
  try {
    return new URL(rawApiUrl).origin;
  } catch {
    return '';
  }
})();

const cspConnectSrc = [
  "'self'",
  'https://dtpsmktelkom.peztaria.xyz',
  ...(apiOrigin ? [apiOrigin] : []),
  ...(!isProd ? ['http://localhost:8000', 'http://127.0.0.1:8000', 'ws://localhost:3000', 'ws://127.0.0.1:3000'] : []),
].join(' ');

const cspImgSrc = [
  "'self'",
  'data:',
  'blob:',
  'https://dtpsmktelkom.peztaria.xyz',
  'https://ui-avatars.com',
  'https://placehold.co',
  ...(apiOrigin ? [apiOrigin] : []),
  ...(!isProd ? ['http://localhost:8000', 'http://127.0.0.1:8000'] : []),
].join(' ');

const cspMediaSrc = [
  "'self'",
  'data:',
  'blob:',
  'https://dtpsmktelkom.peztaria.xyz',
  ...(apiOrigin ? [apiOrigin] : []),
  ...(!isProd ? ['http://localhost:8000', 'http://127.0.0.1:8000'] : []),
].join(' ');

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${!isProd ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src ${cspImgSrc}`,
  `media-src ${cspMediaSrc}`,
  "font-src 'self' data:",
  `connect-src ${cspConnectSrc}`,
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          ...(isProd
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
            : []),
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
  async rewrites() {
    const apiBase = rawApiUrl;
    const storageBase = `${apiBase.replace(/\/api$/, '')}/storage`;
    return [
      {
        source: '/laravel-api/:path*',
        destination: `${apiBase}/:path*`,
      },
      {
        source: '/storage/:path*',
        destination: `${storageBase}/:path*`,
      },
    ];
  },
  images: {
    unoptimized: false,
    dangerouslyAllowSVG: false,
    dangerouslyAllowLocalIP: !isProd,
    qualities: [75, 90],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'dtpsmktelkom.peztaria.xyz',
      },
      {
        protocol: 'https',
        hostname: 'ui-avatars.com',
      },
      {
        protocol: 'https',
        hostname: 'placehold.co',
      },
      ...(!isProd
        ? [
            {
              protocol: 'http' as const,
              hostname: 'localhost',
              port: '8000',
            },
            {
              protocol: 'http' as const,
              hostname: '127.0.0.1',
              port: '8000',
            },
          ]
        : []),
    ],
  },
};

export default nextConfig;
