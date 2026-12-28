import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/mona-sans';
import '@fontsource/anton/400.css';
import './globals.css';
import {ModalBackdropDismiss} from './modal-backdrop-dismiss';
import {RestoreDisplayPreference} from './device-display';
import {MemberActivity} from './member-activity';
import { InstallPrompt } from './install-prompt';
import { PageTransition } from './page-transition';
import {restoreDocumentHandoffScript} from './route-handoff';

export const metadata: Metadata = {
  title: 'Guardians | Club darts, together',
  description: 'A secure, admin-controlled player sign-in for Guardians Darts Club.',
  applicationName: 'Guardians',
  appleWebApp: {
    capable: true,
    title: 'Guardians',
    statusBarStyle: 'black-translucent',
    startupImage: [
      { url: '/launch/guardians-crest-launch-mobile-portrait-v2.jpg', media: 'screen and (max-device-width: 600px) and (orientation: portrait)' },
      { url: '/launch/guardians-crest-launch-mobile-landscape-v2.jpg', media: 'screen and (max-device-width: 600px) and (orientation: landscape)' },
      { url: '/launch/guardians-crest-launch-tablet-portrait-v2.jpg', media: 'screen and (min-device-width: 601px) and (orientation: portrait)' },
      { url: '/launch/guardians-crest-launch-tablet-landscape-v2.jpg', media: 'screen and (min-device-width: 601px) and (orientation: landscape)' },
    ],
  },
  icons: {
    icon: [
      { url: '/icons/guardians-original-crest-192-v4.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/guardians-original-crest-512-v4.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/guardians-original-crest-apple-v4.png', sizes: '180x180', type: 'image/png' }],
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
    <html lang="en-ZA" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:restoreDocumentHandoffScript}}/></head>
      <body>
        <PageTransition>{children}</PageTransition>
        <InstallPrompt />
        <MemberActivity />
        <RestoreDisplayPreference /><ModalBackdropDismiss />
      </body>
    </html>
  );
}
