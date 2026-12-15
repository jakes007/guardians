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
        src: '/icons/guardians-original-crest-192-v2.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-original-crest-512-v2.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-original-crest-maskable-512-v2.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
