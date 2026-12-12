'use client';

import React from 'react';

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
  mean_error?: number;
  area?: number;
  noise_std?: number;
  deviation?: number;
  hf_energy?: number;
  z_score?: number;
}

interface ForensicOverlayProps {
  imageWidth: number;
  imageHeight: number;
  regions: Region[];
  color: string;
  label: string;
  labelPosition?: 'top-left' | 'top-right' | 'bottom-left';
  showLabels?: boolean;
  maxRegions?: number;
}

export function ForensicOverlay({
  imageWidth,
  imageHeight,
  regions,
  color,
  label,
  labelPosition = 'top-left',
  showLabels = true,
  maxRegions = 10,
}: ForensicOverlayProps) {
  if (!regions || regions.length === 0) return null;

  const displayRegions = regions.slice(0, maxRegions);

  return (
    <svg
      viewBox={`0 0 ${imageWidth} ${imageHeight}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    >
      {displayRegions.map((region, i) => {
        const w = Math.max(region.width, 8);
        const h = Math.max(region.height, 8);
        const textX =
          labelPosition === 'top-right'
            ? Math.max(region.x + w - 4, 4)
            : Math.max(region.x + 4, 2);
        const textY =
          labelPosition === 'bottom-left'
            ? Math.max(region.y + h - 14, 4)
            : Math.max(region.y + 4, 4);
        const textAnchor = labelPosition === 'top-right' ? 'end' : 'start';

        return (
          <g key={i}>
            <rect
              x={region.x}
              y={region.y}
              width={w}
              height={h}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeDasharray="6 4"
              rx={2}
              ry={2}
            />
            {showLabels && (
              <text
                x={textX}
                y={textY}
                fill={color}
                fontSize="10"
                fontFamily="monospace"
                fontWeight="bold"
                textAnchor={textAnchor}
                dominantBaseline="hanging"
              >
                {label} {i + 1}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

interface ForensicMultiOverlayProps {
  imageWidth: number;
  imageHeight: number;
  elaRegions?: Region[];
  noiseBlocks?: Region[];
  freqHotspots?: Region[];
  showELA?: boolean;
  showNoise?: boolean;
  showFreq?: boolean;
}

export function ForensicMultiOverlay({
  imageWidth,
  imageHeight,
  elaRegions = [],
  noiseBlocks = [],
  freqHotspots = [],
  showELA = true,
  showNoise = true,
  showFreq = true,
}: ForensicMultiOverlayProps) {
  return (
    <>
      {showELA && (
        <ForensicOverlay
          imageWidth={imageWidth}
          imageHeight={imageHeight}
          regions={elaRegions}
          color="#ff453a"
          label="ELA"
          labelPosition="top-left"
        />
      )}
      {showNoise && (
        <ForensicOverlay
          imageWidth={imageWidth}
          imageHeight={imageHeight}
          regions={noiseBlocks}
          color="#ff9f0a"
          label="Noise"
          labelPosition="bottom-left"
        />
      )}
      {showFreq && (
        <ForensicOverlay
          imageWidth={imageWidth}
          imageHeight={imageHeight}
          regions={freqHotspots}
          color="#30d158"
          label="Freq"
          labelPosition="top-right"
        />
      )}
    </>
  );
}

interface LegendItem {
  color: string;
  label: string;
  enabled: boolean;
}

interface OverlayLegendProps {
  items: LegendItem[];
  onToggle: (label: string) => void;
}

export function OverlayLegend({ items, onToggle }: OverlayLegendProps) {
  return (
    <div className="flex flex-wrap items-center gap-4 px-3 py-2 bg-[var(--bg-2)] border border-[var(--separator-subtle)] rounded-[10px]">
      {items.map((item) => (
        <label key={item.label} className="flex items-center gap-2 cursor-pointer min-h-[32px]">
          <input
            type="checkbox"
            checked={item.enabled}
            onChange={() => onToggle(item.label)}
            className="w-4 h-4 accent-[var(--accent)]"
          />
          <span
            className="w-3 h-3 rounded-[4px] border-2"
            style={{ borderColor: item.color }}
          />
          <span className="text-[13px] text-[var(--label)]">{item.label}</span>
        </label>
      ))}
    </div>
  );
}
