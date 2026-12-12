'use client';

import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  LineChart,
  Line,
  Legend,
  ReferenceLine,
} from 'recharts';
import { AlertTriangle } from 'lucide-react';

interface RadialProfileChartProps {
  radialProfile: number[];
  peakFrequencies: number[];
  peakHeights?: number[];
}

const tooltipStyle = {
  backgroundColor: 'var(--bg-cell)',
  border: '1px solid var(--separator)',
  borderRadius: '10px',
  color: 'var(--label)',
  fontSize: '12px',
};

export function RadialProfileChart({
  radialProfile = [],
  peakFrequencies = [],
}: RadialProfileChartProps) {
  const safeProfile = Array.isArray(radialProfile) ? radialProfile : [];
  const chartData = safeProfile.map((magnitude, frequency) => ({
    frequency,
    magnitude,
  }));

  const peaks = (Array.isArray(peakFrequencies) ? peakFrequencies : []).slice(0, 10);

  return (
    <div className="space-y-2">
      <div>
        <h4 className="text-[14px] font-semibold text-[var(--label)]">Radial Frequency Profile (FFT)</h4>
        <p className="text-[13px] text-[var(--label-2)]">
          Sharp periodic spikes above the 1/f rolloff indicate GAN upsampling artifacts
        </p>
      </div>
      <div className="h-52 bg-[var(--bg-2)] rounded-[12px] border border-[var(--separator-subtle)] p-2 relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="freqGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.28} />
                <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--separator-subtle)" vertical={false} />
            <XAxis
              type="number"
              dataKey="frequency"
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              tickCount={5}
              tickFormatter={(v) => Number(v).toFixed(0)}
            />
            <YAxis
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              tickCount={3}
              tickFormatter={(v) => Number(v).toFixed(1)}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--label)', fontSize: '12px' }}
              formatter={(value) => [typeof value === 'number' ? value.toFixed(3) : '0', 'Magnitude']}
            />
            <Area
              type="monotone"
              dataKey="magnitude"
              stroke="var(--accent-text)"
              strokeWidth={1.75}
              fillOpacity={1}
              fill="url(#freqGradient)"
            />
            {peaks.map((peak) => (
              <ReferenceLine
                key={peak}
                x={peak}
                stroke="var(--red)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {peaks.length > 0 && (
        <div className="flex items-center gap-1.5 text-xs text-[var(--red-text)] font-mono">
          <AlertTriangle className="w-4 h-4 stroke-[1.5] shrink-0" />
          <span>
            {peaks.length} periodic {peaks.length === 1 ? 'peak' : 'peaks'} detected at frequencies {peaks.join(', ')}
          </span>
        </div>
      )}
    </div>
  );
}

interface HistogramChartProps {
  data: number[];
  label: string;
  color: string;
  bins?: number;
}

