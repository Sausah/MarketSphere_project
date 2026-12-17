import type { Metadata } from 'next';
import { Navbar } from '@/components/Navbar';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'MarketSphere | Multi-Vendor Marketplace',
  description: 'MarketSphere multi-vendor e-commerce marketplace platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>
          <Navbar />
          {children}
        </Providers>
      </body>
    </html>
  );
}
