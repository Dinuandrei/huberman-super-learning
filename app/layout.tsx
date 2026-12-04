import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Super-Protocol',
  description:
    "A minimal timer for the four tools of Huberman's neuroplasticity super-protocol: alert, focus, a 90-minute ceiling, and NSDR.",
};

export const viewport: Viewport = {
  themeColor: '#0b0c0e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
