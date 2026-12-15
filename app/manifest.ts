import type { MetadataRoute } from 'next';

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
        src: '/icons/guardians-app-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-app-icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-app-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
