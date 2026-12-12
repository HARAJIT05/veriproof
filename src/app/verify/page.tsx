import Link from 'next/link';
import { ScanSearch, ShieldCheck, ChevronRight } from 'lucide-react';

const methods = [
  {
    href: '/verify/ai-detection',
    title: 'AI & Deepfake Detection',
    subtitle: 'Local forensic signal inspection, EXIF consistency, and Cactus Mirage scene verification',
    icon: ScanSearch,
    cta: 'Open AI Detection',
    details: [
      { label: 'Frequency & FFT', value: 'Periodic GAN spikes and spectral rolloff' },
      { label: 'Error Level & Noise', value: 'Coherent ELA regions and Immerkær block MAD' },
      { label: 'EXIF & Visual Check', value: 'AI metadata tags, EV₁₀₀ lighting, and Mirage class' },
      { label: 'Perceptual Hashes', value: '64-bit DCT pHash and gradient dHash' },
    ],
  },
  {
    href: '/verify/blockchain',
    title: 'Blockchain Verification',
    subtitle: 'SHA-256 digest lookup against Polygon Amoy MediaRegistry with IPFS and EXIF inspection',
    icon: ShieldCheck,
    cta: 'Open Blockchain Verify',
    details: [
      { label: 'Cryptographic Digest', value: 'Client-side SHA-256 calculation in browser memory' },
      { label: 'Smart Contract', value: 'Polygon Amoy MediaRegistry record verification' },
      { label: 'IPFS Resolution', value: 'Content identifier lookup and metadata retrieval' },
      { label: 'Embedded Metadata', value: 'Camera hardware, exposure, timestamp, and GPS' },
    ],
  },
];

export default function VerifyPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-[28px] sm:text-[34px] leading-[1.18] font-semibold tracking-[-0.02em] text-[var(--label)]">
          Verification portal
        </h1>
        <p className="text-[15px] text-[var(--label-2)] leading-relaxed max-w-xl">
          Inspect an image locally for synthetic manipulation or verify its cryptographic provenance on Polygon Amoy.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {methods.map(({ href, title, subtitle, icon: Icon, cta, details }) => (
          <Link
            key={href}
            href={href}
            className="apple-card group flex flex-col justify-between overflow-hidden transition-colors duration-150 hover:border-[var(--accent)]"
          >
            <div>
              <div className="p-5 border-b border-[var(--separator-subtle)] flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-[10px] bg-[var(--fill-2)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 stroke-[1.5]" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h2 className="text-[17px] font-semibold text-[var(--label)]">
                    {title}
                  </h2>
                  <p className="text-[14px] text-[var(--label-2)] leading-snug">
                    {subtitle}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[var(--separator-subtle)]">
                {details.map((item) => (
                  <div
                    key={item.label}
                    className="px-5 py-3 flex items-baseline justify-between gap-4 text-[13px]"
                  >
                    <dt className="text-[var(--label-2)] shrink-0">{item.label}</dt>
                    <dd className="text-[var(--label)] text-right truncate">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="px-5 py-3.5 bg-[var(--bg-2)] border-t border-[var(--separator-subtle)] flex items-center justify-between text-[14px] font-medium text-[var(--accent-text)]">
              <span>{cta}</span>
              <ChevronRight className="w-4 h-4 stroke-[1.5] transition-transform duration-150 group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
