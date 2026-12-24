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
    display: 'fullscreen',
    prefer_related_applications: false,
    background_color: '#090A10',
    theme_color: '#090A10',
    icons: [
      {
        src: '/icons/guardians-original-crest-192-v4.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/guardians-original-crest-512-v4.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };
}
