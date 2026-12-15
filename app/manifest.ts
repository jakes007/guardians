import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Guardians Darts Club',
    short_name: 'Guardians',
    description: 'Guardians Darts Club',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#090A10',
    theme_color: '#090A10',
    icons: [
      {
        src: '/icons/guardians-horizontal-192-v3.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-horizontal-512-v3.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-horizontal-maskable-512-v3.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
