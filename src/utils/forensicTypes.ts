export interface Region {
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

export interface ELAResult {
  mean_error: number;
  std_error: number;
  max_error: number;
  ela_image_b64: string;
  suspicious_regions: number;
  ela_regions: Region[];
}

export interface FrequencyResult {
  radial_profile: number[];
  peak_frequencies: number[];
  peak_heights: number[];
  low_freq_energy: number;
  mid_freq_energy: number;
  high_freq_energy: number;
  hf_lf_ratio: number;
  spectrum_image_b64: string;
  num_suspicious_peaks: number;
  num_2d_spikes?: number;
  freq_heatmap_b64: string;
  freq_hotspots: Region[];
  freq_window_size: number;
  freq_stride: number;
}

export interface NoiseResult {
  block_count?: number;
  mean_noise_std: number;
  std_of_stds?: number;
  std_of_noise_std?: number;
  std_of_noise_mean?: number;
  std_of_skewness?: number;
  std_of_kurtosis?: number;
  noise_consistency_score: number;
  noise_heatmap_b64: string;
  block_stds: number[];
  anomalous_blocks: Region[];
  block_size?: number;
  blocks_x?: number;
  blocks_y?: number;
}

export interface QuantizationTableEntry {
  component: string | number;
  table: number[] | number[][];
}

export interface JPEGResult {
  is_jpeg: boolean;
  quantization_tables: QuantizationTableEntry[] | Record<string, number[][]>;
  benford_deviation: number;
  benford_observed?: number[];
  digit_distribution?: number[];
  benford_expected?: number[];
  double_compression_score?: number;
  double_compression_likelihood?: number;
  error?: string;
}

export interface ColorResult {
  channel_means?: number[];
  channel_stds?: number[];
  channel_correlations: {
    rg: number;
    rb: number;
    gb: number;
  };
  channel_entropy?: {
    r: number;
    g: number;
    b: number;
  };
  rgb_histograms: {
    r: number[];
    g: number[];
    b: number[];
  };
  hue_histogram: number[];
  saturation_histogram?: number[];
  saturation_mean: number;
  saturation_std: number;
}

export interface ContributingFactor {
  factor: string;
  score: number;
  weight: number;
  contribution: number;
}

export interface OverallResult {
  ai_probability: number;
  confidence: number;
  contributing_factors: (string | ContributingFactor)[];
  verdict: string;
  signal_count?: number;
  all_scores?: Record<string, number>;
}

export interface PerceptualHashResult {
  phash: {
    phash_hex: string;
    phash_bits: number[];
    hash_size: number;
  };
  dhash: {
    dhash_hex: string;
    dhash_bits: number[];
    hash_size: number;
  };
  similarity_note: string;
}

export interface MetadataConsistencyCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail' | 'info';
  detail: string;
}

export interface MetadataConsistencyResult {
  has_exif: boolean;
  has_camera_exif?: boolean;
  has_c2pa?: boolean;
  c2pa_verified_capture?: boolean;
  camera_make: string | null;
  camera_model: string | null;
  software: string | null;
  date_time_original: string | null;
  exposure_summary: string | null;
  ev_100: number | null;
  ai_tags_detected: string[];
  editing_software_detected: string[];
  resolution_flag: string | null;
  mirage_available: boolean;
  mirage_capture_type: string | null;
  mirage_capture_confidence: number | null;
  mirage_scene: Record<string, string>;
  mirage_description: string | null;
  checks: MetadataConsistencyCheck[];
  consistency_score: number;
  metadata_signal: number;
  mirage_signal: number;
}

export interface ForensicAnalysis {
  ela: ELAResult;
  frequency: FrequencyResult;
  noise: NoiseResult;
  jpeg: JPEGResult;
  color: ColorResult;
  perceptual_hash: PerceptualHashResult;
  overall: OverallResult;
  metadata_consistency?: MetadataConsistencyResult;
  original_dimensions?: [number, number];
  analysis_dimensions?: [number, number];
}

export async function analyzeImageForensically(file: File): Promise<ForensicAnalysis> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/forensic', {
    method: 'POST',
    body: formData,
  });

  const payload = await response.json();
  if (!response.ok || !payload.success || !payload.analysis) {
    throw new Error(payload.error || 'Local forensic analysis unavailable');
  }

  return payload.analysis as ForensicAnalysis;
}