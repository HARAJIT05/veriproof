'use client';

import React, { useState } from 'react';
import { Loader2, AlertTriangle, CheckCircle, Info, Eye, EyeOff } from 'lucide-react';
import { ForensicAnalysis, ContributingFactor } from '@/utils/forensicTypes';
import {
  RadialProfileChart,
  HistogramChart,
  BenfordChart,
  NoiseConsistencyChart,
  ScoreGauge,
  FrequencyEnergyChart,
} from '@/components/ForensicCharts';
import { ForensicMultiOverlay, OverlayLegend } from '@/components/ForensicOverlay';

interface ForensicAnalysisSectionProps {
  analysis: ForensicAnalysis | null;
  isLoading: boolean;
  error: string | null;
}

const FACTOR_LABELS: Record<string, string> = {
  ai_metadata: 'AI generator metadata tags',
  exif_mirage_consistency: 'EXIF vs. Cactus Mirage visual consistency',
  freq_peaks: 'Periodic FFT peaks',
  hf_energy: 'High-frequency energy',
  hf_excess: 'High-frequency spectral excess',
  hf_lf_ratio: 'High/low frequency ratio',
  ela_regions: 'ELA suspicious regions',
  ela_mean: 'Mean ELA error',
  noise_inconsistency: 'Noise inconsistency',
  noise_anomalies: 'Anomalous noise blocks',
  jpeg_double_comp: 'Double JPEG compression',
  benford: 'Benford DCT deviation',
  saturation_var: 'Saturation variance',
  correlation: 'Channel correlation anomaly',
};

function formatContributingFactor(factor: string | ContributingFactor): string {
  if (typeof factor === 'string') return factor;
  const label = FACTOR_LABELS[factor.factor] || factor.factor.replace(/_/g, ' ');
  return `${label}: ${(factor.score * 100).toFixed(0)}% signal (weight ${(factor.weight * 100).toFixed(0)}%)`;
}

const CHECK_STATUS_LABEL: Record<string, string> = {
  pass: 'Pass',
  warn: 'Warn',
  fail: 'Fail',
  info: 'Info',
};

interface ComparisonRow {
  metric: string;
  authentic: string;
  current: string;
  difference: string;
  status: 'match' | 'warn' | 'fail';
}

function formatSignedDelta(delta: number, decimals: number, suffix = ''): string {
  const safe = Number.isFinite(delta) ? delta : 0;
  const rounded = Number(safe.toFixed(decimals));
  const prefix = rounded > 0 ? '+' : '';
  return `${prefix}${rounded.toFixed(decimals)}${suffix}`;
}

