'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, ShieldCheck } from 'lucide-react';

const navItems = [
  { href: '/', label: 'Capture', icon: Camera },
  { href: '/verify', label: 'Verify', icon: ShieldCheck },
];

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="inline-flex items-center p-1 rounded-[10px] bg-[var(--segment-track)] gap-1"
    >
      {navItems.map(({ href, label, icon: Icon }) => {
        const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? 'page' : undefined}
            className={`h-8 flex items-center gap-2 px-3 rounded-[8px] text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 ${
              isActive
                ? 'bg-[var(--segment-selected)] text-[var(--label)] shadow-[0_1px_2px_rgba(0,0,0,0.10)]'
                : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <Icon className="w-4 h-4 stroke-[1.5] shrink-0" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="apple-glass sm:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-50 flex items-center justify-around gap-1 p-1.5 rounded-[24px] border w-[min(92vw,320px)] shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
    >
      {navItems.map(({ href, label, icon: Icon }) => {
        const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? 'page' : undefined}
            className={`flex-1 min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-medium transition-colors duration-150 ${
              isActive
                ? 'bg-[var(--fill-2)] text-[var(--accent-text)]'
                : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            <Icon className="w-4 h-4 stroke-[1.5] shrink-0" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
