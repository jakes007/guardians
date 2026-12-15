import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/mona-sans';
import '@fontsource/anton/400.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Guardians | Club darts, together',
  description: 'A cinematic intro and responsive sign-in and sign-up preview for Guardians Darts Club.',
  applicationName: 'Guardians',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Guardians', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [
      { url: '/icons/guardians-app-icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/guardians-app-icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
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
