'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { MirageAnalysis } from '@/utils/mirageTypes';

interface MirageAnalysisSectionProps {
  analysis: MirageAnalysis | null;
  isLoading: boolean;
  error: string | null;
}

const formatCaptureType = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');

export default function MirageAnalysisSection({
  analysis,
  isLoading,
  error,
}: MirageAnalysisSectionProps) {
  const sceneEntries = analysis ? Object.entries(analysis.scene).slice(0, 4) : [];

  return (
    <>
      {/* Dedicated Image Description Section */}
      <div className="p-5 space-y-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[13px] text-[var(--label-2)]">Image description</span>
          <span className="text-xs font-mono text-[var(--label-2)]">
            {isLoading ? 'Generating' : 'Cactus Mirage'}
          </span>
        </div>

        {isLoading && (
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--label-2)]">
            <Loader2 className="w-4 h-4 animate-spin stroke-[1.5] shrink-0" />
            <span>Summarizing visual contents locally</span>
          </div>
        )}

        {!isLoading && error && (
          <p className="text-[13px] text-[var(--label-2)]">{error}</p>
        )}

        {!isLoading && analysis?.description && (
          <p className="text-[15px] text-[var(--label)] leading-relaxed">
            {analysis.description}
          </p>
        )}
      </div>

      {/* Structured Visual Analysis Section */}
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[13px] text-[var(--label-2)]">Visual analysis</span>
          <span className="text-xs font-mono text-[var(--label-2)] tabular-nums">
            {isLoading
              ? 'Running Mirage'
              : analysis
                ? `${analysis.objects.length} ${analysis.objects.length === 1 ? 'object' : 'objects'}`
                : 'Cactus Mirage'}
          </span>
        </div>

        {isLoading && (
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--label-2)]">
            <Loader2 className="w-4 h-4 animate-spin stroke-[1.5] shrink-0" />
            <span>Inspecting scene, objects, and visible text locally</span>
          </div>
        )}

        {!isLoading && error && (
          <p className="text-[13px] text-[var(--label-2)]">{error}</p>
        )}

        {!isLoading && analysis && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-[13px] font-mono">
              {analysis.captureType && (
                <div className="space-y-1">
                  <dt className="text-xs text-[var(--label-2)] font-sans">Capture class</dt>
                  <dd className="text-[var(--label)] tabular-nums">
                    {formatCaptureType(analysis.captureType)}
                    {analysis.captureConfidence !== null
                      ? ` · ${Math.round(analysis.captureConfidence * 100)}%`
                      : ''}
                  </dd>
                </div>
              )}

              {sceneEntries.map(([key, value]) => (
                <div key={key} className="space-y-1">
                  <dt className="text-xs text-[var(--label-2)] font-sans capitalize">{key}</dt>
                  <dd className="text-[var(--label)] truncate capitalize">{value}</dd>
                </div>
              ))}
            </dl>

            {analysis.objects.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs text-[var(--label-2)]">Detected objects</div>
                <div className="divide-y divide-[var(--separator-subtle)] border-t border-[var(--separator-subtle)]">
                  {analysis.objects.slice(0, 6).map((obj, idx) => (
                    <div
                      key={`${obj.name}-${idx}`}
                      className="py-2 flex items-center justify-between gap-4 text-[13px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[var(--label)] truncate capitalize">
                          {obj.name}
                        </span>
                        {obj.position && (
                          <span className="font-mono text-xs text-[var(--label-2)] shrink-0">
                            {obj.position}
                          </span>
                        )}
                      </div>
                      {obj.score !== null && (
                        <span className="font-mono text-xs text-[var(--label-2)] tabular-nums shrink-0">
                          {Math.round(obj.score * 100)}%
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {analysis.text.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs text-[var(--label-2)]">Detected text (OCR)</div>
                <div className="text-xs font-mono text-[var(--label)] leading-relaxed break-words">
                  {analysis.text.join(' · ')}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
