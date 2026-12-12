import type { Metadata } from 'next';
import { IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { Web3Providers } from '@/components/Providers';
import ConnectWallet from '@/components/ConnectWallet';
import NavLinks, { MobileTabBar } from '@/components/NavLinks';
import ClearDemoLedger from '@/components/ClearDemoLedger';
import Link from 'next/link';
import { Shield } from 'lucide-react';

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Veriproof — Media Provenance Protocol',
  description:
    'Cryptographic proof, forensic AI inspection, and provenance verification for raw media captures on Polygon Amoy and IPFS.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={ibmPlexMono.variable}>
      <body className="min-h-screen flex flex-col antialiased pb-24 sm:pb-0">
        <Web3Providers>
          {/* Floating Liquid Glass Toolbar (functional layer only) */}
          <header className="apple-glass sticky top-0 z-50 border-b">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
              {/* Brand */}
              <Link
                href="/"
                className="flex items-center gap-2 text-[var(--label)] hover:opacity-80 transition-opacity duration-150 min-h-[44px] sm:min-h-[36px]"
              >
                <Shield className="w-4 h-4 stroke-[1.5] text-[var(--accent-text)] shrink-0" />
                <span className="text-[17px] font-semibold tracking-[-0.01em] leading-none">
                  Veriproof
                </span>
              </Link>

              {/* Desktop / Tablet Segmented Primary Navigation */}
              <div className="hidden sm:flex items-center">
                <NavLinks />
              </div>

              {/* Wallet */}
              <div className="flex items-center">
                <ConnectWallet />
              </div>
            </div>
          </header>

          {/* Main content layer (standard opaque grouped surfaces) */}
          <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
            {children}
          </main>

          {/* Footer */}
          <footer className="border-t border-[var(--separator-subtle)] py-6 text-[var(--label-2)] text-xs font-mono">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 tabular-nums">
                <span>Polygon Amoy 80002</span>
                <span aria-hidden="true" className="text-[var(--label-3)]">/</span>
                <span>IPFS Pinata</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span>Contract</span>
                <code className="text-[var(--label)]">0x7F22...b641</code>
                <span aria-hidden="true" className="text-[var(--label-3)]">/</span>
                <ClearDemoLedger />
              </div>
            </div>
          </footer>

          {/* Mobile Liquid Glass Tab Bar */}
          <MobileTabBar />
        </Web3Providers>
      </body>
    </html>
  );
}
