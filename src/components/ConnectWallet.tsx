'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAccount, useConnect, useDisconnect } from 'wagmi';
import { Wallet, ChevronDown, ExternalLink } from 'lucide-react';

export default function ConnectWallet() {
  const { address, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const [showDropdown, setShowDropdown] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showDropdown) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showDropdown]);

  const formatAddress = (addr: string) =>
    `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}`;

  const primaryConnector = connectors[0];

  if (!isConnected) {
    return (
      <button
        type="button"
        onClick={() => primaryConnector && connect({ connector: primaryConnector })}
        disabled={isPending || !primaryConnector}
        className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2 px-3.5 bg-[var(--fill-2)] hover:bg-[var(--fill)] text-[var(--accent-text)] font-medium text-[13px] rounded-[10px] transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50"
      >
        <Wallet className="w-4 h-4 stroke-[1.5] shrink-0" />
        <span>{isPending ? 'Connecting' : 'Connect Wallet'}</span>
      </button>
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setShowDropdown((prev) => !prev)}
        aria-expanded={showDropdown}
        className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2 px-3 bg-[var(--fill-2)] hover:bg-[var(--fill)] rounded-[10px] text-xs font-mono tabular-nums transition-colors duration-150 cursor-pointer"
      >
        <span className="w-2 h-2 rounded-full bg-[var(--green)]" />
        <span className="text-[var(--label)]">
          {address ? formatAddress(address) : ''}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--label-2)] stroke-[1.5] transition-transform duration-150 ${
            showDropdown ? 'rotate-180' : ''
          }`}
        />
      </button>

      {showDropdown && (
        <div className="apple-glass absolute right-0 mt-2 w-64 border rounded-[16px] shadow-[0_12px_32px_rgba(0,0,0,0.18)] p-2 z-50">
          <div className="px-3 py-2 border-b border-[var(--separator-subtle)] mb-1">
            <div className="text-xs text-[var(--label-2)]">Connected account</div>
            <div className="text-xs font-mono text-[var(--label)] break-all mt-1 tabular-nums">
              {address}
            </div>
          </div>

          <a
            href={`https://amoy.polygonscan.com/address/${address}`}
            target="_blank"
            rel="noreferrer"
            className="min-h-[40px] flex items-center justify-between px-3 text-[13px] text-[var(--label)] hover:bg-[var(--fill-2)] rounded-[10px] transition-colors duration-150"
          >
            <span>View on PolygonScan</span>
            <ExternalLink className="w-4 h-4 text-[var(--label-2)] stroke-[1.5]" />
          </a>

          <button
            type="button"
            onClick={() => {
              disconnect();
              setShowDropdown(false);
            }}
            className="w-full min-h-[40px] mt-1 px-3 text-[13px] font-medium text-[var(--red-text)] hover:bg-[var(--red-tint)] rounded-[10px] transition-colors duration-150 text-left cursor-pointer"
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
