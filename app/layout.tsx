import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/mona-sans';
import '@fontsource/anton/400.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Guardians | Club darts, together',
  description: 'A cinematic intro and responsive sign-in and sign-up preview for Guardians Darts Club.',
  applicationName: 'Guardians',
  manifest: '/guardians-manifest-v2.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Guardians',
    statusBarStyle: 'black-translucent',
    startupImage: [
      { url: '/launch/guardians-launch-mobile-portrait.png', media: 'screen and (max-device-width: 600px) and (orientation: portrait)' },
      { url: '/launch/guardians-launch-mobile-landscape.png', media: 'screen and (max-device-width: 600px) and (orientation: landscape)' },
      { url: '/launch/guardians-launch-tablet-portrait.png', media: 'screen and (min-device-width: 601px) and (orientation: portrait)' },
      { url: '/launch/guardians-launch-tablet-landscape.png', media: 'screen and (min-device-width: 601px) and (orientation: landscape)' },
    ],
  },
  icons: {
    icon: [
      { url: '/icons/guardians-original-crest-192-v2.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/guardians-original-crest-512-v2.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/guardians-original-crest-apple-v2.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#090A10',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-ZA">
      <body>
        {children}
      </body>
    </html>
  );
}
