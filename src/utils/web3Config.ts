import { createConfig, http } from 'wagmi';
import { polygonAmoy, mainnet } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';
import MediaRegistryABI from './contractAbi.json';

export const MEDIA_REGISTRY_ADDRESS = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ||
  '0x7F22b7d488914B02c01F54c33D62D2409540b641') as `0x${string}`;

export const mediaRegistryContractConfig = {
  address: MEDIA_REGISTRY_ADDRESS,
  abi: MediaRegistryABI,
} as const;

export const wagmiConfig = createConfig({
  chains: [polygonAmoy, mainnet],
  connectors: [
    injected(),
  ],
  transports: {
    [polygonAmoy.id]: http('https://rpc-amoy.polygon.technology'),
    [mainnet.id]: http(),
  },
});

export interface OnChainRecord {
  creator: string;
  ipfsCID: string;
  timestamp: number;
  locationData: string;
  exists: boolean;
  txHash?: string;
  fileName?: string;
  isLiveIpfs?: boolean;
}

export function getIpfsGatewayUrl(cid: string): string {
  const gateway = process.env.NEXT_PUBLIC_GATEWAY_URL || 'gateway.pinata.cloud';
  return `https://${gateway}/ipfs/${cid}`;
}

export function getIpfsIoUrl(cid: string): string {
  return `https://ipfs.io/ipfs/${cid}`;
}

// Local mock provenance ledger for offline/instant demo validation
const STORAGE_KEY = 'anti_deepfake_provenance_registry';
export const LEDGER_UPDATED_EVENT = 'veriproof:ledger-updated';

function notifyLedgerUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LEDGER_UPDATED_EVENT));
  }
}

export const localLedger = {
  getRecord(fileHash: string): OnChainRecord | null {
    if (typeof window === 'undefined') return null;
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return null;
      const records = JSON.parse(data);
      return records[fileHash] || null;
    } catch {
      return null;
    }
  },

  saveRecord(fileHash: string, record: OnChainRecord) {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      const records = data ? JSON.parse(data) : {};
      records[fileHash] = record;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      notifyLedgerUpdated();
    } catch (e) {
      console.error('Failed to save to local ledger', e);
    }
  },

  getAllRecords(): Record<string, OnChainRecord> {
    if (typeof window === 'undefined') return {};
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  },

  getCount(): number {
    return Object.keys(this.getAllRecords()).length;
  },

  clearRecords(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      notifyLedgerUpdated();
    } catch (e) {
      console.error('Failed to clear local ledger', e);
    }
  },
};
