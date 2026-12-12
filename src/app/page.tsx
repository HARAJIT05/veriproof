import CameraCapture from '@/components/CameraCapture';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

const steps = [
  {
    step: 'Step 1',
    title: 'In-memory SHA-256',
    body: 'Raw photo bytes are hashed locally in browser memory at capture, before any upload or re-encoding can modify the file.',
  },
  {
    step: 'Step 2',
    title: 'IPFS pinning',
    body: 'The original file is pinned through Pinata to produce a content-addressed identifier tied directly to its exact byte sequence.',
  },
  {
    step: 'Step 3',
    title: 'Polygon anchor',
    body: 'The SHA-256 hash, IPFS CID, timestamp, and coordinates are written to the MediaRegistry contract on Polygon Amoy.',
  },
];

export default function CapturePage() {
  return (
    <div className="space-y-10">
      {/* Capture stage and proof sheet */}
      <CameraCapture />

      {/* Provenance pipeline specification */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[17px] font-semibold text-[var(--label)]">
              How provenance anchoring works
            </h2>
            <p className="text-[15px] text-[var(--label-2)] max-w-xl">
              Each capture produces a verifiable record linking the original file digest to an on-chain timestamp.
            </p>
          </div>

          <Link
            href="/verify"
            className="min-h-[44px] sm:min-h-[36px] px-3.5 bg-[var(--fill-2)] hover:bg-[var(--fill)] text-[var(--accent-text)] text-[13px] font-medium rounded-[10px] transition-colors duration-150 inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            <span>Open Verifier</span>
            <ArrowRight className="w-4 h-4 stroke-[1.5]" />
          </Link>
        </div>

        <div className="apple-card grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--separator-subtle)]">
          {steps.map((item) => (
            <div key={item.step} className="p-5 space-y-2">
              <div className="text-xs font-mono text-[var(--label-2)] tabular-nums">
                {item.step}
              </div>
              <h3 className="text-[15px] font-semibold text-[var(--label)]">
                {item.title}
              </h3>
              <p className="text-[14px] text-[var(--label-2)] leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
