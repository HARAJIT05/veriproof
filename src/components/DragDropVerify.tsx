'use client';

import React, { useState, useRef, useEffect } from 'react';
import { usePublicClient } from 'wagmi';
import {
  Upload,
  ExternalLink,
  Loader2,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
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
} from '@/utils/web3Config';
import { analyzeImageWithMirage, MirageAnalysis } from '@/utils/mirageTypes';
import { analyzeImageForensically, ForensicAnalysis } from '@/utils/forensicTypes';
import MirageAnalysisSection from '@/components/MirageAnalysisSection';
import ForensicAnalysisSection from '@/components/ForensicAnalysisSection';

function ViewfinderMarks() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t border-l border-white/[0.22]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t border-r border-white/[0.22]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-3 w-3 h-3 border-b border-l border-white/[0.22]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-3 w-3 h-3 border-b border-r border-white/[0.22]"
      />
    </>
  );
}

export default function DragDropVerify() {
  const publicClient = usePublicClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [calculatedHash, setCalculatedHash] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [droppedExif, setDroppedExif] = useState<ParsedExif | null>(null);

  const [verificationResult, setVerificationResult] = useState<{
    isAuthentic: boolean;
    record: OnChainRecord | null;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [mirageAnalysis, setMirageAnalysis] = useState<MirageAnalysis | null>(null);
  const [isAnalyzingMirage, setIsAnalyzingMirage] = useState<boolean>(false);
  const [mirageError, setMirageError] = useState<string | null>(null);

  const [forensicAnalysis, setForensicAnalysis] = useState<ForensicAnalysis | null>(null);
  const [isAnalyzingForensic, setIsAnalyzingForensic] = useState<boolean>(false);
  const [forensicError, setForensicError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (filePreview) URL.revokeObjectURL(filePreview);
    };
  }, [filePreview]);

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

  const runForensicAnalysis = async (file: File) => {
    setIsAnalyzingForensic(true);
    setForensicAnalysis(null);
    setForensicError(null);
    try {
      const result = await analyzeImageForensically(file);
      setForensicAnalysis(result);
    } catch (err: unknown) {
      setForensicError(
        err instanceof Error ? err.message : 'Local forensic analysis unavailable'
      );
    } finally {
      setIsAnalyzingForensic(false);
    }
  };

  const handleFileDrop = async (file: File) => {
    if (filePreview) URL.revokeObjectURL(filePreview);

    setFileName(file.name);
    setFilePreview(URL.createObjectURL(file));
    setVerificationResult(null);
    setDroppedExif(null);
    setIsVerifying(true);

    void runMirageAnalysis(file);
    void runForensicAnalysis(file);

    try {
      const hash = await calculateSHA256(file);
      setCalculatedHash(hash);

      const exif = await extractExifData(file);
      setDroppedExif(exif);

      let record: OnChainRecord | null = null;

      const localRec = localLedger.getRecord(hash);
      if (localRec && localRec.exists) {
        record = localRec;
      } else if (publicClient) {
        try {
          const contractData = (await publicClient.readContract({
            ...mediaRegistryContractConfig,
            functionName: 'getMedia',
            args: [hash],
          })) as [string, string, bigint, string, boolean];

          const [creator, ipfsCID, timestamp, locationData, exists] = contractData;

          if (exists && creator !== '0x0000000000000000000000000000000000000000') {
            record = {
              creator,
              ipfsCID,
              timestamp: Number(timestamp),
              locationData,
              exists: true,
            };
          }
        } catch (contractErr) {
          console.warn('Smart contract read note:', contractErr);
        }
      }

      if (record && record.exists) {
        setVerificationResult({ isAuthentic: true, record });
      } else {
        setVerificationResult({ isAuthentic: false, record: null });
      }
    } catch (err) {
      console.error('Verification error:', err);
      setVerificationResult({ isAuthentic: false, record: null });
    } finally {
      setIsVerifying(false);
    }
  };

  const resetVerify = () => {
    if (filePreview) URL.revokeObjectURL(filePreview);
    setFilePreview(null);
    setCalculatedHash(null);
    setFileName('');
    setDroppedExif(null);
    setVerificationResult(null);
    setMirageAnalysis(null);
    setMirageError(null);
    setIsAnalyzingMirage(false);
    setForensicAnalysis(null);
    setForensicError(null);
    setIsAnalyzingForensic(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileDrop(e.dataTransfer.files[0]);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const formatCameraLabel = (exif: ParsedExif) => {
    if (exif.make && exif.model) {
      return exif.model.toLowerCase().startsWith(exif.make.toLowerCase())
        ? exif.model
        : `${exif.make} ${exif.model}`;
    }
    return exif.model || exif.make || 'Embedded optical sensor';
  };

  const formatExifGps = (exif: ParsedExif) => {
    if (exif.latitude === undefined || exif.longitude === undefined) {
      return null;
    }
    const coords = `${exif.latitude.toFixed(6)}, ${exif.longitude.toFixed(6)}`;
    if (exif.altitude !== undefined) {
      return `${coords} · ${Math.round(exif.altitude)}m alt`;
    }
    return coords;
  };

  const droppedGpsText = droppedExif ? formatExifGps(droppedExif) : null;
  const droppedGpsMapUrl = droppedExif
    ? getOpenStreetMapUrl(null, droppedExif.latitude, droppedExif.longitude)
    : null;
  const recordMapUrl = verificationResult?.record
    ? getOpenStreetMapUrl(verificationResult.record.locationData)
    : null;

  return (
    <div className="w-full space-y-8">
      {/* Page header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <h1 className="text-2xl sm:text-[32px] leading-[1.15] font-medium text-[#ededed]">
            Media verification
          </h1>
          <p className="text-sm text-[#a1a1a6] leading-relaxed">
            Drop any image to check its SHA-256 digest against the Polygon registry and run local Cactus Mirage visual inspection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isVerifying}
          className="h-10 px-4 bg-[#ededed] hover:bg-white text-[#0f0f10] font-medium text-sm rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 self-start md:self-auto shrink-0 active:scale-[0.98]"
        >
          <Upload className="w-4 h-4 stroke-[1.5] shrink-0" />
          <span>Select image</span>
        </button>

        <input
          type="file"
          ref={fileInputRef}
          onChange={(e) => e.target.files?.[0] && handleFileDrop(e.target.files[0])}
          accept="image/*"
          className="hidden"
        />
      </div>

      {/* Drop target */}
      {!isVerifying && !verificationResult && (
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
          className={`relative rounded-2xl border border-dashed p-12 sm:p-16 text-center cursor-pointer transition-colors duration-150 ${
            isDragging
              ? 'border-white/[0.3] bg-[#232325]'
              : 'border-white/[0.12] hover:border-white/[0.22] bg-[#19191b]'
          }`}
        >
          <ViewfinderMarks />

          <div className="max-w-sm mx-auto space-y-3">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#232325] border border-white/[0.08] text-[#a1a1a6]">
              <Upload className="w-4 h-4 stroke-[1.5]" />
            </div>

            <div className="space-y-1">
              <h2 className="text-sm font-medium text-[#ededed]">
                Drop an image file or click to browse
              </h2>
              <p className="text-xs text-[#85858b] leading-relaxed">
                Supports PNG, JPG, WebP, and TIFF. Evaluates SHA-256 against on-chain records.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Loading state */}
      {isVerifying && (
        <div className="relative bg-[#19191b] border border-white/[0.08] rounded-2xl p-12 text-center space-y-3">
          <ViewfinderMarks />
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#232325] border border-white/[0.08] text-[#ededed]">
            <Loader2 className="w-4 h-4 animate-spin stroke-[1.5]" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-medium text-[#ededed]">
              Verifying media
            </div>
            <p className="text-xs font-mono text-[#85858b]">
              Calculating SHA-256 and querying Polygon Amoy
            </p>
          </div>
        </div>
      )}

      {/* Verification Proof Sheet */}
      {!isVerifying && verificationResult && filePreview && calculatedHash && (
        <div
          className={`animate-proof-enter bg-[#19191b] border rounded-2xl overflow-hidden ${
            verificationResult.isAuthentic
              ? 'border-[#4cc38a]/30'
              : 'border-[#e5484d]/30'
          }`}
        >
          {/* Verdict header */}
          <div className="px-6 py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  verificationResult.isAuthentic ? 'bg-[#4cc38a]' : 'bg-[#e5484d]'
                }`}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-medium text-[#ededed]">
                    {verificationResult.isAuthentic
                      ? 'Authentic media record'
                      : 'Unverified media'}
                  </h2>
                  <span
                    className={`text-xs font-mono ${
                      verificationResult.isAuthentic
                        ? 'text-[#4cc38a]'
                        : 'text-[#e5484d]'
                    }`}
                  >
                    {verificationResult.isAuthentic
                      ? 'Verified on Amoy 80002'
                      : 'No record found'}
                  </span>
                </div>
                <p className="text-xs text-[#85858b]">
                  {verificationResult.isAuthentic
                    ? 'File digest matches an anchored entry in the MediaRegistry contract'
                    : 'This file does not match any registered provenance proof'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetVerify}
              className="h-8 px-3 inline-flex items-center gap-2 bg-[#232325] hover:bg-[#2c2c2f] text-[#ededed] text-xs font-medium rounded-lg border border-white/[0.08] transition-colors duration-150 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className="w-4 h-4 text-[#85858b] stroke-[1.5]" />
              <span>Verify another</span>
            </button>
          </div>

          {/* Two-column contact sheet */}
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left: Specimen preview */}
            <div className="md:col-span-5 p-6 bg-[#0f0f10] md:border-r border-b md:border-b-0 border-white/[0.08] flex flex-col justify-between gap-4">
              <div className="relative flex-1 min-h-[240px] flex items-center justify-center p-4 border border-white/[0.08] rounded-lg bg-[#141415]">
                <ViewfinderMarks />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={filePreview}
                  alt={verificationResult.isAuthentic ? 'Verified specimen' : 'Unverified specimen'}
                  className={`w-full h-auto max-h-[300px] object-contain ${
                    verificationResult.isAuthentic ? '' : 'opacity-75'
                  }`}
                />
              </div>

              <div className="text-xs font-mono text-[#a1a1a6] truncate">
                {fileName}
              </div>
            </div>

            {/* Right: Flat hairline-ruled ledger */}
            <div className="md:col-span-7 divide-y divide-white/[0.08]">
              {!verificationResult.isAuthentic && (
                <div className="p-6 space-y-1">
                  <div className="text-xs font-medium text-[#e5484d]">
                    Cryptographic mismatch
                  </div>
                  <p className="text-sm text-[#a1a1a6] leading-relaxed">
                    No matching hash exists on Polygon Amoy. Modifying a single pixel or re-encoding the image produces a completely different SHA-256 digest.
                  </p>
                </div>
              )}

              {/* SHA-256 Hash */}
              <div className="p-6 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#85858b]">
                    {verificationResult.isAuthentic
                      ? 'Matched on-chain SHA-256'
                      : 'Calculated SHA-256'}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(calculatedHash, 'hash')}
                    className="inline-flex items-center gap-1 text-xs font-mono text-[#a1a1a6] hover:text-[#ededed] transition-colors duration-150 cursor-pointer"
                  >
                    {copiedKey === 'hash' ? (
                      <>
                        <Check className="w-4 h-4 text-[#4cc38a] stroke-[1.5]" />
                        <span className="text-[#4cc38a]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#85858b] stroke-[1.5]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="text-xs font-mono text-[#ededed] break-all select-all tabular-nums leading-relaxed">
                  {calculatedHash}
                </div>
              </div>

              {/* Authentic on-chain record details */}
              {verificationResult.isAuthentic && verificationResult.record && (
                <>
                  <div className="p-6 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#85858b]">Original IPFS CID</span>
                      <a
                        href={`https://ipfs.io/ipfs/${verificationResult.record.ipfsCID}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono text-[#a1a1a6] hover:text-[#ededed] transition-colors duration-150"
                      >
                        <span>ipfs.io</span>
                        <ExternalLink className="w-4 h-4 text-[#85858b] stroke-[1.5]" />
                      </a>
                    </div>
                    <div className="text-xs font-mono text-[#a1a1a6] break-all select-all tabular-nums leading-relaxed">
                      {verificationResult.record.ipfsCID}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
                    <div className="p-6 space-y-1">
                      <span className="text-xs text-[#85858b] block">Registered time</span>
                      <span className="text-xs font-mono text-[#ededed] tabular-nums block">
                        {formatLocalTimestamp(verificationResult.record.timestamp)}
                      </span>
                    </div>
                    <div className="p-6 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#85858b]">Location</span>
                        {recordMapUrl && (
                          <a
                            href={recordMapUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-mono text-[#a1a1a6] hover:text-[#ededed] transition-colors duration-150"
                          >
                            <span>Map</span>
                            <ExternalLink className="w-4 h-4 text-[#85858b] stroke-[1.5]" />
                          </a>
                        )}
                      </div>
                      <span className="text-xs font-mono text-[#ededed] tabular-nums block truncate">
                        {verificationResult.record.locationData}
                      </span>
                    </div>
                  </div>

                  <div className="p-6 space-y-1">
                    <span className="text-xs text-[#85858b] block">Creator wallet</span>
                    <span className="text-xs font-mono text-[#a1a1a6] break-all tabular-nums block">
                      {verificationResult.record.creator}
                    </span>
                  </div>
                </>
              )}

              {/* Dropped file EXIF inspection */}
              {droppedExif && (
                <div className="p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#85858b]">File EXIF metadata</span>
                    <span className="text-xs font-mono text-[#a1a1a6] tabular-nums">
                      {droppedExif.hasExif
                        ? `${droppedExif.exifTagsCount} tags read`
                        : 'No EXIF tags'}
                    </span>
                  </div>

                  {(droppedExif.hasExif || droppedGpsMapUrl !== null) && (
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                      <div className="space-y-1">
                        <dt className="text-[#85858b] font-sans">Camera hardware</dt>
                        <dd className="text-[#ededed] truncate">
                          {formatCameraLabel(droppedExif)}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-[#85858b] font-sans">Exposure</dt>
                        <dd className="text-[#ededed] tabular-nums">
                          {droppedExif.exposureTime ? `${droppedExif.exposureTime}s` : '—'}
                          {droppedExif.fNumber ? ` · ${droppedExif.fNumber}` : ''}
                          {droppedExif.iso
                            ? ` · ISO ${droppedExif.iso.replace(/^ISO\s*/i, '')}`
                            : ''}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-[#85858b] font-sans">EXIF timestamp</dt>
                        <dd className="text-[#a1a1a6] tabular-nums truncate">
                          {droppedExif.dateTimeOriginal || 'Unspecified'}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[#85858b] font-sans">Embedded EXIF GPS</dt>
                          {droppedGpsMapUrl && (
                            <a
                              href={droppedGpsMapUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-mono text-[#a1a1a6] hover:text-[#ededed] transition-colors duration-150"
                            >
                              <span>Map</span>
                              <ExternalLink className="w-4 h-4 text-[#85858b] stroke-[1.5]" />
                            </a>
                          )}
                        </div>
                        <dd className="text-[#ededed] tabular-nums truncate">
                          {droppedGpsText || 'Not embedded'}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              )}

              {/* Local Cactus Mirage visual analysis */}
              <MirageAnalysisSection
                analysis={mirageAnalysis}
                isLoading={isAnalyzingMirage}
                error={mirageError}
              />

              {/* Forensic AI/Deepfake Analysis */}
              <ForensicAnalysisSection
                analysis={forensicAnalysis}
                isLoading={isAnalyzingForensic}
                error={forensicError}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
