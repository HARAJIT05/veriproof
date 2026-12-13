'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useAccount, useWriteContract } from 'wagmi';
import {
  Camera,
  Loader2,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  calculateSHA256,
  buildMediaMetadata,
  formatLocalTimestamp,
  getImageDimensions,
  getOpenStreetMapUrl,
  ImageMetadata,
} from '@/utils/hashHelper';
import {
  localLedger,
  mediaRegistryContractConfig,
  LEDGER_UPDATED_EVENT,
  OnChainRecord,
  getIpfsGatewayUrl,
  getIpfsIoUrl,
} from '@/utils/web3Config';
import { analyzeImageWithMirage, MirageAnalysis } from '@/utils/mirageTypes';
import MirageAnalysisSection from '@/components/MirageAnalysisSection';

export default function CameraCapture() {
  const { address, isConnected } = useAccount();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [stepStatus, setStepStatus] = useState<string>('');

  const [fileHash, setFileHash] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<ImageMetadata | null>(null);
  const [ipfsCID, setIpfsCID] = useState<string | null>(null);
  const [isLiveIpfs, setIsLiveIpfs] = useState<boolean>(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [isRealOnChain, setIsRealOnChain] = useState<boolean>(false);
  const [isAnchored, setIsAnchored] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [mirageAnalysis, setMirageAnalysis] = useState<MirageAnalysis | null>(null);
  const [isAnalyzingMirage, setIsAnalyzingMirage] = useState<boolean>(false);
  const [mirageError, setMirageError] = useState<string | null>(null);
  const [recentUploads, setRecentUploads] = useState<Array<{ hash: string; record: OnChainRecord }>>([]);

  const { writeContractAsync } = useWriteContract();

  useEffect(() => {
    const syncUploads = () => {
      const entries = Object.entries(localLedger.getAllRecords())
        .map(([hash, record]) => ({ hash, record }))
        .sort((a, b) => (b.record.timestamp || 0) - (a.record.timestamp || 0));
      setRecentUploads(entries);
    };

    syncUploads();
    window.addEventListener(LEDGER_UPDATED_EVENT, syncUploads);
    window.addEventListener('storage', syncUploads);
    return () => {
      window.removeEventListener(LEDGER_UPDATED_EVENT, syncUploads);
      window.removeEventListener('storage', syncUploads);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const runMirageAnalysis = async (file: File) => {
    setIsAnalyzingMirage(true);
    setMirageAnalysis(null);
    setMirageError(null);
    try {
      const result = await analyzeImageWithMirage(file);
      setMirageAnalysis(result);
    } catch (err: unknown) {
      setMirageError(
        err instanceof Error ? err.message : 'Local Mirage analysis unavailable'
      );
    } finally {
      setIsAnalyzingMirage(false);
    }
  };

  const handleSelectedFile = async (file: File) => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);

    setSelectedFile(file);
    setImagePreview(URL.createObjectURL(file));
    setErrorMessage(null);
    setIsAnchored(false);
    setTxHash(null);
    setIpfsCID(null);
    setFileHash(null);

    void runMirageAnalysis(file);
    await processMediaCapture(file);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await handleSelectedFile(file);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      handleSelectedFile(file);
    }
  };

  const processMediaCapture = async (file: File) => {
    setIsProcessing(true);
    setStepStatus('Reading photo EXIF and GPS metadata');

    try {
      const dimensions = await getImageDimensions(file);
      const meta = await buildMediaMetadata(file, dimensions);
      setMetadata(meta);

      setStepStatus('Computing SHA-256 in browser memory');
      const calculatedHash = await calculateSHA256(file);
      setFileHash(calculatedHash);

      setStepStatus('Pinning raw media to IPFS');
      const formData = new FormData();
      formData.append('file', file);

      const pinataRes = await fetch('/api/pinata', {
        method: 'POST',
        body: formData,
      });

      if (!pinataRes.ok) {
        throw new Error('Failed to upload media to the IPFS endpoint');
      }

      const pinataData = await pinataRes.json();
      const cid = pinataData.ipfsCID;
      setIpfsCID(cid);
      setIsLiveIpfs(pinataData.isLive ?? false);

      setStepStatus('Anchoring proof on Polygon Amoy');

      let isRealTx = false;
      let generatedTxHash: string | null = null;
      const creatorAddr = address || '0x3A94F81719b22295B14f6b643a6d71C7A902e887';

      if (isConnected) {
        try {
          const tx = await writeContractAsync({
            ...mediaRegistryContractConfig,
            functionName: 'registerMedia',
            args: [calculatedHash, cid, meta.locationData],
          });
          generatedTxHash = tx;
          isRealTx = true;
        } catch (contractErr: unknown) {
          const errText =
            contractErr instanceof Error ? contractErr.message : String(contractErr);
          console.warn('On-chain write note: fallback to local ledger anchor', errText);
        }
      }

      if (!generatedTxHash) {
        generatedTxHash = `local_demo_${calculatedHash.substring(0, 16)}`;
      }

      setTxHash(generatedTxHash);
      setIsRealOnChain(isRealTx);

      localLedger.saveRecord(calculatedHash, {
        creator: creatorAddr,
        ipfsCID: cid,
        timestamp: meta.timestamp,
        locationData: meta.locationData,
        exists: true,
        txHash: generatedTxHash,
        fileName: meta.fileName,
        isLiveIpfs: Boolean(pinataData.isLive),
      });

      setIsAnchored(true);
      setStepStatus('Provenance anchored');
    } catch (err: unknown) {
      console.error(err);
      const errMsg =
        err instanceof Error ? err.message : 'An error occurred during capture';
      setErrorMessage(errMsg);
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const resetCapture = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setSelectedFile(null);
    setImagePreview(null);
    setIsAnchored(false);
    setFileHash(null);
    setIpfsCID(null);
    setTxHash(null);
    setErrorMessage(null);
    setMirageAnalysis(null);
    setMirageError(null);
    setIsAnalyzingMirage(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const locationMapUrl = metadata
    ? getOpenStreetMapUrl(metadata.locationData, metadata.latitude, metadata.longitude)
    : null;

  return (
    <div className="w-full space-y-6">
      {/* Page header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <h1 className="text-[28px] sm:text-[34px] leading-[1.18] font-semibold tracking-[-0.02em] text-[var(--label)]">
            Cryptographic camera
          </h1>
          <p className="text-[15px] text-[var(--label-2)] leading-relaxed">
            Hash raw photo bytes in memory at capture, pin the file to IPFS, and anchor its provenance proof on Polygon Amoy.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="min-h-[44px] px-4 bg-[var(--accent-fill)] hover:opacity-95 text-white font-semibold text-[15px] rounded-[12px] transition-[opacity,transform] duration-150 cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <Camera className="w-4 h-4 stroke-[1.5] shrink-0" />
            <span>Capture Photo</span>
          </button>

          <Link
            href="/verify"
            className="min-h-[44px] px-4 bg-[var(--fill-2)] hover:bg-[var(--fill)] text-[var(--accent-text)] font-medium text-[15px] rounded-[12px] transition-colors duration-150 inline-flex items-center justify-center"
          >
            Verify Media
          </Link>
        </div>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          capture="environment"
          className="hidden"
        />
      </div>

      {/* Error banner */}
      {errorMessage && (
        <div className="apple-card border-[var(--red)]/30 bg-[var(--red-tint)] p-4 flex items-center gap-3 text-[var(--red-text)] text-[14px]">
          <AlertCircle className="w-4 h-4 stroke-[1.5] shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Initial capture drop zone */}
      {!selectedFile && !isProcessing && (
        <div
          role="button"
          tabIndex={0}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`apple-card p-10 sm:p-14 text-center cursor-pointer transition-[border-color,background-color] duration-150 border-dashed ${
            isDragging
              ? 'border-[var(--accent)] bg-[var(--fill-2)]'
              : 'border-[var(--separator)] hover:border-[var(--accent)]'
          }`}
        >
          <div className="max-w-sm mx-auto space-y-3">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-[12px] bg-[var(--fill-2)] text-[var(--accent-text)]">
              <Camera className="w-5 h-5 stroke-[1.5]" />
            </div>

            <div className="space-y-1">
              <h2 className="text-[17px] font-semibold text-[var(--label)]">
                Open camera or drop an image
              </h2>
              <p className="text-[14px] text-[var(--label-2)] leading-relaxed">
                Supports PNG, JPG, WebP, and TIFF — SHA-256 runs locally before network upload
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Processing state */}
      {isProcessing && (
        <div className="apple-card p-12 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-[12px] bg-[var(--fill-2)] text-[var(--accent-text)]">
            <Loader2 className="w-5 h-5 animate-spin stroke-[1.5]" />
          </div>
          <div className="space-y-1">
            <div className="text-[17px] font-semibold text-[var(--label)]">
              Sealing capture
            </div>
            <p className="text-[13px] font-mono text-[var(--label-2)]">{stepStatus}</p>
          </div>
        </div>
      )}

      {/* Provenance Proof Sheet */}
      {isAnchored && imagePreview && metadata && fileHash && ipfsCID && (
        <div className="apple-card animate-proof-enter overflow-hidden">
          {/* Sheet header */}
          <div className="px-5 py-4 border-b border-[var(--separator-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)] shrink-0" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[17px] font-semibold text-[var(--label)]">
                    Provenance certificate
                  </h2>
                  <span className="text-xs font-mono text-[var(--green-text)] bg-[var(--green-tint)] px-2 py-0.5 rounded-[6px]">
                    {isRealOnChain ? 'Anchored on Amoy 80002' : 'Recorded in local ledger'}
                  </span>
                </div>
                <p className="text-xs font-mono text-[var(--label-2)] tabular-nums mt-0.5">
                  {formatLocalTimestamp(metadata.timestamp)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetCapture}
              className="min-h-[40px] px-3.5 inline-flex items-center gap-2 bg-[var(--fill-2)] hover:bg-[var(--fill)] text-[var(--label)] text-[13px] font-medium rounded-[10px] transition-colors duration-150 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className="w-4 h-4 text-[var(--label-2)] stroke-[1.5]" />
              <span>Capture New</span>
            </button>
          </div>

          {/* Two-column specimen contact sheet */}
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left: Framed photographic specimen */}
            <div className="md:col-span-5 p-5 bg-[var(--bg-2)] md:border-r border-b md:border-b-0 border-[var(--separator-subtle)] flex flex-col justify-between gap-4">
              <div className="flex-1 min-h-[240px] flex items-center justify-center p-3 rounded-[12px] bg-[var(--bg-cell)] border border-[var(--separator-subtle)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreview}
                  alt="Captured specimen"
                  className="w-full h-auto max-h-[300px] object-contain rounded-[6px]"
                />
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-[var(--label-2)] tabular-nums">
                <span className="truncate max-w-[200px] text-[var(--label)]">
                  {metadata.fileName}
                </span>
                <span>
                  {(metadata.fileSize / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>

            {/* Right: Grouped cryptographic ledger */}
            <div className="md:col-span-7 divide-y divide-[var(--separator-subtle)]">
              {/* SHA-256 Hash */}
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[var(--label-2)]">SHA-256 hash</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(fileHash, 'hash')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)] hover:opacity-80 transition-opacity duration-150 cursor-pointer min-h-[32px] px-2 rounded-[6px]"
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
                <div className="text-[13px] font-mono text-[var(--label)] break-all select-all tabular-nums leading-relaxed">
                  {fileHash}
                </div>
              </div>

              {/* Uploaded Media URL & IPFS CID */}
              <div className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] text-[var(--label-2)]">Uploaded media link (IPFS)</span>
                  {isLiveIpfs ? (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(getIpfsGatewayUrl(ipfsCID), 'ipfs-url')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:opacity-80 transition-opacity duration-150 cursor-pointer min-h-[28px] px-1.5 rounded-[6px]"
                      >
                        {copiedKey === 'ipfs-url' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--green-text)] stroke-[1.5]" />
                            <span className="text-[var(--green-text)]">Copied URL</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <a
                        href={getIpfsGatewayUrl(ipfsCID)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                      >
                        <span>Pinata</span>
                        <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                      </a>
                      <a
                        href={getIpfsIoUrl(ipfsCID)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                      >
                        <span>ipfs.io</span>
                        <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                      </a>
                    </div>
                  ) : (
                    <span className="text-xs font-mono text-[var(--label-2)]">
                      Simulated CID (offline demo)
                    </span>
                  )}
                </div>
                {isLiveIpfs ? (
                  <a
                    href={getIpfsGatewayUrl(ipfsCID)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-[13px] font-mono text-[var(--accent-text)] hover:underline break-all leading-relaxed"
                  >
                    {getIpfsGatewayUrl(ipfsCID)}
                  </a>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono text-[var(--label-2)] break-all select-all tabular-nums">
                    CID: {ipfsCID}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(ipfsCID, 'cid')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:opacity-80 transition-opacity duration-150 cursor-pointer shrink-0 min-h-[28px] px-1.5 rounded-[6px]"
                    aria-label="Copy IPFS CID"
                  >
                    {copiedKey === 'cid' ? (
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
              </div>

              {/* Capture location & transaction */}
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--separator-subtle)]">
                <div className="p-5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[var(--label-2)]">Capture location</span>
                    {locationMapUrl && (
                      <a
                        href={locationMapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                      >
                        <span>Map</span>
                        <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                      </a>
                    )}
                  </div>
                  <span className="text-[13px] font-mono text-[var(--label)] tabular-nums block truncate">
                    {metadata.locationData}
                  </span>
                </div>
                <div className="p-5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] text-[var(--label-2)]">Transaction</span>
                    {isRealOnChain && txHash && (
                      <a
                        href={`https://amoy.polygonscan.com/tx/${txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
                      >
                        <span>PolygonScan</span>
                        <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                      </a>
                    )}
                  </div>
                  <span className="text-[13px] font-mono text-[var(--label)] tabular-nums block truncate">
                    {txHash}
                  </span>
                </div>
              </div>

              {/* Optical sensor & EXIF */}
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-[var(--label-2)]">Optical sensor and EXIF</span>
                  <span className="text-xs font-mono text-[var(--label-2)] tabular-nums">
                    {metadata.hasExif
                      ? `${metadata.exifTagsCount} tags read`
                      : metadata.megapixels || 'Native'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[13px] font-mono">
                  <div className="space-y-1">
                    <dt className="text-xs text-[var(--label-2)] font-sans">Resolution</dt>
                    <dd className="text-[var(--label)] tabular-nums">
                      {metadata.width && metadata.height
                        ? `${metadata.width} × ${metadata.height}`
                        : 'Native'}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs text-[var(--label-2)] font-sans">Aspect ratio</dt>
                    <dd className="text-[var(--label)] tabular-nums">
                      {metadata.aspectRatio || 'Native'}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs text-[var(--label-2)] font-sans">Aperture</dt>
                    <dd className="text-[var(--label)] tabular-nums">
                      {metadata.fNumber || '—'}
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs text-[var(--label-2)] font-sans">Shutter / ISO</dt>
                    <dd className="text-[var(--label)] tabular-nums">
                      {metadata.exposureTime ? `${metadata.exposureTime}s` : '—'}
                      {metadata.iso
                        ? ` · ${metadata.iso.replace(/^ISO\s*/i, 'ISO ')}`
                        : ''}
                    </dd>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <dt className="text-xs text-[var(--label-2)] font-sans">Camera hardware</dt>
                    <dd className="text-[var(--label)] truncate">{metadata.cameraSensor}</dd>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <dt className="text-xs text-[var(--label-2)] font-sans">Lens</dt>
                    <dd className="text-[var(--label)] truncate">
                      {metadata.lensModel || metadata.focalLength || 'Integrated optical sensor'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Local Cactus Mirage visual analysis */}
              <MirageAnalysisSection
                analysis={mirageAnalysis}
                isLoading={isAnalyzingMirage}
                error={mirageError}
              />
            </div>
          </div>
        </div>
      )}

      {/* Persistent Uploaded Media Links */}
      {recentUploads.length > 0 && (
        <div className="apple-card overflow-hidden">
          <div className="px-5 py-3.5 bg-[var(--bg-2)] border-b border-[var(--separator-subtle)] flex items-center justify-between gap-4">
            <h2 className="text-[14px] font-semibold text-[var(--label)]">
              Uploaded Media Links
            </h2>
            <span className="text-xs font-mono text-[var(--label-2)] tabular-nums">
              {recentUploads.length} {recentUploads.length === 1 ? 'file' : 'files'}
            </span>
          </div>
          <div className="divide-y divide-[var(--separator-subtle)]">
            {recentUploads.map(({ hash, record }) => {
              const gatewayUrl = getIpfsGatewayUrl(record.ipfsCID);
              const ipfsIoUrl = getIpfsIoUrl(record.ipfsCID);
              const isRealTxHash = Boolean(record.txHash && record.txHash.startsWith('0x'));

              return (
                <div
                  key={hash}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium text-[var(--label)] truncate max-w-[260px]">
                        {record.fileName || 'Captured media'}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--label-2)] tabular-nums">
                        {formatLocalTimestamp(record.timestamp)}
                      </span>
                    </div>
                    <a
                      href={gatewayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xs font-mono text-[var(--accent-text)] hover:underline truncate"
                    >
                      {gatewayUrl}
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(record.ipfsCID, `list-cid-${hash}`)}
                      className="inline-flex items-center gap-1 text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
                    >
                      {copiedKey === `list-cid-${hash}` ? (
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
                    <button
                      type="button"
                      onClick={() => copyToClipboard(gatewayUrl, `list-${hash}`)}
                      className="inline-flex items-center gap-1 text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
                    >
                      {copiedKey === `list-${hash}` ? (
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
                      href={gatewayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
                    >
                      <span>Open Media</span>
                      <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                    </a>
                    <a
                      href={ipfsIoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
                    >
                      <span>ipfs.io</span>
                      <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                    </a>
                    {isRealTxHash && record.txHash && (
                      <a
                        href={`https://amoy.polygonscan.com/tx/${record.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
                      >
                        <span>Tx</span>
                        <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
