import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/mona-sans';
import '@fontsource/anton/400.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Guardians | Club darts, together',
  description: 'A cinematic intro and responsive sign-in and sign-up preview for Guardians Darts Club.',
  applicationName: 'Guardians',
  appleWebApp: { capable: true, title: 'Guardians', statusBarStyle: 'black-translucent' },
  icons: {
    icon: '/brand/guardians-knight-crest.webp',
    apple: '/brand/guardians-knight-crest.webp',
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