export function HistogramChart({ data = [], label, color, bins = 32 }: HistogramChartProps) {
  const safeData = Array.isArray(data) ? data : [];
  const chartData = safeData.map((value, index) => ({
    bin: index,
    count: value,
  }));

  return (
    <div className="space-y-1.5">
      <h4 className="text-[13px] font-medium text-[var(--label)]">{label}</h4>
      <div className="h-32 bg-[var(--bg-2)] rounded-[12px] border border-[var(--separator-subtle)] p-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--separator-subtle)" vertical={false} />
            <XAxis
              type="number"
              dataKey="bin"
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              interval={Math.max(1, Math.floor(bins / 6))}
            />
            <YAxis
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              tickCount={3}
              tickFormatter={(v) => Number(v).toFixed(2)}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--label)', fontSize: '12px' }}
              formatter={(value) => [typeof value === 'number' ? value.toFixed(3) : '0', 'Density']}
            />
            <Bar dataKey="count" fill={color} radius={[2, 2, 0, 0]} barSize={8}>
              {chartData.map((_, index) => (
                <Cell key={`cell-${index}`} fill={color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface BenfordChartProps {
  observed: number[];
  expected: number[];
  deviation?: number;
}

export function BenfordChart({ observed = [], expected = [] }: BenfordChartProps) {
  const safeObserved = Array.isArray(observed) ? observed : [];
  const safeExpected = Array.isArray(expected) ? expected : [];
  const chartData = safeObserved.map((obs, i) => ({
    digit: i + 1,
    observed: obs,
    expected: safeExpected[i] ?? 0,
  }));

  return (
    <div className="space-y-2">
      <div>
        <h4 className="text-[14px] font-semibold text-[var(--label)]">Benford&apos;s Law (DCT Coefficients)</h4>
        <p className="text-[13px] text-[var(--label-2)]">
          Large deviations from the expected curve indicate heavy re-encoding
        </p>
      </div>
      <div className="h-44 bg-[var(--bg-2)] rounded-[12px] border border-[var(--separator-subtle)] p-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--separator-subtle)" vertical={false} />
            <XAxis
              dataKey="digit"
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              type="category"
            />
            <YAxis
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              tickCount={3}
              tickFormatter={(v) => (Number(v) * 100).toFixed(0) + '%'}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--label)', fontSize: '12px' }}
              formatter={(value, name) => [
                ((typeof value === 'number' ? value : 0) * 100).toFixed(1) + '%',
                name === 'Observed' ? 'Observed' : 'Benford Expected',
              ]}
            />
            <Legend
              wrapperStyle={{ paddingTop: 12 }}
              formatter={(value) => (
                <span style={{ fontSize: '11px', color: 'var(--label-2)' }}>{value}</span>
              )}
            />
            <Bar
              dataKey="observed"
              fill="var(--accent-fill)"
              radius={[3, 3, 0, 0]}
              barSize={12}
              name="Observed"
            />
            <Bar
              dataKey="expected"
              fill="var(--label-3)"
              radius={[3, 3, 0, 0]}
              barSize={12}
              name="Benford Expected"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface NoiseConsistencyChartProps {
  blockStds: number[];
  consistencyScore: number;
}

export function NoiseConsistencyChart({
  blockStds = [],
  consistencyScore,
}: NoiseConsistencyChartProps) {
  const safeBlockStds = Array.isArray(blockStds) ? blockStds : [];
  const chartData = safeBlockStds.map((value, index) => ({
    block: index,
    std: value,
  }));

  const meanStd = safeBlockStds.length > 0
    ? safeBlockStds.reduce((a, b) => a + b, 0) / safeBlockStds.length
    : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[14px] font-semibold text-[var(--label)]">Noise Consistency Across Blocks</h4>
        <span
          className={`text-xs font-mono tabular-nums ${
            consistencyScore > 0.7 ? 'text-[var(--green-text)]' : 'text-[var(--red-text)]'
          }`}
        >
          Consistency: {(consistencyScore * 100).toFixed(0)}%
        </span>
      </div>
      <p className="text-[13px] text-[var(--label-2)]">
        Immerkær 3×3 high-pass noise MAD per 64×64 image block
      </p>
      <div className="h-44 bg-[var(--bg-2)] rounded-[12px] border border-[var(--separator-subtle)] p-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--separator-subtle)" vertical={false} />
            <XAxis
              dataKey="block"
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              interval={Math.max(1, Math.floor(safeBlockStds.length / 8))}
            />
            <YAxis
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              tickCount={3}
              tickFormatter={(v) => Number(v).toFixed(4)}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--label)', fontSize: '12px' }}
              formatter={(value) => [typeof value === 'number' ? value.toFixed(4) : '0', 'Noise MAD']}
            />
            <Line
              type="monotone"
              dataKey="std"
              stroke="var(--accent-text)"
              strokeWidth={1.75}
              dot={false}
              activeDot={{ r: 4, fill: 'var(--accent)' }}
            />
            <Line
              type="monotone"
              dataKey="std"
              stroke="var(--green)"
              strokeWidth={1}
              strokeDasharray="4 4"
              dot={false}
              data={chartData.map(() => ({ std: meanStd }))}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface ScoreGaugeProps {
  score: number;
  label: string;
  threshold?: number;
}

export function ScoreGauge({ score, label, threshold = 0.5 }: ScoreGaugeProps) {
  const safeScore = Number.isFinite(score) ? Math.min(Math.max(score, 0), 1) : 0;
  const percentage = Math.round(safeScore * 100);
  const isHigh = safeScore > threshold;

  return (
    <div className="space-y-1.5 min-w-[160px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-[var(--label-2)]">{label}</span>
        <span
          className={`text-[13px] font-mono tabular-nums font-medium ${
            isHigh ? 'text-[var(--red-text)]' : 'text-[var(--green-text)]'
          }`}
        >
          {percentage}%
        </span>
      </div>
      <div className="h-2 bg-[var(--fill-2)] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            isHigh ? 'bg-[var(--red)]' : 'bg-[var(--green)]'
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p className="text-xs text-[var(--label-2)]">
        {isHigh ? 'Elevated anomaly signal' : 'Consistent with natural imagery'}
      </p>
    </div>
  );
}

interface FrequencyEnergyChartProps {
  low: number;
  mid: number;
  high: number;
}

export function FrequencyEnergyChart({ low, mid, high }: FrequencyEnergyChartProps) {
  const total = low + mid + high;
  const safeTotal = total > 0 ? total : 1;
  const data = [
    { band: 'Low', energy: low / safeTotal, color: 'var(--green)' },
    { band: 'Mid', energy: mid / safeTotal, color: 'var(--orange)' },
    { band: 'High', energy: high / safeTotal, color: 'var(--red)' },
  ];

  return (
    <div className="space-y-2">
      <div>
        <h4 className="text-[14px] font-semibold text-[var(--label)]">Frequency Energy Distribution</h4>
        <p className="text-[13px] text-[var(--label-2)]">
          Excess high-frequency energy suggests synthetic generation
        </p>
      </div>
      <div className="h-28 bg-[var(--bg-2)] rounded-[12px] border border-[var(--separator-subtle)] p-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--separator-subtle)" horizontal={false} />
            <XAxis
              type="number"
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: 'var(--separator)' }}
              tickFormatter={(v) => (Number(v) * 100).toFixed(0) + '%'}
              tickCount={3}
            />
            <YAxis
              dataKey="band"
              type="category"
              stroke="var(--label-2)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              width={40}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--label)', fontSize: '12px' }}
              formatter={(value) => [((typeof value === 'number' ? value : 0) * 100).toFixed(1) + '%', 'Energy']}
            />
            <Bar dataKey="energy" radius={[0, 3, 3, 0]}>
              {data.map((_, index) => (
                <Cell key={`energy-${index}`} fill={data[index].color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
