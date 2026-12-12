'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { Loader2, ScanSearch } from 'lucide-react';
import { analyzeImageForensically, ForensicAnalysis } from '@/utils/forensicTypes';
import ForensicAnalysisSection from '@/components/ForensicAnalysisSection';
import { FileDropZone } from '@/components/FileDropZone';

export default function AIDetectionPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ForensicAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleFileSelect = useCallback((selectedFile: File) => {
    setFile(selectedFile);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(selectedFile);
    });
    setAnalysis(null);
    setError(null);
  }, []);

  const runAnalysis = async () => {
    if (!file) return;
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeImageForensically(file);
      setAnalysis(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const reset = useCallback(() => {
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setFile(null);
    setAnalysis(null);
    setError(null);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-1.5">
        <h1 className="text-[28px] sm:text-[34px] leading-[1.18] font-semibold tracking-[-0.02em] text-[var(--label)]">
          AI &amp; deepfake detection
        </h1>
        <p className="text-[15px] text-[var(--label-2)] max-w-2xl leading-relaxed">
          Inspect frequency artifacts, compression residuals, sensor noise consistency, and EXIF-to-scene alignment locally.
        </p>
      </div>

      {/* Drop Zone / Preview */}
      <FileDropZone
        file={file}
        preview={preview}
        onFileSelect={handleFileSelect}
        onRemove={reset}
        isProcessing={isAnalyzing}
        acceptedTypes={['image/*']}
        maxSizeMB={50}
      >
        <button
          type="button"
          onClick={runAnalysis}
          disabled={isAnalyzing || !file}
          className="min-h-[44px] sm:min-h-[36px] px-4 bg-[var(--accent-fill)] hover:opacity-95 text-white font-semibold text-[13px] rounded-[10px] transition-[opacity,transform] duration-150 active:scale-[0.98] disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin stroke-[1.5]" />
              <span>Analyzing…</span>
            </>
          ) : (
            <>
              <ScanSearch className="w-4 h-4 stroke-[1.5]" />
              <span>Run Analysis</span>
            </>
          )}
        </button>
      </FileDropZone>

      {error && (
        <div className="apple-card border-[var(--red)]/30 bg-[var(--red-tint)] p-4 text-[14px] text-[var(--red-text)]">
          {error}
        </div>
      )}

      {/* Analysis Results */}
      {(analysis || isAnalyzing) && (
        <div className="apple-card overflow-hidden animate-proof-enter">
          <ForensicAnalysisSection
            analysis={analysis}
            isLoading={isAnalyzing}
            error={null}
          />
        </div>
      )}
    </div>
  );
}
