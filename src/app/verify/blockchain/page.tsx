'use client';

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { Loader2, ExternalLink, Copy, Check, Hash, FileText, MapPin, Clock, Wallet, AlertTriangle } from 'lucide-react';
import {
  calculateSHA256,
  formatLocalTimestamp,
  extractExifData,
  getOpenStreetMapUrl,
  ParsedExif,
} from '@/utils/hashHelper';
import {
  localLedger,
  mediaRegistryContractConfig,
  OnChainRecord,
  getIpfsGatewayUrl,
  getIpfsIoUrl,
} from '@/utils/web3Config';
import { usePublicClient, useAccount } from 'wagmi';
import { FileDropZone } from '@/components/FileDropZone';
import ConnectWallet from '@/components/ConnectWallet';

interface VerificationResult {
  hash: string;
  onChain: OnChainRecord | null;
  ipfsMetadata: Record<string, unknown> | null;
  exif: ParsedExif | null;
  localRecord: OnChainRecord | null;
}

export default function BlockchainVerifyPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const publicClient = usePublicClient();
  const { address, isConnected } = useAccount();

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleFileSelect = useCallback((selectedFile: File) => {
    if (!selectedFile.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|tiff?|avif)$/i.test(selectedFile.name)) {
      setError('Please select an image file');
      return;
    }
    setFile(selectedFile);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(selectedFile);
    });
    setResult(null);
    setError(null);
  }, []);

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const verifyImage = async () => {
    if (!file) return;
    setIsVerifying(true);
    setError(null);

    try {
      const hash = await calculateSHA256(file);
      const exif = await extractExifData(file);

      let onChain: OnChainRecord | null = null;
      let ipfsMetadata: Record<string, unknown> | null = null;
      let localRecord: OnChainRecord | null = null;

      const local = localLedger.getRecord(hash);
      if (local) {
        localRecord = local;
      }

      if (publicClient) {
        try {
          const contractResult = await publicClient.readContract({
            ...mediaRegistryContractConfig,
            functionName: 'getMedia',
            args: [hash],
          }) as readonly [string, string, bigint, string, boolean];

          if (
            contractResult &&
            contractResult[4] === true &&
            contractResult[0] !== '0x0000000000000000000000000000000000000000'
          ) {
            onChain = {
              creator: contractResult[0],
              ipfsCID: contractResult[1],
              timestamp: Number(contractResult[2]),
              locationData: contractResult[3],
              exists: true,
            };

            try {
              const gateway = process.env.NEXT_PUBLIC_GATEWAY_URL || 'gateway.pinata.cloud';
              const response = await fetch(`https://${gateway}/ipfs/${contractResult[1]}/metadata.json`);
              const contentType = response.headers.get('content-type') || '';
              if (response.ok && contentType.includes('application/json')) {
                ipfsMetadata = (await response.json()) as Record<string, unknown>;
              }
            } catch (e) {
              console.warn('Failed to fetch IPFS metadata:', e);
            }
          }
        } catch (e) {
          console.warn('Blockchain read failed:', e);
        }
      }

      setResult({
        hash,
        onChain,
        ipfsMetadata,
        exif,
        localRecord,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsVerifying(false);
    }
  };

  const reset = useCallback(() => {
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setFile(null);
    setResult(null);
    setError(null);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-[28px] sm:text-[34px] leading-[1.18] font-semibold tracking-[-0.02em] text-[var(--label)]">
            Blockchain verification
          </h1>
          <p className="text-[15px] text-[var(--label-2)] max-w-2xl leading-relaxed">
            Compute a local SHA-256 digest and verify provenance against the Polygon Amoy MediaRegistry contract, IPFS, and embedded EXIF.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--label-2)]">
            <Wallet className="w-4 h-4 stroke-[1.5]" />
            <span>{isConnected && address ? 'Wallet ready' : 'Read-only RPC'}</span>
          </div>
          <ConnectWallet />
        </div>
      </div>

      {/* Drop Zone / Preview */}
      <FileDropZone
        file={file}
        preview={preview}
        onFileSelect={handleFileSelect}
        onRemove={reset}
        isProcessing={isVerifying}
        acceptedTypes={['image/*']}
        maxSizeMB={50}
      >
        <button
          type="button"
          onClick={verifyImage}
          disabled={isVerifying || !file}
          className="min-h-[44px] sm:min-h-[36px] px-4 bg-[var(--accent-fill)] hover:opacity-95 text-white font-semibold text-[13px] rounded-[10px] transition-[opacity,transform] duration-150 active:scale-[0.98] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
        >
          {isVerifying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin stroke-[1.5]" />
              <span>Verifying…</span>
            </>
          ) : (
            <>
              <Hash className="w-4 h-4 stroke-[1.5]" />
              <span>Verify on Chain</span>
            </>
          )}
        </button>
      </FileDropZone>

      {error && (
        <div className="apple-card border-[var(--red)]/30 bg-[var(--red-tint)] p-4 text-[14px] text-[var(--red-text)]">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-6 animate-proof-enter">
          {/* Grouped Hash & Status Sheet */}
          <div className="apple-card divide-y divide-[var(--separator-subtle)] overflow-hidden">
            {/* SHA-256 Hash */}
            <div className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-medium text-[var(--label-2)]">SHA-256 Hash</h2>
                <button
                  type="button"
                  onClick={() => copyToClipboard(result.hash, 'hash')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)] hover:opacity-80 transition-opacity cursor-pointer min-h-[32px] px-2 rounded-[6px]"
                >
                  {copiedKey === 'hash' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--green-text)] stroke-[1.5]" />
                      <span className="text-[var(--green-text)]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <code className="font-mono text-[13px] text-[var(--label)] break-all tabular-nums block">
                {result.hash}
              </code>
            </div>

            {/* Verification Status List */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)]">
              <div className="p-5 flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    result.onChain
                      ? 'bg-[var(--green-tint)] text-[var(--green-text)]'
                      : 'bg-[var(--red-tint)] text-[var(--red-text)]'
                  }`}
                >
                  {result.onChain ? (
                    <Check className="w-4 h-4 stroke-[1.5]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 stroke-[1.5]" />
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="text-[14px] font-semibold text-[var(--label)]">On-Chain Registry</div>
                  <p className="text-[13px] text-[var(--label-2)]">
                    {result.onChain ? 'Found in MediaRegistry contract' : 'Not registered on Polygon Amoy'}
                  </p>
                </div>
              </div>

              <div className="p-5 flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    result.localRecord
                      ? 'bg-[var(--green-tint)] text-[var(--green-text)]'
                      : 'bg-[var(--orange-tint)] text-[var(--orange-text)]'
                  }`}
                >
                  {result.localRecord ? (
                    <Check className="w-4 h-4 stroke-[1.5]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 stroke-[1.5]" />
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="text-[14px] font-semibold text-[var(--label)]">Local Ledger</div>
                  <p className="text-[13px] text-[var(--label-2)]">
                    {result.localRecord ? 'Found in local cache' : 'Not in local ledger'}
                  </p>
                </div>
              </div>

              <div className="p-5 flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    result.ipfsMetadata
                      ? 'bg-[var(--green-tint)] text-[var(--green-text)]'
                      : 'bg-[var(--fill-2)] text-[var(--label-2)]'
                  }`}
                >
                  {result.ipfsMetadata ? (
                    <FileText className="w-4 h-4 stroke-[1.5]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 stroke-[1.5]" />
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="text-[14px] font-semibold text-[var(--label)]">IPFS Metadata</div>
                  <p className="text-[13px] text-[var(--label-2)]">
                    {result.ipfsMetadata ? 'Metadata resolved from IPFS' : 'No IPFS metadata found'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* On-Chain Details */}
          {result.onChain && (() => {
            const onChain = result.onChain!;
            const onChainMapUrl = getOpenStreetMapUrl(onChain.locationData);
            return (
              <div className="apple-card divide-y divide-[var(--separator-subtle)] overflow-hidden">
                <div className="px-5 py-3.5 bg-[var(--bg-2)]">
                  <h2 className="text-[13px] font-semibold text-[var(--label)]">On-Chain Record</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)]">
                  <div className="p-5 space-y-1">
                    <div className="text-xs text-[var(--label-2)]">Creator</div>
                    <div className="font-mono text-[13px] text-[var(--label)] flex items-center gap-2 break-all">
                      <span>{onChain.creator}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(onChain.creator, 'creator')}
                        className="text-[var(--accent-text)] hover:opacity-80 shrink-0 cursor-pointer"
                        aria-label="Copy creator address"
                      >
                        {copiedKey === 'creator' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--green-text)] stroke-[1.5]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="p-5 space-y-1">
                    <div className="text-xs text-[var(--label-2)]">Timestamp</div>
                    <div className="font-mono text-[13px] text-[var(--label)] flex items-center gap-2 tabular-nums">
                      <span>{formatLocalTimestamp(onChain.timestamp)}</span>
                      <Clock className="w-3.5 h-3.5 text-[var(--label-2)] stroke-[1.5]" />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)]">
                  <div className="p-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--label-2)]">Uploaded Media Link (IPFS)</span>
                      <div className="flex items-center gap-3">
                        <a
                          href={getIpfsGatewayUrl(onChain.ipfsCID)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                        >
                          <span>Pinata</span>
                          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                        </a>
                        <a
                          href={getIpfsIoUrl(onChain.ipfsCID)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                        >
                          <span>ipfs.io</span>
                          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                        </a>
                      </div>
                    </div>
                    <a
                      href={getIpfsGatewayUrl(onChain.ipfsCID)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block font-mono text-[13px] text-[var(--accent-text)] hover:underline break-all"
                    >
                      {getIpfsGatewayUrl(onChain.ipfsCID)}
                    </a>
                    <div className="font-mono text-xs text-[var(--label-2)] break-all flex items-center gap-2">
                      <span>CID: {onChain.ipfsCID}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(onChain.ipfsCID, 'cid')}
                        className="text-[var(--accent-text)] hover:opacity-80 shrink-0 cursor-pointer"
                        aria-label="Copy IPFS CID"
                      >
                        {copiedKey === 'cid' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--green-text)] stroke-[1.5]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="p-5 space-y-1">
                    <div className="text-xs text-[var(--label-2)]">Location</div>
                    <div className="font-mono text-[13px] text-[var(--label)] flex items-center gap-2">
                      <span>{onChain.locationData || 'Not provided'}</span>
                      {onChainMapUrl && (
                        <a
                          href={onChainMapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--accent-text)] hover:opacity-80 shrink-0"
                          aria-label="Open location on OpenStreetMap"
                        >
                          <MapPin className="w-3.5 h-3.5 stroke-[1.5]" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* IPFS Metadata */}
          {result.ipfsMetadata && (
            <div className="apple-card overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--bg-2)] border-b border-[var(--separator-subtle)]">
                <h2 className="text-[13px] font-semibold text-[var(--label)]">IPFS Metadata</h2>
              </div>
              <pre className="p-5 text-xs font-mono text-[var(--label-2)] overflow-auto max-h-64">
                {JSON.stringify(result.ipfsMetadata, null, 2)}
              </pre>
            </div>
          )}

          {/* EXIF Data */}
          {result.exif && (
            <div className="apple-card overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--bg-2)] border-b border-[var(--separator-subtle)] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[var(--label)]">EXIF Data</h2>
                <span className="text-xs font-mono text-[var(--label-2)] tabular-nums">
                  {result.exif.hasExif ? `${result.exif.exifTagsCount} tags` : 'No EXIF'}
                </span>
              </div>
              {result.exif.hasExif ? (
                <dl className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)]">
                  <div className="divide-y divide-[var(--separator-subtle)]">
                    {(result.exif.make || result.exif.model) && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">Camera</dt>
                        <dd className="font-mono text-[var(--label)] text-right">
                          {result.exif.make && result.exif.model
                            ? result.exif.model.toLowerCase().startsWith(result.exif.make.toLowerCase())
                              ? result.exif.model
                              : `${result.exif.make} ${result.exif.model}`
                            : result.exif.model || result.exif.make}
                        </dd>
                      </div>
                    )}
                    {result.exif.exposureTime && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">Exposure</dt>
                        <dd className="font-mono text-[var(--label)] tabular-nums">
                          {result.exif.exposureTime}s
                        </dd>
                      </div>
                    )}
                    {result.exif.fNumber && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">Aperture</dt>
                        <dd className="font-mono text-[var(--label)] tabular-nums">
                          {/^f\//i.test(result.exif.fNumber) ? result.exif.fNumber : `f/${result.exif.fNumber}`}
                        </dd>
                      </div>
                    )}
                  </div>
                  <div className="divide-y divide-[var(--separator-subtle)]">
                    {result.exif.iso && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">ISO</dt>
                        <dd className="font-mono text-[var(--label)] tabular-nums">{result.exif.iso}</dd>
                      </div>
                    )}
                    {result.exif.dateTimeOriginal && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">Date Taken</dt>
                        <dd className="font-mono text-[var(--label)] tabular-nums">{result.exif.dateTimeOriginal}</dd>
                      </div>
                    )}
                    {result.exif.latitude !== undefined && result.exif.longitude !== undefined && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">GPS</dt>
                        <dd className="font-mono text-[var(--label)] tabular-nums flex items-center gap-2">
                          <span>
                            {result.exif.latitude.toFixed(6)}, {result.exif.longitude.toFixed(6)}
                          </span>
                          <a
                            href={getOpenStreetMapUrl(null, result.exif.latitude, result.exif.longitude) ?? '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 font-sans text-xs"
                          >
                            <MapPin className="w-3.5 h-3.5 stroke-[1.5]" />
                            Map
                          </a>
                        </dd>
                      </div>
                    )}
                    {result.exif.software && (
                      <div className="px-5 py-3 flex items-center justify-between gap-4 text-[13px]">
                        <dt className="text-[var(--label-2)]">Software</dt>
                        <dd className="font-mono text-[var(--label)] text-right truncate">{result.exif.software}</dd>
                      </div>
                    )}
                  </div>
                </dl>
              ) : (
                <p className="p-5 text-[14px] text-[var(--label-2)]">
                  No EXIF tags embedded in this image.
                </p>
              )}
            </div>
          )}

          {/* Local Ledger */}
          {result.localRecord && !result.onChain && (
            <div className="apple-card overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--bg-2)] border-b border-[var(--separator-subtle)] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[var(--label)]">Local Ledger Record (Demo)</h2>
                <Link href="/" className="text-xs font-medium text-[var(--accent-text)] hover:underline">
                  Capture Page
                </Link>
              </div>
              <dl className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)] text-[13px]">
                <div className="divide-y divide-[var(--separator-subtle)]">
                  <div className="px-5 py-3 space-y-0.5">
                    <dt className="text-xs text-[var(--label-2)]">Creator</dt>
                    <dd className="font-mono text-[var(--label)] break-all">{result.localRecord.creator}</dd>
                  </div>
                  <div className="px-5 py-3 space-y-0.5">
                    <dt className="text-xs text-[var(--label-2)]">Timestamp</dt>
                    <dd className="font-mono text-[var(--label)] tabular-nums">
                      {formatLocalTimestamp(result.localRecord.timestamp)}
                    </dd>
                  </div>
                </div>
                <div className="divide-y divide-[var(--separator-subtle)]">
                  <div className="px-5 py-3 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-xs text-[var(--label-2)]">Uploaded Media Link (IPFS)</dt>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(getIpfsGatewayUrl(result.localRecord!.ipfsCID), 'local-cid')
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:opacity-80 cursor-pointer"
                        >
                          {copiedKey === 'local-cid' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--green-text)] stroke-[1.5]" />
                              <span className="text-[var(--green-text)]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                              <span>Copy URL</span>
                            </>
                          )}
                        </button>
                        <a
                          href={getIpfsGatewayUrl(result.localRecord.ipfsCID)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                        >
                          <span>Open Media</span>
                          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                        </a>
                        <a
                          href={getIpfsIoUrl(result.localRecord.ipfsCID)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                        >
                          <span>ipfs.io</span>
                          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                        </a>
                      </div>
                    </div>
                    <dd className="space-y-1">
                      <a
                        href={getIpfsGatewayUrl(result.localRecord.ipfsCID)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block font-mono text-[13px] text-[var(--accent-text)] hover:underline break-all"
                      >
                        {getIpfsGatewayUrl(result.localRecord.ipfsCID)}
                      </a>
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-mono text-xs text-[var(--label-2)] break-all">
                          CID: {result.localRecord.ipfsCID}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(result.localRecord!.ipfsCID, 'local-cid-only')
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:opacity-80 cursor-pointer shrink-0"
                          aria-label="Copy IPFS CID"
                        >
                          {copiedKey === 'local-cid-only' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--green-text)] stroke-[1.5]" />
                              <span className="text-[var(--green-text)]">Copied CID</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                              <span>Copy CID</span>
                            </>
                          )}
                        </button>
                      </div>
                    </dd>
                  </div>
                  <div className="px-5 py-3 space-y-0.5">
                    <dt className="text-xs text-[var(--label-2)]">Location</dt>
                    <dd className="font-mono text-[var(--label)]">
                      {result.localRecord.locationData || 'Not provided'}
                    </dd>
                  </div>
                </div>
              </dl>
              <p className="px-5 py-3 bg-[var(--bg-2)] border-t border-[var(--separator-subtle)] text-xs text-[var(--label-2)]">
                This record exists only in local browser storage. Register on-chain via the{' '}
                <Link href="/" className="text-[var(--accent-text)] hover:underline">
                  Capture page
                </Link>.
              </p>
            </div>
          )}
        </div>
      )}

      {isVerifying && !result && (
        <div className="apple-card p-8 text-center">
          <Loader2 className="w-6 h-6 animate-spin stroke-[1.5] mx-auto text-[var(--accent-text)] mb-3" />
          <p className="text-[14px] text-[var(--label-2)]">Verifying on blockchain…</p>
        </div>
      )}
    </div>
  );
}
