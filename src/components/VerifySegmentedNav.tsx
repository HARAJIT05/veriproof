'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const segments = [
  { href: '/verify', label: 'Portal', exact: true },
  { href: '/verify/ai-detection', label: 'AI Detection', exact: false },
  { href: '/verify/blockchain', label: 'Blockchain', exact: false },
];

export default function VerifySegmentedNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Verification modes"
      className="inline-flex items-center p-1 rounded-[10px] bg-[var(--segment-track)] gap-1 max-w-full overflow-x-auto"
    >
      {segments.map(({ href, label, exact }) => {
        const isActive = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? 'page' : undefined}
            className={`min-h-[36px] sm:min-h-[32px] px-3.5 rounded-[8px] text-[13px] font-medium inline-flex items-center justify-center whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ${
              isActive
                ? 'bg-[var(--segment-selected)] text-[var(--label)] shadow-[0_1px_2px_rgba(0,0,0,0.10)]'
                : 'text-[var(--label-2)] hover:text-[var(--label)]'
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