function BaselineComparisonTable({
  rows,
  title = 'Authentic Baseline vs. Current Image',
}: {
  rows: ComparisonRow[];
  title?: string;
}) {
  return (
    <div className="apple-inset-cell overflow-hidden">
      <div className="px-3.5 py-2 border-b border-[var(--separator-subtle)] flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--label-2)]">
          {title}
        </span>
        <span className="text-[11px] font-mono text-[var(--label-3)]">
          Δ = Current − Authentic
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--separator-subtle)] text-[11px] text-[var(--label-2)]">
              <th className="py-2 pl-3.5 pr-2 font-medium">Metric</th>
              <th className="py-2 px-2 font-medium">Authentic Image</th>
              <th className="py-2 px-2 font-medium">Current Image</th>
              <th className="py-2 pl-2 pr-3.5 font-medium text-right">Difference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--separator-subtle)] font-mono tabular-nums">
            {rows.map((row) => (
              <tr key={row.metric}>
                <td className="py-2 pl-3.5 pr-2 font-sans font-medium text-[var(--label)]">
                  {row.metric}
                </td>
                <td className="py-2 px-2 text-[var(--label-2)] whitespace-nowrap">
                  {row.authentic}
                </td>
                <td className="py-2 px-2 text-[var(--label)] whitespace-nowrap">
                  {row.current}
                </td>
                <td
                  className={`py-2 pl-2 pr-3.5 text-right whitespace-nowrap font-medium ${
                    row.status === 'fail'
                      ? 'text-[var(--red-text)]'
                      : row.status === 'warn'
                      ? 'text-[var(--orange-text)]'
                      : 'text-[var(--green-text)]'
                  }`}
                >
                  {row.difference}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ForensicAnalysisSection({
  analysis,
  isLoading,
  error,
}: ForensicAnalysisSectionProps) {
  const [showOverlay, setShowOverlay] = useState(true);
  const [showELA, setShowELA] = useState(true);
  const [showNoise, setShowNoise] = useState(true);
  const [showFreq, setShowFreq] = useState(true);
  const [loadedImageDims, setLoadedImageDims] = useState<{
    src: string;
    width: number;
    height: number;
  } | null>(null);

  const elaImageB64 = analysis?.ela?.ela_image_b64;
  const imageDims = elaImageB64
    ? loadedImageDims?.src === elaImageB64
      ? { width: loadedImageDims.width, height: loadedImageDims.height }
      : analysis?.analysis_dimensions
        ? { width: analysis.analysis_dimensions[0], height: analysis.analysis_dimensions[1] }
        : null
    : null;

  if (isLoading) {
    return (
      <div className="p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[14px] font-medium text-[var(--label)]">Forensic AI &amp; Deepfake Analysis</span>
          <span className="text-xs font-mono text-[var(--label-2)]">Running local forensics</span>
        </div>
        <div className="flex items-center gap-2 text-[13px] font-mono text-[var(--label-2)]">
          <Loader2 className="w-4 h-4 animate-spin stroke-[1.5] shrink-0 text-[var(--accent-text)]" />
          <span>Analyzing frequency, noise, compression, and EXIF visual consistency</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 space-y-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[14px] font-medium text-[var(--label)]">Forensic AI &amp; Deepfake Analysis</span>
          <span className="text-xs font-mono text-[var(--red-text)]">Unavailable</span>
        </div>
        <div className="flex items-center gap-2 text-[13px] text-[var(--red-text)]">
          <AlertTriangle className="w-4 h-4 stroke-[1.5] shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  const { overall, ela, frequency, noise, jpeg, color, perceptual_hash, metadata_consistency } = analysis;
  const aiProb = overall.ai_probability;
  const isHighRisk = aiProb > 0.6;
  const isMediumRisk = aiProb > 0.3;
  const isInconclusive =
    !isHighRisk &&
    !isMediumRisk &&
    overall.verdict.toLowerCase().includes('inconclusive');
  const isAmberStatus = isMediumRisk || isInconclusive;

  const benfordObserved = jpeg.benford_observed ?? jpeg.digit_distribution ?? [];
  const benfordExpected = jpeg.benford_expected ?? [];
  const doubleCompScore = jpeg.double_compression_score ?? jpeg.double_compression_likelihood ?? 0;

  // Per-section Authentic Reference vs Current Image comparison rows
  const allScoreValues = overall.all_scores ? Object.values(overall.all_scores) : [];
  const naturalAgreementPct =
    allScoreValues.length > 0
      ? Math.round((allScoreValues.filter((v) => v < 0.3).length / allScoreValues.length) * 100)
      : Math.round((1 - aiProb) * 100);
  const hasHardwareProvenance = Boolean(
    metadata_consistency?.has_camera_exif || metadata_consistency?.c2pa_verified_capture
  );
  const aiTagsList = metadata_consistency?.ai_tags_detected ?? [];

  const overallComparisonRows: ComparisonRow[] = [
    {
      metric: 'AI Probability',
      authentic: '0.0% (≤ 30%)',
      current: `${(aiProb * 100).toFixed(1)}%`,
      difference: formatSignedDelta(aiProb * 100, 1, ' pp'),
      status: aiProb > 0.6 ? 'fail' : aiProb > 0.3 ? 'warn' : 'match',
    },
    {
      metric: 'Signal Consensus (Natural)',
      authentic: '100% (≥ 70%)',
      current: `${naturalAgreementPct}%`,
      difference: formatSignedDelta(naturalAgreementPct - 100, 0, ' pp'),
      status: naturalAgreementPct >= 70 ? 'match' : naturalAgreementPct >= 50 ? 'warn' : 'fail',
    },
    {
      metric: 'Capture Provenance',
      authentic: 'Camera EXIF / C2PA',
      current: aiTagsList.length > 0
        ? 'AI Tag Embedded'
        : hasHardwareProvenance
        ? 'Camera EXIF'
        : 'None',
      difference: aiTagsList.length > 0
        ? `+${aiTagsList.length} AI tag(s)`
        : hasHardwareProvenance
        ? 'Matched'
        : 'No camera EXIF',
      status: aiTagsList.length > 0 ? 'fail' : hasHardwareProvenance ? 'match' : 'warn',
    },
  ];

  const metaFails = metadata_consistency
    ? metadata_consistency.checks.filter((c) => c.status === 'fail').length
    : 0;
  const metaMismatchPct = metadata_consistency
    ? Math.round(metadata_consistency.consistency_score * 100)
    : 0;

  const metadataComparisonRows: ComparisonRow[] = metadata_consistency
    ? [
        {
          metric: 'AI Generator Tags',
          authentic: '0 tags',
          current: `${aiTagsList.length} tag(s)`,
          difference: aiTagsList.length === 0 ? '0' : `+${aiTagsList.length} (${aiTagsList[0]})`,
          status: aiTagsList.length > 0 ? 'fail' : 'match',
        },
        {
          metric: 'EXIF–Visual Mismatch',
          authentic: '0% (< 20%)',
          current: `${metaMismatchPct}%`,
          difference: formatSignedDelta(metaMismatchPct, 0, ' pp'),
          status:
            metadata_consistency.consistency_score >= 0.5
              ? 'fail'
              : metadata_consistency.consistency_score >= 0.2
              ? 'warn'
              : 'match',
        },
        {
          metric: 'Failing Plausibility Checks',
          authentic: '0 fails',
          current: `${metaFails} fail(s)`,
          difference: metaFails === 0 ? '0' : `+${metaFails}`,
          status: metaFails > 0 ? 'fail' : 'match',
        },
      ]
    : [];

  const elaComparisonRows: ComparisonRow[] = [
    {
      metric: 'Suspicious Regions',
      authentic: '0',
      current: `${ela.suspicious_regions}`,
      difference: ela.suspicious_regions === 0 ? '0' : `+${ela.suspicious_regions}`,
      status: ela.suspicious_regions >= 2 ? 'fail' : ela.suspicious_regions === 1 ? 'warn' : 'match',
    },
    {
      metric: 'Mean ELA Error',
      authentic: '0.0150 (≤ 0.0300)',
      current: ela.mean_error.toFixed(4),
      difference: formatSignedDelta(ela.mean_error - 0.015, 4),
      status: ela.mean_error > 0.045 ? 'fail' : ela.mean_error > 0.03 ? 'warn' : 'match',
    },
    {
      metric: 'Max Error Spike',
      authentic: '0.2000 (≤ 0.3500)',
      current: ela.max_error.toFixed(4),
      difference: formatSignedDelta(ela.max_error - 0.2, 4),
      status: ela.max_error > 0.45 ? 'fail' : ela.max_error > 0.35 ? 'warn' : 'match',
    },
  ];

  const num2dSpikes = frequency.num_2d_spikes ?? 0;
  const freqComparisonRows: ComparisonRow[] = [
    {
      metric: 'Periodic Radial Peaks',
      authentic: '0',
      current: `${frequency.num_suspicious_peaks}`,
      difference:
        frequency.num_suspicious_peaks === 0 ? '0' : `+${frequency.num_suspicious_peaks}`,
      status:
        frequency.num_suspicious_peaks >= 2
          ? 'fail'
          : frequency.num_suspicious_peaks === 1
          ? 'warn'
          : 'match',
    },
    {
      metric: '2D Off-Axis Spikes',
      authentic: '0',
      current: `${num2dSpikes}`,
      difference: num2dSpikes === 0 ? '0' : `+${num2dSpikes}`,
      status: num2dSpikes >= 3 ? 'fail' : num2dSpikes >= 1 ? 'warn' : 'match',
    },
    {
      metric: 'HF / LF Energy Ratio',
      authentic: '0.500 (≤ 0.700)',
      current: frequency.hf_lf_ratio.toFixed(3),
      difference: formatSignedDelta(frequency.hf_lf_ratio - 0.5, 3),
      status:
        frequency.hf_lf_ratio > 0.85
          ? 'fail'
          : frequency.hf_lf_ratio > 0.7
          ? 'warn'
          : 'match',
    },
  ];

  const noiseConsPct = noise.noise_consistency_score * 100;
  const noiseAnomCount = noise.anomalous_blocks?.length ?? 0;
  const noiseComparisonRows: ComparisonRow[] = [
    {
      metric: 'Noise Consistency',
      authentic: '85.0% (≥ 70%)',
      current: `${noiseConsPct.toFixed(1)}%`,
      difference: formatSignedDelta(noiseConsPct - 85, 1, ' pp'),
      status: noiseConsPct < 45 ? 'fail' : noiseConsPct < 70 ? 'warn' : 'match',
    },
    {
      metric: 'Anomalous Blocks',
      authentic: '0 (≤ 3)',
      current: `${noiseAnomCount}`,
      difference: noiseAnomCount === 0 ? '0' : `+${noiseAnomCount}`,
      status: noiseAnomCount > 5 ? 'fail' : noiseAnomCount > 3 ? 'warn' : 'match',
    },
    {
      metric: 'Mean Noise MAD',
      authentic: '0.00400',
      current: noise.mean_noise_std.toFixed(5),
      difference: formatSignedDelta(noise.mean_noise_std - 0.004, 5),
      status: 'match',
    },
  ];

  const jpegComparisonRows: ComparisonRow[] = [
    {
      metric: 'Benford DCT Deviation',
      authentic: '0.3500 (≤ 0.4500)',
      current: jpeg.benford_deviation.toFixed(4),
      difference: formatSignedDelta(jpeg.benford_deviation - 0.35, 4),
      status:
        jpeg.benford_deviation > 0.65
          ? 'fail'
          : jpeg.benford_deviation > 0.45
          ? 'warn'
          : 'match',
    },
    {
      metric: 'Double Compression',
      authentic: '0.0% (≤ 30%)',
      current: `${(doubleCompScore * 100).toFixed(1)}%`,
      difference: formatSignedDelta(doubleCompScore * 100, 1, ' pp'),
      status: doubleCompScore > 0.5 ? 'fail' : doubleCompScore > 0.3 ? 'warn' : 'match',
    },
  ];

  const colorComparisonRows: ComparisonRow[] = [
    {
      metric: 'R–G Correlation',
      authentic: '0.950 (≥ 0.700)',
      current: color.channel_correlations.rg.toFixed(3),
      difference: formatSignedDelta(color.channel_correlations.rg - 0.95, 3),
      status: color.channel_correlations.rg < 0.55 ? 'warn' : 'match',
    },
    {
      metric: 'R–B Correlation',
      authentic: '0.900 (≥ 0.600)',
      current: color.channel_correlations.rb.toFixed(3),
      difference: formatSignedDelta(color.channel_correlations.rb - 0.9, 3),
      status: color.channel_correlations.rb < 0.45 ? 'warn' : 'match',
    },
    {
      metric: 'Saturation Std Dev',
      authentic: '0.100 (≤ 0.280)',
      current: color.saturation_std.toFixed(3),
      difference: formatSignedDelta(color.saturation_std - 0.1, 3),
      status:
        color.saturation_std > 0.38
          ? 'fail'
          : color.saturation_std > 0.28
          ? 'warn'
          : 'match',
    },
  ];

  const toggleOverlay = (label: string) => {
    switch (label) {
      case 'ELA': setShowELA((prev) => !prev); break;
      case 'Noise': setShowNoise((prev) => !prev); break;
      case 'Freq': setShowFreq((prev) => !prev); break;
    }
  };

  return (
    <div className="divide-y divide-[var(--separator-subtle)]">
      {/* Overall Verdict Header */}
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              isHighRisk
                ? 'bg-[var(--red-tint)] text-[var(--red-text)]'
                : isAmberStatus
                ? 'bg-[var(--orange-tint)] text-[var(--orange-text)]'
                : 'bg-[var(--green-tint)] text-[var(--green-text)]'
            }`}
          >
            {isHighRisk ? (
              <AlertTriangle className="w-5 h-5 stroke-[1.5]" />
            ) : isAmberStatus ? (
              <Info className="w-5 h-5 stroke-[1.5]" />
            ) : (
              <CheckCircle className="w-5 h-5 stroke-[1.5]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-semibold text-[var(--label)]">
                Forensic Assessment
              </h2>
              <span
                className={`text-xs font-mono px-2 py-0.5 rounded-[6px] font-medium ${
                  isHighRisk
                    ? 'bg-[var(--red-tint)] text-[var(--red-text)]'
                    : isAmberStatus
                    ? 'bg-[var(--orange-tint)] text-[var(--orange-text)]'
                    : 'bg-[var(--green-tint)] text-[var(--green-text)]'
                }`}
              >
                {overall.verdict}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-1 text-[13px] font-mono tabular-nums text-[var(--label-2)]">
              <span className="text-[var(--label)] font-medium">
                AI Probability: {(aiProb * 100).toFixed(0)}%
              </span>
              <span>
                Confidence: {(overall.confidence * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        {overall.contributing_factors.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-xs font-medium text-[var(--label-2)]">Top contributing signals</div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
              {overall.contributing_factors.map((factor, i) => (
                <li key={i} className="text-[13px] text-[var(--label-2)] flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                  <span className="truncate">{formatContributingFactor(factor)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <BaselineComparisonTable rows={overallComparisonRows} title="Overall Baseline Comparison" />
      </div>

      {/* EXIF & Visual Consistency (Cactus Mirage) */}
      {metadata_consistency && (
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--label)]">
                EXIF &amp; Visual Consistency (Cactus Mirage)
              </h3>
              <p className="text-[13px] text-[var(--label-2)] mt-0.5">
                Cross-checks embedded metadata and AI generator tags against visual scene inspection
              </p>
            </div>
            <span
              className={`text-xs font-mono px-2.5 py-1 rounded-[6px] font-medium ${
                metadata_consistency.consistency_score >= 0.5
                  ? 'bg-[var(--red-tint)] text-[var(--red-text)]'
                  : metadata_consistency.consistency_score >= 0.2
                  ? 'bg-[var(--orange-tint)] text-[var(--orange-text)]'
                  : 'bg-[var(--green-tint)] text-[var(--green-text)]'
              }`}
            >
              {metadata_consistency.ai_tags_detected.length > 0
                ? 'AI Signature Found'
                : metadata_consistency.consistency_score >= 0.5
                ? 'Mismatch Detected'
                : metadata_consistency.consistency_score >= 0.2
                ? 'Minor Warning'
                : 'Consistent'}
            </span>
          </div>

          <dl className="apple-inset-cell grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)] text-[13px]">
            <div className="p-3.5 space-y-0.5">
              <dt className="text-xs text-[var(--label-2)]">Camera EXIF</dt>
              <dd className="font-mono text-[var(--label)] truncate">
                {metadata_consistency.camera_model
                  ? metadata_consistency.camera_make &&
                    !metadata_consistency.camera_model
                      .toLowerCase()
                      .startsWith(metadata_consistency.camera_make.toLowerCase())
                    ? `${metadata_consistency.camera_make} ${metadata_consistency.camera_model}`
                    : metadata_consistency.camera_model
                  : metadata_consistency.camera_make || 'No camera EXIF'}
              </dd>
            </div>
            <div className="p-3.5 space-y-0.5">
              <dt className="text-xs text-[var(--label-2)]">Exposure / EV₁₀₀</dt>
              <dd className="font-mono text-[var(--label)] truncate tabular-nums">
                {metadata_consistency.exposure_summary
                  ? `${metadata_consistency.exposure_summary}${
                      metadata_consistency.ev_100 !== null
                        ? ` (EV ${metadata_consistency.ev_100})`
                        : ''
                    }`
                  : 'Not embedded'}
              </dd>
            </div>
            <div className="p-3.5 space-y-0.5">
              <dt className="text-xs text-[var(--label-2)]">Mirage Visual Class</dt>
              <dd className="font-mono text-[var(--label)] truncate capitalize tabular-nums">
                {metadata_consistency.mirage_available
                  ? `${metadata_consistency.mirage_capture_type || 'scene'}${
                      metadata_consistency.mirage_capture_confidence !== null
                        ? ` (${Math.round(metadata_consistency.mirage_capture_confidence * 100)}%)`
                        : ''
                    }`
                  : 'Unavailable'}
              </dd>
            </div>
          </dl>

          {metadata_consistency.mirage_description && (
            <div className="apple-inset-cell px-3.5 py-2.5 text-[13px] text-[var(--label-2)]">
              <span className="mr-1.5">Mirage scene:</span>
              <span className="font-mono text-[var(--label)]">{metadata_consistency.mirage_description}</span>
            </div>
          )}

          {metadata_consistency.checks.length > 0 && (
            <div className="apple-inset-cell divide-y divide-[var(--separator-subtle)]">
              {metadata_consistency.checks.map((chk, idx) => (
                <div
                  key={`${chk.name}-${idx}`}
                  className="px-3.5 py-2.5 flex items-start gap-3 text-[13px]"
                >
                  <span
                    className={`font-mono px-2 py-0.5 rounded-[6px] text-[11px] font-medium shrink-0 ${
                      chk.status === 'fail'
                        ? 'bg-[var(--red-tint)] text-[var(--red-text)]'
                        : chk.status === 'warn'
                        ? 'bg-[var(--orange-tint)] text-[var(--orange-text)]'
                        : chk.status === 'pass'
                        ? 'bg-[var(--green-tint)] text-[var(--green-text)]'
                        : 'bg-[var(--fill-2)] text-[var(--label-2)]'
                    }`}
                  >
                    {CHECK_STATUS_LABEL[chk.status] || chk.status}
                  </span>
                  <div className="min-w-0 leading-snug">
                    <span className="text-[var(--label)] font-medium">{chk.name}: </span>
                    <span className="text-[var(--label-2)]">{chk.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <BaselineComparisonTable rows={metadataComparisonRows} />
        </div>
      )}

      {/* Primary Forensic Diagnostics: Spatial ELA + Frequency Domain */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--separator-subtle)]">
        {/* ELA Section */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--label)]">Error Level Analysis (ELA)</h3>
              <p className="text-[13px] text-[var(--label-2)] mt-0.5">
                Recompresses at quality 90 to surface localized tampering
              </p>
            </div>
            <ScoreGauge score={Math.min(ela.suspicious_regions / 6, 1)} label="Suspicious Regions" threshold={0.25} />
          </div>

          {ela.ela_image_b64 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-medium text-[var(--label-2)]">Spatial Detection Overlay</h4>
                <button
                  type="button"
                  onClick={() => setShowOverlay(!showOverlay)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-text)] hover:opacity-80 transition-opacity cursor-pointer min-h-[32px] px-2 rounded-[6px]"
                >
                  {showOverlay ? <Eye className="w-4 h-4 stroke-[1.5]" /> : <EyeOff className="w-4 h-4 stroke-[1.5]" />}
                  <span>{showOverlay ? 'Hide' : 'Show'} Overlays</span>
                </button>
              </div>

              {showOverlay && imageDims && (
                <OverlayLegend
                  items={[
                    { color: '#ff453a', label: 'ELA', enabled: showELA },
                    { color: '#ff9f0a', label: 'Noise', enabled: showNoise },
                    { color: '#30d158', label: 'Freq', enabled: showFreq },
                  ]}
                  onToggle={toggleOverlay}
                />
              )}

              <div className="relative bg-[#0f0f10] rounded-[12px] border border-[var(--separator-subtle)] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${ela.ela_image_b64}`}
                  alt="ELA visualization"
                  onLoad={(e) => {
                    const target = e.currentTarget;
                    if (target.naturalWidth > 0 && target.naturalHeight > 0 && elaImageB64) {
                      setLoadedImageDims({
                        src: elaImageB64,
                        width: target.naturalWidth,
                        height: target.naturalHeight,
                      });
                    }
                  }}
                  className="w-full h-auto block"
                />

                {showOverlay && imageDims && (
                  <ForensicMultiOverlay
                    imageWidth={imageDims.width}
                    imageHeight={imageDims.height}
                    elaRegions={ela.ela_regions || []}
                    noiseBlocks={noise.anomalous_blocks || []}
                    freqHotspots={frequency.freq_hotspots || []}
                    showELA={showELA}
                    showNoise={showNoise}
                    showFreq={showFreq}
                  />
                )}
              </div>
              <p className="text-xs text-[var(--label-2)]">
                Brighter areas mark higher compression error
                {showOverlay && imageDims && ' — Red = ELA, Orange = Noise, Green = Frequency'}
              </p>
            </div>
          )}

          <dl className="apple-inset-cell grid grid-cols-3 divide-x divide-[var(--separator-subtle)] text-xs">
            <div className="p-2.5">
              <dt className="text-[var(--label-2)]">Mean Error</dt>
              <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">{ela.mean_error.toFixed(6)}</dd>
            </div>
            <div className="p-2.5">
              <dt className="text-[var(--label-2)]">Max Error</dt>
              <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">{ela.max_error.toFixed(6)}</dd>
            </div>
            <div className="p-2.5">
              <dt className="text-[var(--label-2)]">Std Dev</dt>
              <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">{ela.std_error.toFixed(6)}</dd>
            </div>
          </dl>

          <BaselineComparisonTable rows={elaComparisonRows} />
        </div>

        {/* Frequency Analysis */}
        <div className="p-5 sm:p-6 space-y-5">
          <h3 className="text-[15px] font-semibold text-[var(--label)]">Frequency Domain Analysis</h3>
          <RadialProfileChart
            radialProfile={frequency.radial_profile}
            peakFrequencies={frequency.peak_frequencies}
            peakHeights={frequency.peak_heights}
          />
          <FrequencyEnergyChart
            low={frequency.low_freq_energy}
            mid={frequency.mid_freq_energy}
            high={frequency.high_freq_energy}
          />
          <BaselineComparisonTable rows={freqComparisonRows} />
        </div>
      </div>

      {/* Secondary Diagnostics: Noise Consistency & JPEG Compression */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--separator-subtle)]">
        {/* Noise Consistency */}
        <div className="p-5 sm:p-6 space-y-4">
          <NoiseConsistencyChart
            blockStds={noise.block_stds ?? []}
            consistencyScore={noise.noise_consistency_score}
          />

          {noise.noise_heatmap_b64 && (
            <div className="space-y-1.5">
              <div className="bg-[#0f0f10] rounded-[12px] border border-[var(--separator-subtle)] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${noise.noise_heatmap_b64}`}
                  alt="Noise consistency heatmap"
                  className="w-full h-auto block"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <p className="text-xs text-[var(--label-2)]">
                Noise MAD per block — localized spikes can indicate splicing or generation
              </p>
            </div>
          )}

          <BaselineComparisonTable rows={noiseComparisonRows} />
        </div>

        {/* JPEG Artifacts / Benford */}
        <div className="p-5 sm:p-6 space-y-4">
          <h3 className="text-[15px] font-semibold text-[var(--label)]">JPEG Compression Artifacts</h3>

          {jpeg.is_jpeg ? (
            <>
              <BenfordChart
                observed={benfordObserved}
                expected={benfordExpected}
                deviation={jpeg.benford_deviation}
              />
              <ScoreGauge
                score={doubleCompScore}
                label="Double Compression Likelihood"
                threshold={0.3}
              />
              <dl className="apple-inset-cell grid grid-cols-2 divide-x divide-[var(--separator-subtle)] text-xs">
                <div className="p-2.5">
                  <dt className="text-[var(--label-2)]">Benford Deviation</dt>
                  <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">
                    {jpeg.benford_deviation.toFixed(4)}
                  </dd>
                </div>
                <div className="p-2.5">
                  <dt className="text-[var(--label-2)]">Format</dt>
                  <dd className="font-mono text-[var(--label)] mt-0.5">
                    {jpeg.is_jpeg ? 'JPEG' : 'Non-JPEG'}
                  </dd>
                </div>
              </dl>
              <BaselineComparisonTable rows={jpegComparisonRows} />
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-[14px] text-[var(--label-2)]">
                Not a JPEG — DCT compression comparison applies only to JPEG bitstreams
              </p>
              <BaselineComparisonTable
                rows={[
                  {
                    metric: 'Container Format',
                    authentic: 'JPEG (Camera DCT)',
                    current: 'Non-JPEG (PNG/WebP)',
                    difference: 'Skipped',
                    status: 'warn',
                  },
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {/* Color Space Analysis */}
      <div className="p-5 sm:p-6 space-y-4">
        <h3 className="text-[15px] font-semibold text-[var(--label)]">Color Space Analysis</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <HistogramChart
            data={color.rgb_histograms.r}
            label="Red Channel Histogram"
            color="var(--red)"
          />
          <HistogramChart
            data={color.rgb_histograms.g}
            label="Green Channel Histogram"
            color="var(--green)"
          />
          <HistogramChart
            data={color.rgb_histograms.b}
            label="Blue Channel Histogram"
            color="var(--accent)"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <HistogramChart
            data={color.hue_histogram}
            label="Hue Distribution"
            color="var(--orange)"
          />
          <HistogramChart
            data={color.saturation_histogram ?? []}
            label="Saturation Distribution"
            color="var(--accent-text)"
          />
        </div>

        <dl className="apple-inset-cell grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--separator-subtle)] text-xs">
          <div className="p-3">
            <dt className="text-[var(--label-2)]">R-G Correlation</dt>
            <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">
              {color.channel_correlations.rg.toFixed(3)}
            </dd>
          </div>
          <div className="p-3">
            <dt className="text-[var(--label-2)]">R-B Correlation</dt>
            <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">
              {color.channel_correlations.rb.toFixed(3)}
            </dd>
          </div>
          <div className="p-3">
            <dt className="text-[var(--label-2)]">Mean Saturation</dt>
            <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">
              {color.saturation_mean.toFixed(3)}
            </dd>
          </div>
          <div className="p-3">
            <dt className="text-[var(--label-2)]">Saturation Std</dt>
            <dd className="font-mono text-[var(--label)] tabular-nums mt-0.5">
              {color.saturation_std.toFixed(3)}
            </dd>
          </div>
        </dl>

        <BaselineComparisonTable rows={colorComparisonRows} />
      </div>

      {/* Perceptual Hashes */}
      {perceptual_hash && (
        <div className="p-5 sm:p-6 space-y-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--label)]">
              Perceptual Hashes (Near-Duplicate Detection)
            </h3>
            <p className="text-[13px] text-[var(--label-2)] mt-0.5">
              Hamming distance &le; 5 = near-duplicate; &le; 10 = similar; &gt; 20 = different
            </p>
          </div>
          <dl className="apple-inset-cell grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--separator-subtle)]">
            <div className="p-3.5 space-y-1">
              <dt className="text-xs text-[var(--label-2)]">pHash (DCT-based)</dt>
              <dd className="font-mono text-[14px] text-[var(--label)] break-all tabular-nums">
                {perceptual_hash.phash.phash_hex}
              </dd>
              <div className="text-xs text-[var(--label-2)]">
                64-bit • Robust to resize, compression, and color shifts
              </div>
            </div>
            <div className="p-3.5 space-y-1">
              <dt className="text-xs text-[var(--label-2)]">dHash (Gradient-based)</dt>
              <dd className="font-mono text-[14px] text-[var(--label)] break-all tabular-nums">
                {perceptual_hash.dhash.dhash_hex}
              </dd>
              <div className="text-xs text-[var(--label-2)]">
                64-bit • Fast and sensitive to structural edits
              </div>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
