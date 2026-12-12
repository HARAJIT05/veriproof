'use client';

import React, { useEffect, useState } from 'react';
import { Trash2, Check } from 'lucide-react';
import { localLedger, LEDGER_UPDATED_EVENT } from '@/utils/web3Config';

export default function ClearDemoLedger() {
  const [count, setCount] = useState<number>(0);
  const [justCleared, setJustCleared] = useState<boolean>(false);

  useEffect(() => {
    const syncCount = () => {
      setCount(localLedger.getCount());
    };

    syncCount();
    window.addEventListener(LEDGER_UPDATED_EVENT, syncCount);
    window.addEventListener('storage', syncCount);
    return () => {
      window.removeEventListener(LEDGER_UPDATED_EVENT, syncCount);
      window.removeEventListener('storage', syncCount);
    };
  }, []);

  const handleClear = () => {
    localLedger.clearRecords();
    setCount(0);
    setJustCleared(true);
    setTimeout(() => setJustCleared(false), 2000);
  };

  if (justCleared) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--green-text)]">
        <Check className="w-4 h-4 stroke-[1.5] shrink-0" />
        <span>Demo ledger cleared</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClear}
      disabled={count === 0}
      title="Clear locally cached demo provenance records"
      className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[var(--label-2)] hover:text-[var(--label)] disabled:opacity-50 disabled:hover:text-[var(--label-2)] transition-colors duration-150 cursor-pointer disabled:cursor-default"
    >
      <Trash2 className="w-4 h-4 stroke-[1.5] shrink-0" />
      <span>Clear demo ledger ({count})</span>
    </button>
  );
}
