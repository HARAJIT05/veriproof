#!/usr/bin/env python3
"""
Forensic AI/Deepfake Detection Analysis - OPTIMIZED
Performs frequency domain analysis, ELA (Error Level Analysis), noise consistency,
JPEG artifact detection, and other forensic checks.
Optimized for <5s runtime on typical images.
"""

import contextlib
import json
import math
import os
import re
import struct
import sys
import zlib
from datetime import datetime
import numpy as np
from PIL import Image, ImageChops, ImageEnhance, ImageFile

# Allow slightly truncated JPEGs (e.g. interrupted downloads/EXIF re-saves) to decode instead of raising OSError.
ImageFile.LOAD_TRUNCATED_IMAGES = True
import io
import base64
import hashlib
from scipy.ndimage import gaussian_filter, label, find_objects, convolve
from scipy.signal import find_peaks
from scipy.fftpack import dct

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from local_mirage import LocalMirage

NOISE_KERNEL = np.array([[1, -2, 1], [-2, 4, -2], [1, -2, 1]], dtype=np.float32) / 6.0

AI_SIGNATURE_PATTERNS = [
    ("Midjourney", re.compile(r"\bmidjourney\b", re.IGNORECASE)),
    ("DALL-E", re.compile(r"\bdall[·\- ]?e\b", re.IGNORECASE)),
    ("Stable Diffusion", re.compile(r"\bstable\s*diffusion\b|\bsdxl\b", re.IGNORECASE)),
    ("ComfyUI", re.compile(r"\bcomfyui\b", re.IGNORECASE)),
    ("Automatic1111", re.compile(r"\bautomatic1111\b|negative prompt:.*steps:\s*\d+", re.IGNORECASE | re.DOTALL)),
    ("InvokeAI", re.compile(r"\binvokeai\b", re.IGNORECASE)),
    ("NovelAI", re.compile(r"\bnovelai\b", re.IGNORECASE)),
    ("Adobe Firefly", re.compile(r"\badobe\s+firefly\b|\bfirefly\b", re.IGNORECASE)),
    ("Ideogram", re.compile(r"\bideogram\b", re.IGNORECASE)),
    ("Leonardo AI", re.compile(r"\bleonardo\.ai\b", re.IGNORECASE)),
    ("Flux", re.compile(r"\bflux\.?1\b|\bblack forest labs\b", re.IGNORECASE)),
    ("Google Imagen", re.compile(r"\bimagen\b|\bmade with google ai\b", re.IGNORECASE)),
    ("Google SynthID", re.compile(r"\bsynthid\b", re.IGNORECASE)),
    ("OpenAI / ChatGPT", re.compile(r"\b(?:chatgpt|gpt-image(?:-\d+(?:\.\d+)?)?|openai\s+media\s+service|openai\s+opco)\b", re.IGNORECASE)),
    ("Grok / xAI", re.compile(r"\bgrok\b|\bxai\b", re.IGNORECASE)),
    ("Recraft", re.compile(r"\brecraft\b", re.IGNORECASE)),
    ("Bing Image Creator", re.compile(r"\bbing image creator\b", re.IGNORECASE)),
    ("C2PA Algorithmic Media", re.compile(r"trainedalgorithmicmedia|compositewithtrainedalgorithmicmedia", re.IGNORECASE)),
]

EDITING_SOFTWARE_PATTERNS = [
    ("Adobe Photoshop", re.compile(r"\bphotoshop\b", re.IGNORECASE)),
    ("Adobe Lightroom", re.compile(r"\blightroom\b", re.IGNORECASE)),
    ("GIMP", re.compile(r"\bgimp\b", re.IGNORECASE)),
    ("Snapseed", re.compile(r"\bsnapseed\b", re.IGNORECASE)),
    ("Canva", re.compile(r"\bcanva\b", re.IGNORECASE)),
    ("PicsArt", re.compile(r"\bpicsart\b", re.IGNORECASE)),
]

AI_TYPICAL_DIMENSIONS = {
    (512, 512), (768, 768), (1024, 1024), (1536, 1536), (2048, 2048),
    (1024, 1792), (1792, 1024), (896, 1152), (1152, 896),
    (1344, 768), (768, 1344), (1024, 1536), (1536, 1024),
}


def numpy_to_python(obj):
    """Recursively convert numpy types to Python native types for JSON serialization."""
    if isinstance(obj, np.ndarray):
        return numpy_to_python(obj.tolist())
    elif isinstance(obj, (np.integer, np.int64, np.int32, np.int16, np.int8)):
        return int(obj)
    elif isinstance(obj, (float, np.floating, np.float64, np.float32, np.float16)):
        val = float(obj)
        return 0.0 if (math.isnan(val) or math.isinf(val)) else val
    elif isinstance(obj, np.bool_):
        return bool(obj)
    elif isinstance(obj, dict):
        return {key: numpy_to_python(val) for key, val in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [numpy_to_python(item) for item in obj]
    else:
        return obj


def load_image_optimized(image_path: str, max_dim: int = 512) -> tuple:
    """Load image and downsample if needed for faster processing."""
    with Image.open(image_path) as opened:
        img = opened.convert('RGB')
    w, h = img.size
    
    if max(w, h) > max_dim:
        scale = max_dim / max(w, h)
        new_w, new_h = int(w * scale), int(h * scale)
        img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    
    return img, (w, h)


def compute_phash(image_path: str, hash_size: int = 8) -> dict:
    """Perceptual Hash (pHash) - DCT-based, robust to minor changes."""
    with Image.open(image_path) as opened:
        img = opened.convert('L')
    img = img.resize((hash_size * 4, hash_size * 4), Image.Resampling.LANCZOS)
    pixels = np.array(img, dtype=np.float32)
    
    # Use scipy's DCT for speed (much faster than FFT for this)
    dct_2d = dct(dct(pixels, axis=0, norm='ortho'), axis=1, norm='ortho')
    
    low_freq = dct_2d[:hash_size, :hash_size]
    med_freq = np.median(np.abs(low_freq))
    
    hash_bits = (np.abs(low_freq) > med_freq).flatten()
    hash_int = 0
    for bit in hash_bits:
        hash_int = (hash_int << 1) | int(bit)
    
    return {
        "phash_hex": format(hash_int, '016x'),
        "phash_bits": hash_bits.tolist(),
        "hash_size": hash_size,
    }


def compute_dhash(image_path: str, hash_size: int = 8) -> dict:
    """Difference Hash (dHash) - gradient-based, faster than pHash."""
    with Image.open(image_path) as opened:
        img = opened.convert('L')
    img = img.resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    pixels = np.array(img, dtype=np.float32)
    
    diff = pixels[:, 1:] > pixels[:, :-1]
    hash_bits = diff.flatten()
    hash_int = 0
    for bit in hash_bits:
        hash_int = (hash_int << 1) | int(bit)
    
    return {
        "dhash_hex": format(hash_int, '016x'),
        "dhash_bits": hash_bits.tolist(),
        "hash_size": hash_size,
    }


def analyze_frequency(image: Image.Image) -> dict:
    """Optimized frequency domain analysis using windowed FFT and spectral baseline residual."""
    gray = np.mean(np.array(image, dtype=np.float32) / 255.0, axis=2)
    h, w = gray.shape

    # Apply 2D Hann window on zero-mean luminance to prevent image-border wrap artifacts
    win_y = np.hanning(h)[:, None] if h > 1 else np.ones((h, 1), dtype=np.float32)
    win_x = np.hanning(w)[None, :] if w > 1 else np.ones((1, w), dtype=np.float32)
    gray_win = (gray - np.mean(gray)) * (win_y * win_x)

    # Full image FFT
    fft2 = np.fft.fft2(gray_win)
    fft_shift = np.fft.fftshift(fft2)
    magnitude = np.log(np.abs(fft_shift) + 1)

    # Radial profile (vectorized)
    center_y, center_x = h // 2, w // 2
    y, x = np.ogrid[:h, :w]
    r = np.sqrt((x - center_x)**2 + (y - center_y)**2).astype(int)

    max_r = min(center_x, center_y)
    radial_profile = np.zeros(max_r)

    for i in range(max_r):
        mask = (r == i)
        if np.any(mask):
            radial_profile[i] = np.mean(magnitude[mask])

    if max_r > 0 and np.max(radial_profile) > 0:
        radial_profile = radial_profile / np.max(radial_profile)

    # Find sharp GAN periodic peaks above the smooth 1/f spectral baseline
    if max_r > 16:
        baseline = gaussian_filter(radial_profile, sigma=4.0)
        residual = radial_profile - baseline
        peaks, _ = find_peaks(residual[12:], height=0.025, prominence=0.025, distance=5)
        peaks = peaks + 12
    else:
        peaks = np.array([], dtype=int)

    # Detect off-axis 2D periodic spikes (GAN transposed-conv checkerboard signatures)
    off_axis_mask = (
        (np.abs(x - center_x) > 4)
        & (np.abs(y - center_y) > 4)
        & (r > max_r * 0.2)
        & (r < max_r * 0.95)
    )
    if np.any(off_axis_mask):
        off_vals = magnitude[off_axis_mask]
        med_val = float(np.median(off_vals))
        mad_val = float(np.median(np.abs(off_vals - med_val))) * 1.4826
        num_2d_spikes = int(np.sum(off_vals > med_val + 6.5 * max(mad_val, 0.15))) // 2
    else:
        num_2d_spikes = 0

    # Frequency band energies
    hf_mask_full = r > max_r * 0.7
    mf_mask_full = (r > max_r * 0.3) & (r <= max_r * 0.7)
    lf_mask_full = r <= max_r * 0.3
    hf_energy = float(np.mean(magnitude[hf_mask_full])) if np.any(hf_mask_full) else 0.0
    mf_energy = float(np.mean(magnitude[mf_mask_full])) if np.any(mf_mask_full) else 0.0
    lf_energy = float(np.mean(magnitude[lf_mask_full])) if np.any(lf_mask_full) else 0.0
    
    # Spectrum visualization (downsampled)
    mag_ds = magnitude[::4, ::4]
    max_mag = float(np.max(mag_ds)) if mag_ds.size > 0 else 0.0
    if max_mag > 0:
        mag_normalized = (mag_ds / max_mag * 255).astype(np.uint8)
    else:
        mag_normalized = np.zeros_like(mag_ds, dtype=np.uint8)
    mag_img = Image.fromarray(mag_normalized)
    buf = io.BytesIO()
    mag_img.save(buf, format='PNG')
    mag_b64 = base64.b64encode(buf.getvalue()).decode()
    
    # Spatial frequency heatmap - optimized with larger stride and smaller windows
    window_size = 64
    stride = 64  # Non-overlapping for speed
    h_heat = h // stride
    w_heat = w // stride
    
    if h_heat > 0 and w_heat > 0:
        freq_heatmap = np.zeros((h_heat, w_heat))
        
        # Pre-compute HF mask
        cy, cx = window_size // 2, window_size // 2
        yy, xx = np.ogrid[:window_size, :window_size]
        rr = np.sqrt((xx - cx)**2 + (yy - cy)**2)
        hf_mask = rr > window_size * 0.35
        
        for i in range(h_heat):
            y = i * stride
            for j in range(w_heat):
                x = j * stride
                if y + window_size <= h and x + window_size <= w:
                    window = gray[y:y+window_size, x:x+window_size]
                    window_fft = np.fft.fft2(window)
                    window_mag = np.log(np.abs(np.fft.fftshift(window_fft)) + 1)
                    freq_heatmap[i, j] = float(np.mean(window_mag[hf_mask]))
        
        # Normalize heatmap
        if np.max(freq_heatmap) > np.min(freq_heatmap):
            freq_heatmap_norm = (freq_heatmap - np.min(freq_heatmap)) / (np.max(freq_heatmap) - np.min(freq_heatmap))
        else:
            freq_heatmap_norm = freq_heatmap
        
        # Find hotspots
        hotspots = []
        mean_hf = float(np.mean(freq_heatmap))
        std_hf = float(np.std(freq_heatmap))
        hotspot_threshold = max(mean_hf * 1.05, mean_hf + 1.0 * std_hf)
        
        for i in range(freq_heatmap.shape[0]):
            for j in range(freq_heatmap.shape[1]):
                if freq_heatmap[i, j] > hotspot_threshold:
                    hotspots.append({
                        "x": int(j * stride),
                        "y": int(i * stride),
                        "width": window_size,
                        "height": window_size,
                        "hf_energy": float(freq_heatmap[i, j]),
                        "z_score": float((freq_heatmap[i, j] - mean_hf) / (std_hf + 1e-6))
                    })
        
        # Heatmap visualization (small)
        hm_img = Image.fromarray((freq_heatmap_norm * 255).astype(np.uint8))
        buf = io.BytesIO()
        hm_img.save(buf, format='PNG')
        freq_hm_b64 = base64.b64encode(buf.getvalue()).decode()
    else:
        hotspots = []
        freq_hm_b64 = ""
    
    return {
        "radial_profile": radial_profile.tolist(),
        "peak_frequencies": peaks.tolist(),
        "peak_heights": radial_profile[peaks].tolist() if len(peaks) > 0 else [],
        "low_freq_energy": lf_energy,
        "mid_freq_energy": mf_energy,
        "high_freq_energy": hf_energy,
        "hf_lf_ratio": hf_energy / (lf_energy + 1e-6),
        "spectrum_image_b64": mag_b64,
        "num_suspicious_peaks": len(peaks),
        "num_2d_spikes": num_2d_spikes,
        "freq_heatmap_b64": freq_hm_b64,
        "freq_hotspots": hotspots[:10],
    }


def analyze_ela(image: Image.Image) -> dict:
    """Error Level Analysis - recompress at quality 90 and locate coherent error anomalies."""
    # Save to buffer at quality 90
    buffer = io.BytesIO()
    image.save(buffer, format='JPEG', quality=90)
    buffer.seek(0)
    recompressed = Image.open(buffer).convert('RGB')
    
    # Compute difference
    diff = ImageChops.difference(image, recompressed)
    diff_array = np.array(diff, dtype=np.float32) / 255.0
    
    # Scale up for visibility
    max_diff = np.max(diff_array)
    if max_diff > 0:
        diff_scaled = diff_array / max_diff * 255
    else:
        diff_scaled = diff_array
    
    # Statistics
    mean_diff = float(np.mean(diff_array))
    std_diff = float(np.std(diff_array))
    max_diff_val = float(max_diff)
    
    # Find spatially coherent suspicious regions on smoothed 2D error map (avoid counting 6px JPEG edge fragments)
    err_2d = gaussian_filter(np.mean(diff_array, axis=2), sigma=1.5)
    med_err = float(np.median(err_2d))
    mad_err = float(np.median(np.abs(err_2d - med_err))) * 1.4826
    threshold = max(0.055, med_err + 5.0 * max(mad_err, 0.005))
    suspicious_mask = err_2d > threshold
    labeled, _ = label(suspicious_mask)
    slices = find_objects(labeled)
    
    regions = []
    for i, sl in enumerate(slices):
        if sl is None:
            continue
        region_mask = (labeled[sl] == i + 1)
        area = int(np.sum(region_mask))
        if area >= 64:
            y_min, x_min = sl[0].start, sl[1].start
            y_max, x_max = sl[0].stop, sl[1].stop
            region_mean_error = float(np.mean(err_2d[sl][region_mask]))
            regions.append({
                "x": int(x_min),
                "y": int(y_min),
                "width": max(1, x_max - x_min),
                "height": max(1, y_max - y_min),
                "mean_error": region_mean_error,
                "area": area,
            })

    regions.sort(key=lambda r_item: r_item["area"] * r_item["mean_error"], reverse=True)
    
    # ELA visualization (downsampled)
    ela_vis = Image.fromarray((diff_scaled).astype(np.uint8))
    ela_vis = ela_vis.resize((min(512, ela_vis.width), min(512, ela_vis.height)), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    ela_vis.save(buf, format='PNG')
    ela_b64 = base64.b64encode(buf.getvalue()).decode()
    
    return {
        "mean_error": mean_diff,
        "std_error": std_diff,
        "max_error": max_diff_val,
        "suspicious_regions": len(regions),
        "ela_regions": regions[:15],
        "ela_image_b64": ela_b64,
    }


def analyze_noise(image: Image.Image) -> dict:
    """Noise consistency analysis using Immerkær 3x3 high-pass filter and robust MAD."""
    img_array = np.array(image, dtype=np.float32) / 255.0
    h, w, _ = img_array.shape
    gray = np.mean(img_array, axis=2)

    # Edge-resistant noise residual via Immerkær 3x3 Laplacian operator
    noise_residual = convolve(gray, NOISE_KERNEL, mode='reflect')

    # Block analysis - adapt block size for smaller images so block_stds is never empty
    block_size = min(64, max(8, min(h, w) // 4)) if min(h, w) >= 8 else max(1, min(h, w))
    blocks_y = h // block_size
    blocks_x = w // block_size

    if blocks_y == 0 or blocks_x == 0:
        return {
            "block_count": 0,
            "mean_noise_std": 0.0,
            "std_of_stds": 0.0,
            "noise_consistency_score": 1.0,
            "anomalous_blocks": [],
            "block_stds": [],
            "block_size": block_size,
            "blocks_x": 0,
            "blocks_y": 0,
            "noise_heatmap_b64": "",
        }

    block_stds = np.zeros((blocks_y, blocks_x))

    for by in range(blocks_y):
        for bx in range(blocks_x):
            y1, y2 = by * block_size, (by + 1) * block_size
            x1, x2 = bx * block_size, (bx + 1) * block_size
            block = noise_residual[y1:y2, x1:x2]
            # Robust MAD ignores sparse sharp edges inside natural textured blocks
            block_stds[by, bx] = float(np.median(np.abs(block))) * 1.4826

    mean_std = float(np.mean(block_stds))
    std_std = float(np.std(block_stds))
    med_std = float(np.median(block_stds))
    iqr_std = float(np.percentile(block_stds, 75) - np.percentile(block_stds, 25))

    # Robust coefficient of variation: natural photos with sky + texture reach ~0.75
    robust_cv = iqr_std / (med_std + 0.005)
    consistency_score = float(np.clip(1.0 - max(0.0, (robust_cv - 0.25) / 1.25), 0.0, 1.0))

    # Anomaly detection: flag blocks with dramatically higher noise than the image median
    anomaly_threshold = max(med_std * 3.0, med_std + 4.0 * max(iqr_std, 0.005))

    anomalous_blocks = []
    for by in range(blocks_y):
        for bx in range(blocks_x):
            if block_stds[by, bx] > anomaly_threshold:
                anomalous_blocks.append({
                    "x": int(bx * block_size),
                    "y": int(by * block_size),
                    "width": block_size,
                    "height": block_size,
                    "noise_std": float(block_stds[by, bx]),
                    "deviation": float((block_stds[by, bx] - med_std) / (iqr_std + 1e-6))
                })

    anomalous_blocks.sort(key=lambda b_item: b_item["deviation"], reverse=True)

    # Noise visualization (downsampled)
    noise_vis = block_stds
    if np.max(noise_vis) > np.min(noise_vis):
        noise_vis = (noise_vis - np.min(noise_vis)) / (np.max(noise_vis) - np.min(noise_vis))
    else:
        noise_vis = np.zeros_like(noise_vis)
    noise_img = Image.fromarray((noise_vis * 255).astype(np.uint8))
    buf = io.BytesIO()
    noise_img.save(buf, format='PNG')
    noise_b64 = base64.b64encode(buf.getvalue()).decode()

    return {
        "block_count": int(blocks_y * blocks_x),
        "mean_noise_std": mean_std,
        "std_of_stds": std_std,
        "noise_consistency_score": consistency_score,
        "anomalous_blocks": anomalous_blocks[:15],
        "block_stds": block_stds.flatten().tolist(),
        "block_size": block_size,
        "blocks_x": blocks_x,
        "blocks_y": blocks_y,
        "noise_heatmap_b64": noise_b64,
    }


def analyze_jpeg_artifacts(image_path: str) -> dict:
    """JPEG artifact analysis - detects double compression, quantization tables."""
    try:
        with Image.open(image_path) as img:
            # Check if actually JPEG
            if img.format != 'JPEG':
                return {
                    "is_jpeg": False,
                    "double_compression_score": 0.0,
                    "quantization_tables": [],
                    "benford_deviation": 0.0,
                }
            
            # Get quantization tables
            qtables = img.quantization
            if not qtables:
                qtables = {}
            
            qtable_list = []
            for key, table in qtables.items():
                qtable_list.append({
                    "component": key,
                    "table": table.tolist() if hasattr(table, 'tolist') else table
                })
            
            # Benford's law on centered JPEG 8x8 DCT coefficients
            img_gray = img.convert('L')
            arr = np.array(img_gray, dtype=np.float32) - 128.0
        h, w = arr.shape
        
        # Use 8x8 blocks for DCT
        block_size = 8
        benford_counts = np.zeros(9)
        total_coeffs = 0
        
        # Sample blocks for speed
        total_blocks = (h // block_size) * (w // block_size)
        sample_blocks = max(1, min(200, total_blocks))
        grid_side = max(1, int(np.sqrt(sample_blocks)))
        step_y = max(1, (h // block_size) // grid_side)
        step_x = max(1, (w // block_size) // grid_side)
        
        for by in range(0, h - block_size + 1, step_y * block_size):
            for bx in range(0, w - block_size + 1, step_x * block_size):
                block = arr[by:by+block_size, bx:bx+block_size]
                if block.shape == (block_size, block_size):
                    dct_block = dct(dct(block, axis=0, norm='ortho'), axis=1, norm='ortho')
                    # AC coefficients (skip DC at 0,0)
                    ac_coeffs = dct_block.flatten()[1:]
                    for coeff in ac_coeffs:
                        if abs(coeff) > 1:
                            first_digit = int(str(int(abs(coeff)))[0])
                            if 1 <= first_digit <= 9:
                                benford_counts[first_digit - 1] += 1
                                total_coeffs += 1
        
        if total_coeffs > 0:
            benford_observed = benford_counts / total_coeffs
            benford_expected = np.array([np.log10(1 + 1/d) for d in range(1, 10)])
            benford_deviation = float(np.sum(np.abs(benford_observed - benford_expected)))
        else:
            benford_deviation = 0.0
            benford_observed = np.zeros(9)
        
        # Calibrated double-compression likelihood (normal camera JPEGs reach ~0.45 L1)
        double_comp_score = float(np.clip((benford_deviation - 0.45) / 0.50, 0.0, 1.0))
        
        return {
            "is_jpeg": True,
            "double_compression_score": double_comp_score,
            "quantization_tables": qtable_list,
            "benford_deviation": benford_deviation,
            "benford_observed": benford_observed.tolist(),
            "benford_expected": [float(np.log10(1 + 1/d)) for d in range(1, 10)],
        }
    except Exception as e:
        return {
            "is_jpeg": False,
            "double_compression_score": 0.0,
            "quantization_tables": [],
            "benford_deviation": 0.0,
            "error": str(e),
        }


def safe_corrcoef(a: np.ndarray, b: np.ndarray) -> float:
    """Compute Pearson correlation safely, returning 0.0 for constant arrays."""
    a_flat = a.flatten()
    b_flat = b.flatten()
    if a_flat.size == 0 or np.std(a_flat) < 1e-12 or np.std(b_flat) < 1e-12:
        return 0.0
    corr = float(np.corrcoef(a_flat, b_flat)[0, 1])
    return 0.0 if (math.isnan(corr) or math.isinf(corr)) else corr


def analyze_color(image: Image.Image) -> dict:
    """Color space anomaly detection."""
    arr = np.array(image, dtype=np.float32) / 255.0
    r, g, b = arr[:,:,0], arr[:,:,1], arr[:,:,2]
    
    # Channel statistics
    channel_means = [float(np.mean(r)), float(np.mean(g)), float(np.mean(b))]
    channel_stds = [float(np.std(r)), float(np.std(g)), float(np.std(b))]
    
    # Channel correlations
    rg_corr = safe_corrcoef(r, g)
    rb_corr = safe_corrcoef(r, b)
    gb_corr = safe_corrcoef(g, b)
    
    # Saturation analysis
    saturation = np.max(arr, axis=2) - np.min(arr, axis=2)
    sat_mean = float(np.mean(saturation))
    sat_std = float(np.std(saturation))
    sat_hist, _ = np.histogram(saturation, bins=32, range=(0, 1))
    sat_sum = np.sum(sat_hist)
    saturation_histogram = (sat_hist / sat_sum).tolist() if sat_sum > 0 else np.zeros(32).tolist()
    
    # Hue distribution
    hue = np.arctan2(g - b, (r - g) + (r - b)) * 0.5 / np.pi + 0.5
    hue_flat = hue.flatten()
    hist, bins = np.histogram(hue_flat, bins=36, range=(0, 1))
    hist_sum = np.sum(hist)
    hue_hist = (hist / hist_sum).tolist() if hist_sum > 0 else np.zeros(36).tolist()
    
    # Color histograms
    r_hist, _ = np.histogram(r, bins=32, range=(0, 1))
    g_hist, _ = np.histogram(g, bins=32, range=(0, 1))
    b_hist, _ = np.histogram(b, bins=32, range=(0, 1))
    r_sum = np.sum(r_hist)
    g_sum = np.sum(g_hist)
    b_sum = np.sum(b_hist)
    
    return {
        "channel_means": channel_means,
        "channel_stds": channel_stds,
        "channel_correlations": {
            "rg": rg_corr,
            "rb": rb_corr,
            "gb": gb_corr,
        },
        "saturation_mean": sat_mean,
        "saturation_std": sat_std,
        "saturation_histogram": saturation_histogram,
        "hue_histogram": hue_hist,
        "rgb_histograms": {
            "r": (r_hist / r_sum).tolist() if r_sum > 0 else np.zeros(32).tolist(),
            "g": (g_hist / g_sum).tolist() if g_sum > 0 else np.zeros(32).tolist(),
            "b": (b_hist / b_sum).tolist() if b_sum > 0 else np.zeros(32).tolist(),
        },
    }


def _clean_text(val) -> str:
    if val is None:
        return ""
    if isinstance(val, bytes):
        text = val.decode("utf-8", errors="ignore")
    else:
        text = str(val)
    return text.replace("\x00", "").strip()


def _to_float(val):
    if val is None:
        return None
    try:
        if isinstance(val, tuple) and len(val) == 2 and val[1] != 0:
            return float(val[0]) / float(val[1])
        return float(val)
    except Exception:
        return None


def _extract_printable_strings(data: bytes, min_len: int = 4) -> str:
    """Extract readable ASCII runs from binary metadata containers (e.g., C2PA JUMBF/CBOR)."""
    if not data:
        return ""
    runs = re.findall(rb"[\x20-\x7e]{" + str(min_len).encode("ascii") + rb",}", data)
    return "\n".join(r.decode("ascii", errors="ignore") for r in runs)


def _extract_jpeg_marker_texts(image_path: str) -> tuple[list, bool]:
    """Read text and JUMBF/C2PA payloads strictly from JPEG APPn/COM metadata markers before SOS."""
    texts = []
    has_c2pa = False
    try:
        with open(image_path, "rb") as f:
            data = f.read(2 * 1024 * 1024)
        if not data.startswith(b"\xff\xd8"):
            return texts, has_c2pa
        pos = 2
        length = len(data)
        while pos + 4 <= length:
            if data[pos] != 0xFF:
                break
            while pos < length and data[pos] == 0xFF:
                pos += 1
            if pos >= length:
                break
            marker = data[pos]
            pos += 1
            if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
                continue
            if marker == 0xDA:  # Start of Scan - stop before compressed image bytes
                break
            if pos + 2 > length:
                break
            seg_len = struct.unpack(">H", data[pos:pos + 2])[0]
            if seg_len < 2 or pos + seg_len > length:
                break
            payload = data[pos + 2:pos + seg_len]
            if marker == 0xEB:  # APP11 JUMBF / C2PA
                if b"c2pa" in payload.lower() or b"jumb" in payload.lower():
                    has_c2pa = True
                printable = _extract_printable_strings(payload)
                if printable:
                    texts.append(printable)
            elif (0xE0 <= marker <= 0xEF) or marker == 0xFE:
                decoded = payload.decode("utf-8", errors="ignore").replace("\x00", " ")
                if decoded.strip():
                    texts.append(decoded)
            pos += seg_len
    except Exception:
        pass
    return texts, has_c2pa


def _extract_png_metadata_texts(image_path: str) -> tuple[list, list, bool]:
    """Parse raw PNG chunks including caBX (C2PA Content Credentials), tEXt, iTXt, and zTXt."""
    texts = []
    extra_ai_tags = []
    has_c2pa = False
    max_chunk_read = 10 * 1024 * 1024
    try:
        with open(image_path, "rb") as f:
            if f.read(8) != b"\x89PNG\r\n\x1a\n":
                return texts, extra_ai_tags, has_c2pa
            while True:
                hdr = f.read(8)
                if len(hdr) < 8:
                    break
                length, ctype = struct.unpack(">I4s", hdr)
                if ctype == b"IEND":
                    break
                if ctype == b"IDAT" or length > max_chunk_read:
                    f.seek(length + 4, os.SEEK_CUR)
                    continue
                data = f.read(length)
                f.read(4)  # CRC
                if len(data) < length:
                    break

                if ctype == b"caBX":
                    has_c2pa = True
                    printable = _extract_printable_strings(data)
                    if printable:
                        texts.append(printable)
                elif ctype == b"tEXt":
                    if b"\x00" in data:
                        kw_b, val_b = data.split(b"\x00", 1)
                        kw = kw_b.decode("latin-1", errors="ignore").strip()
                        val = val_b.decode("latin-1", errors="ignore").strip()
                        if val:
                            texts.append(f"{kw}: {val}")
                elif ctype == b"zTXt":
                    if b"\x00" in data:
                        kw_b, rest = data.split(b"\x00", 1)
                        if len(rest) >= 2 and rest[0] == 0:
                            try:
                                val = zlib.decompress(rest[1:]).decode("utf-8", errors="ignore").strip()
                                kw = kw_b.decode("latin-1", errors="ignore").strip()
                                if val:
                                    texts.append(f"{kw}: {val}")
                            except Exception:
                                pass
                elif ctype == b"iTXt":
                    parts = data.split(b"\x00", 5)
                    if len(parts) >= 6:
                        kw = parts[0].decode("utf-8", errors="ignore").strip()
                        comp_flag = parts[1][:1] == b"\x01"
                        raw_val = parts[5]
                        if comp_flag:
                            try:
                                raw_val = zlib.decompress(raw_val)
                            except Exception:
                                raw_val = b""
                        val = raw_val.decode("utf-8", errors="ignore").strip()
                        if val:
                            texts.append(f"{kw}: {val}")
                            if kw.lower() in ("parameters", "prompt", "workflow") and any(
                                k in val.lower() for k in ("steps:", "sampler", "ckpt_name", "ksampler", "cfg")
                            ):
                                if "Stable Diffusion / ComfyUI Parameters" not in extra_ai_tags:
                                    extra_ai_tags.append("Stable Diffusion / ComfyUI Parameters")
                elif ctype == b"eXIf":
                    printable = _extract_printable_strings(data)
                    if printable:
                        texts.append(printable)
    except Exception:
        pass
    return texts, extra_ai_tags, has_c2pa


def _extract_webp_metadata_texts(image_path: str) -> tuple[list, bool]:
    """Read XMP, EXIF, and C2PA/JUMBF chunks from WebP RIFF containers."""
    texts = []
    has_c2pa = False
    max_chunk_read = 10 * 1024 * 1024
    try:
        with open(image_path, "rb") as f:
            hdr = f.read(12)
            if len(hdr) < 12 or hdr[:4] != b"RIFF" or hdr[8:12] != b"WEBP":
                return texts, has_c2pa
            while True:
                chdr = f.read(8)
                if len(chdr) < 8:
                    break
                ctype = chdr[:4]
                length = struct.unpack("<I", chdr[4:8])[0]
                pad = length & 1
                if ctype in (b"VP8 ", b"VP8L", b"ALPH", b"ANIM", b"ANMF") or length > max_chunk_read:
                    f.seek(length + pad, os.SEEK_CUR)
                    continue
                data = f.read(length)
                if pad:
                    f.seek(1, os.SEEK_CUR)
                if ctype in (b"C2PA", b"JUMB"):
                    has_c2pa = True
                    printable = _extract_printable_strings(data)
                    if printable:
                        texts.append(printable)
                elif ctype in (b"XMP ", b"EXIF"):
                    printable = _extract_printable_strings(data)
                    if printable:
                        texts.append(printable)
    except Exception:
        pass
    return texts, has_c2pa


def analyze_metadata_and_consistency(image_path: str, image: Image.Image, original_size: tuple) -> dict:
    """Inspect EXIF/XMP/PNG metadata for AI generator tags and check consistency with Cactus Mirage."""
    checks = []
    ai_tags_detected = []
    editing_software_detected = []
    metadata_blobs = []

    has_exif = False
    has_c2pa = False
    camera_make = ""
    camera_model = ""
    software = ""
    date_time_original = ""
    exposure_time = None
    f_number = None
    iso_val = None
    focal_length = None
    flash_val = None
    ev_100 = None

    try:
        with Image.open(image_path) as raw_img:
            exif = raw_img.getexif()
            if exif and len(exif) > 0:
                has_exif = True

            camera_make = _clean_text(exif.get(271)) if exif else ""
            camera_model = _clean_text(exif.get(272)) if exif else ""
            software = _clean_text(exif.get(305)) if exif else ""
            date_time_original = _clean_text(exif.get(306)) if exif else ""
            artist = _clean_text(exif.get(315)) if exif else ""
            copyright_str = _clean_text(exif.get(33432)) if exif else ""
            img_desc = _clean_text(exif.get(270)) if exif else ""

            exif_ifd = exif.get_ifd(0x8769) if exif else {}
            if exif_ifd:
                has_exif = True
                exposure_time = _to_float(exif_ifd.get(33434))
                f_number = _to_float(exif_ifd.get(33437))
                raw_iso = exif_ifd.get(34855)
                if isinstance(raw_iso, (list, tuple)) and raw_iso:
                    iso_val = _to_float(raw_iso[0])
                else:
                    iso_val = _to_float(raw_iso)
                focal_length = _to_float(exif_ifd.get(37386))
                flash_raw = exif_ifd.get(37385)
                flash_val = int(flash_raw) if isinstance(flash_raw, (int, np.integer)) else None
                dto = _clean_text(exif_ifd.get(36867))
                if dto:
                    date_time_original = dto
                user_comment = _clean_text(exif_ifd.get(37510))
                lens_model = _clean_text(exif_ifd.get(42036))
                for txt in (user_comment, lens_model):
                    if txt:
                        metadata_blobs.append(txt)

            for txt in (camera_make, camera_model, software, artist, copyright_str, img_desc):
                if txt:
                    metadata_blobs.append(txt)

            # Inspect Pillow info dict (PNG tEXt/iTXt/parameters/ComfyUI prompt/XMP)
            if isinstance(raw_img.info, dict):
                for k, v in raw_img.info.items():
                    if k in ("icc_profile", "photoshop"):
                        continue
                    val_str = _clean_text(v)
                    if val_str:
                        metadata_blobs.append(f"{k}: {val_str}")
                        if k.lower() in ("parameters", "prompt", "workflow") and any(
                            kw in val_str.lower() for kw in ("steps:", "sampler", "ckpt_name", "ksampler", "cfg")
                        ):
                            if "Stable Diffusion / ComfyUI Parameters" not in ai_tags_detected:
                                ai_tags_detected.append("Stable Diffusion / ComfyUI Parameters")

            if raw_img.format == "JPEG":
                jpeg_texts, jpeg_c2pa = _extract_jpeg_marker_texts(image_path)
                metadata_blobs.extend(jpeg_texts)
                has_c2pa = has_c2pa or jpeg_c2pa
            elif raw_img.format == "PNG":
                png_texts, png_ai_tags, png_c2pa = _extract_png_metadata_texts(image_path)
                metadata_blobs.extend(png_texts)
                has_c2pa = has_c2pa or png_c2pa
                for tag in png_ai_tags:
                    if tag not in ai_tags_detected:
                        ai_tags_detected.append(tag)
            elif raw_img.format == "WEBP":
                webp_texts, webp_c2pa = _extract_webp_metadata_texts(image_path)
                metadata_blobs.extend(webp_texts)
                has_c2pa = has_c2pa or webp_c2pa
    except Exception:
        pass

    combined_meta = "\n".join(metadata_blobs)
    c2pa_verified_capture = bool(
        has_c2pa
        and "digitalcapture" in combined_meta.lower()
        and "trainedalgorithmicmedia" not in combined_meta.lower()
    )
    for label_name, pattern in AI_SIGNATURE_PATTERNS:
        if pattern.search(combined_meta) and label_name not in ai_tags_detected:
            ai_tags_detected.append(label_name)

    for label_name, pattern in EDITING_SOFTWARE_PATTERNS:
        if pattern.search(combined_meta) and label_name not in editing_software_detected:
            editing_software_detected.append(label_name)

    # Exposure summary & EV_100
    exp_parts = []
    if f_number is not None and f_number > 0:
        exp_parts.append(f"f/{f_number:.1f}" if f_number % 1 else f"f/{int(f_number)}")
    if exposure_time is not None and exposure_time > 0:
        if exposure_time < 1:
            exp_parts.append(f"1/{max(1, round(1.0 / exposure_time))}s")
        else:
            exp_parts.append(f"{exposure_time:.1f}s")
    if iso_val is not None and iso_val > 0:
        exp_parts.append(f"ISO {int(round(iso_val))}")
    exposure_summary = " · ".join(exp_parts)

    if f_number and f_number > 0 and exposure_time and exposure_time > 0 and iso_val and iso_val > 0:
        ev_100 = round(math.log2((f_number ** 2) / exposure_time) - math.log2(iso_val / 100.0), 2)

    has_camera_exif = bool(camera_make or camera_model)
    has_exposure_exif = bool(f_number and exposure_time and iso_val)

    # 1. AI metadata tag check
    metadata_signal = 0.0
    if ai_tags_detected:
        metadata_signal = 0.95
        source_note = " (including C2PA Content Credentials)" if has_c2pa else ""
        checks.append({
            "name": "AI Generator Signature",
            "status": "fail",
            "detail": f"Detected AI metadata signature(s){source_note}: {', '.join(ai_tags_detected)}",
        })
    elif c2pa_verified_capture:
        checks.append({
            "name": "AI Generator Signature",
            "status": "pass",
            "detail": "C2PA Content Credentials indicate digital camera capture with no AI generator tags",
        })
    elif editing_software_detected:
        checks.append({
            "name": "AI Generator Signature",
            "status": "info",
            "detail": f"No AI generator tags found; edited with {', '.join(editing_software_detected)}",
        })
    else:
        checks.append({
            "name": "AI Generator Signature",
            "status": "pass",
            "detail": "No AI generator tags found in EXIF, XMP, or PNG chunks",
        })

    # 2. Camera EXIF & resolution plausibility check
    orig_w, orig_h = original_size
    resolution_flag = None
    if (orig_w, orig_h) in AI_TYPICAL_DIMENSIONS:
        if has_camera_exif and not editing_software_detected:
            resolution_flag = f"AI-typical latent dimensions ({orig_w}×{orig_h}) despite camera EXIF"
            metadata_signal = max(metadata_signal, 0.45)
            checks.append({
                "name": "Camera & Resolution Plausibility",
                "status": "warn",
                "detail": resolution_flag,
            })
        elif not has_camera_exif:
            resolution_flag = f"Common AI output dimensions ({orig_w}×{orig_h}) with no camera EXIF"
            metadata_signal = max(metadata_signal, 0.25)
            checks.append({
                "name": "Camera & Resolution Plausibility",
                "status": "warn",
                "detail": resolution_flag,
            })

    # Check impossible EXIF values / timestamp / Make-Software contradiction
    exif_contradiction = False
    if has_exif:
        if (f_number is not None and f_number <= 0) or (iso_val is not None and iso_val <= 0) or (exposure_time is not None and exposure_time <= 0):
            exif_contradiction = True
            metadata_signal = max(metadata_signal, 0.65)
            checks.append({
                "name": "Optical Parameter Sanity",
                "status": "fail",
                "detail": "EXIF contains physically impossible optical parameters (zero/negative f-number, ISO, or shutter)",
            })
        if camera_make.lower() == "apple" and any(k in software.lower() for k in ("android", "mediatek", "miui", "hyperos")):
            exif_contradiction = True
            metadata_signal = max(metadata_signal, 0.70)
            checks.append({
                "name": "Hardware / Software Match",
                "status": "fail",
                "detail": f"Camera Make '{camera_make}' contradicts Software '{software}'",
            })
        if date_time_original:
            m_year = re.match(r"^(\d{4})[:\-]", date_time_original)
            if m_year and int(m_year.group(1)) > datetime.now().year + 1:
                exif_contradiction = True
                metadata_signal = max(metadata_signal, 0.55)
                checks.append({
                    "name": "Capture Timestamp",
                    "status": "fail",
                    "detail": f"EXIF capture date '{date_time_original}' is in the future",
                })

    if not resolution_flag and not exif_contradiction:
        if has_camera_exif:
            cam_label = camera_model if camera_model.lower().startswith(camera_make.lower()) and camera_make else f"{camera_make} {camera_model}".strip()
            checks.append({
                "name": "Camera & Resolution Plausibility",
                "status": "pass",
                "detail": f"Camera metadata ({cam_label or 'Hardware'}) matches {orig_w}×{orig_h} frame",
            })
        else:
            checks.append({
                "name": "Camera & Resolution Plausibility",
                "status": "info",
                "detail": f"No hardware camera EXIF embedded ({orig_w}×{orig_h}); common after social-media or PNG export",
            })

    # 3. Cactus Mirage visual-vs-EXIF consistency check
    mirage_available = False
    mirage_capture_type = None
    mirage_capture_confidence = None
    mirage_scene = {}
    mirage_description = None
    mirage_signal = 0.0

    mean_lum = float(np.mean(np.array(image, dtype=np.float32) / 255.0))

    try:
        with contextlib.redirect_stdout(sys.stderr):
            vision = LocalMirage()
            desc = vision.describe(image_path)
            ext = vision.extract(
                image_path,
                {"capture_type": {"enum": ["photograph", "document", "screen", "graphic"]}},
            )
        mirage_available = True
        raw_scene = desc.get("scene") if isinstance(desc, dict) else {}
        if isinstance(raw_scene, dict):
            mirage_scene = {str(k): str(v) for k, v in raw_scene.items() if v is not None}

        form = ext.get("form", {}) if isinstance(ext, dict) else {}
        ct_field = form.get("capture_type", {}) if isinstance(form, dict) else {}
        if isinstance(ct_field, dict):
            ct_val = ct_field.get("value")
            probs = ct_field.get("probabilities", {})
            if isinstance(ct_val, str) and ct_val != "-":
                mirage_capture_type = ct_val
                p = probs.get(ct_val) if isinstance(probs, dict) else None
                mirage_capture_confidence = round(float(p), 3) if isinstance(p, (int, float)) else None
            elif isinstance(probs, dict):
                cands = [(k, float(v)) for k, v in probs.items() if k != "-" and isinstance(v, (int, float))]
                if cands:
                    best_k, best_p = max(cands, key=lambda x: x[1])
                    if best_p >= 0.25:
                        mirage_capture_type = best_k
                        mirage_capture_confidence = round(best_p, 3)

        scene_bits = [f"{k}: {v}" for k, v in list(mirage_scene.items())[:4]]
        objs = [o.get("name") for o in (desc.get("objects") or [])[:4] if isinstance(o, dict) and o.get("name")]
        desc_parts = []
        if scene_bits:
            desc_parts.append(", ".join(scene_bits))
        if objs:
            desc_parts.append(f"elements: {', '.join(objs)}")
        mirage_description = " | ".join(desc_parts) if desc_parts else "Visual inspection completed"

        # Lighting vs EXIF EV_100 check
        lighting_text = " ".join([
            mirage_scene.get("lighting", ""),
            mirage_scene.get("time_of_day", ""),
            mirage_scene.get("weather", ""),
        ]).lower()
        setting_text = mirage_scene.get("setting", "").lower()

        is_visual_dark = any(w in lighting_text for w in ("night", "dark", "dim"))
        is_indoor = any(w in f"{setting_text} {lighting_text}" for w in ("indoor", "room", "office", "kitchen", "bedroom", "studio", "screen", "display", "interior"))
        is_outdoor_daylight = (
            any(w in lighting_text for w in ("daylight", "sunny", "sunlight", "midday", "afternoon"))
            or mirage_scene.get("time_of_day", "").strip().lower() in ("day", "daytime")
        ) and not is_indoor and not is_visual_dark

        if ev_100 is not None:
            if is_visual_dark and mean_lum < 0.38 and ev_100 >= 12.0:
                mirage_signal = max(mirage_signal, 0.55)
                checks.append({
                    "name": "Lighting vs EXIF Exposure",
                    "status": "fail",
                    "detail": f"Scene appears dark/night ({mirage_scene.get('lighting') or mirage_scene.get('time_of_day')}), contradicting bright-daylight EXIF (EV₁₀₀ {ev_100})",
                })
            elif is_outdoor_daylight and mean_lum > 0.55 and ev_100 <= 1.0:
                mirage_signal = max(mirage_signal, 0.55)
                checks.append({
                    "name": "Lighting vs EXIF Exposure",
                    "status": "fail",
                    "detail": f"Scene appears bright outdoor daylight ({mirage_scene.get('time_of_day') or mirage_scene.get('lighting')}), contradicting extreme low-light EXIF (EV₁₀₀ {ev_100})",
                })
            else:
                checks.append({
                    "name": "Lighting vs EXIF Exposure",
                    "status": "pass",
                    "detail": f"EXIF exposure ({exposure_summary}, EV₁₀₀ {ev_100}) is plausible for observed lighting",
                })
        elif has_exposure_exif:
            checks.append({
                "name": "Lighting vs EXIF Exposure",
                "status": "info",
                "detail": f"Observed exposure {exposure_summary}",
            })

        # Flash vs distant outdoor scene check
        if flash_val is not None and (flash_val & 1) == 1:
            setting_text = mirage_scene.get("setting", "").lower()
            if any(w in setting_text for w in ("mountain", "landscape", "sky", "lake", "ocean", "cityscape")):
                mirage_signal = max(mirage_signal, 0.35)
                checks.append({
                    "name": "Flash vs Scene Distance",
                    "status": "warn",
                    "detail": f"EXIF reports Flash fired on a distant outdoor '{setting_text}' scene",
                })

        # Visual medium vs hardware EXIF check
        style_text = " ".join([
            mirage_scene.get("style", ""),
            str(desc.get("reasoning", "")) if isinstance(desc, dict) else "",
        ]).lower()
        non_photo_style = any(
            kw in style_text
            for kw in ("illustration", "digital art", "anime", "cartoon", "3d render", "cgi", "bar chart", "not a photograph")
        )
        strong_graphic = (mirage_capture_type == "graphic" and (mirage_capture_confidence or 0) >= 0.50)

        if (strong_graphic or non_photo_style) and has_camera_exif:
            mirage_signal = max(mirage_signal, 0.65)
            checks.append({
                "name": "Visual Medium vs Camera EXIF",
                "status": "fail",
                "detail": "EXIF claims a physical camera, but Cactus Mirage classifies the visual content as non-photographic/synthetic",
            })
        elif strong_graphic or non_photo_style:
            mirage_signal = max(mirage_signal, 0.25)
            checks.append({
                "name": "Visual Medium Assessment",
                "status": "warn",
                "detail": "Cactus Mirage detects graphic/illustrative styling with no camera EXIF",
            })
        else:
            checks.append({
                "name": "Visual Medium Assessment",
                "status": "pass",
                "detail": f"Visual inspection consistent with natural capture ({mirage_capture_type or 'scene analyzed'})",
            })
    except Exception as exc:
        checks.append({
            "name": "Cactus Mirage Visual Check",
            "status": "info",
            "detail": f"Visual consistency model unavailable ({type(exc).__name__})",
        })

    consistency_score = float(np.clip(max(metadata_signal, mirage_signal), 0.0, 1.0))

    return {
        "has_exif": has_exif,
        "has_camera_exif": has_camera_exif,
        "has_c2pa": has_c2pa,
        "c2pa_verified_capture": c2pa_verified_capture,
        "camera_make": camera_make or None,
        "camera_model": camera_model or None,
        "software": software or None,
        "date_time_original": date_time_original or None,
        "exposure_summary": exposure_summary or None,
        "ev_100": ev_100,
        "ai_tags_detected": ai_tags_detected,
        "editing_software_detected": editing_software_detected,
        "resolution_flag": resolution_flag,
        "mirage_available": mirage_available,
        "mirage_capture_type": mirage_capture_type,
        "mirage_capture_confidence": mirage_capture_confidence,
        "mirage_scene": mirage_scene,
        "mirage_description": mirage_description,
        "checks": checks,
        "consistency_score": consistency_score,
        "metadata_signal": float(metadata_signal),
        "mirage_signal": float(mirage_signal),
    }


def compute_overall_score(
    freq: dict,
    ela: dict,
    noise: dict,
    jpeg: dict,
    color: dict,
    metadata_consistency: dict | None = None,
) -> dict:
    """Compute calibrated AI/manipulation probability score combining signal forensics, EXIF tags, and Mirage."""

    # Frequency signals
    radial_peaks = freq.get('num_suspicious_peaks', 0)
    spikes_2d = freq.get('num_2d_spikes', 0)
    freq_peaks_score = min((radial_peaks + min(spikes_2d, 6) * 0.5) / 4.0, 1.0)
    hf_lf_ratio = freq.get('hf_lf_ratio', 0.0)
    hf_excess_score = float(np.clip((hf_lf_ratio - 0.70) / 0.30, 0.0, 1.0))

    # ELA signals
    ela_score = min(ela.get('suspicious_regions', 0) / 6.0, 1.0)
    ela_mean_score = float(np.clip((ela.get('mean_error', 0) - 0.03) / 0.07, 0.0, 1.0))

    # Noise signals
    noise_inconsistency = 1.0 - noise.get('noise_consistency_score', 1.0)
    noise_anomalies = min(len(noise.get('anomalous_blocks', [])) / 6.0, 1.0)

    # JPEG signals
    jpeg_score = jpeg.get('double_compression_score', 0.0)
    benford_score = float(np.clip((jpeg.get('benford_deviation', 0) - 0.45) / 0.50, 0.0, 1.0))

    # Color signals
    sat_var_score = float(np.clip((color.get('saturation_std', 0) - 0.28) / 0.20, 0.0, 1.0))

    # EXIF & Mirage visual consistency signals
    meta_info = metadata_consistency or {}
    ai_tag_score = 1.0 if meta_info.get('ai_tags_detected') else meta_info.get('metadata_signal', 0.0)
    mirage_consistency_score = meta_info.get('mirage_signal', 0.0)

    # Weighted combination
    weights = {
        'ai_metadata': 0.12,
        'exif_mirage_consistency': 0.13,
        'freq_peaks': 0.20,
        'hf_excess': 0.12,
        'ela_regions': 0.15,
        'ela_mean': 0.03,
        'noise_inconsistency': 0.12,
        'noise_anomalies': 0.07,
        'jpeg_double_comp': 0.03,
        'benford': 0.02,
        'saturation_var': 0.01,
    }

    scores = {
        'ai_metadata': float(ai_tag_score),
        'exif_mirage_consistency': float(mirage_consistency_score),
        'freq_peaks': freq_peaks_score,
        'hf_excess': hf_excess_score,
        'ela_regions': ela_score,
        'ela_mean': ela_mean_score,
        'noise_inconsistency': noise_inconsistency,
        'noise_anomalies': noise_anomalies,
        'jpeg_double_comp': jpeg_score,
        'benford': benford_score,
        'saturation_var': sat_var_score,
    }

    weighted_sum = sum(weights[k] * scores[k] for k in weights)
    strongest_signal = max(freq_peaks_score, ela_score, noise_anomalies)
    strongest_primary = max(strongest_signal, mirage_consistency_score)

    if meta_info.get('ai_tags_detected'):
        # Explicit AI generator tag in metadata is decisive
        ai_probability = max(0.88, 0.50 * weighted_sum + 0.50)
    elif mirage_consistency_score >= 0.65 or (
        mirage_consistency_score >= 0.55
        and (meta_info.get('metadata_signal', 0.0) >= 0.45 or strongest_signal >= 0.50)
    ):
        ai_probability = max(weighted_sum, 0.65)
    elif strongest_primary > 0.7:
        ai_probability = 0.80 * weighted_sum + 0.20 * strongest_primary
    else:
        ai_probability = weighted_sum

    ai_probability = float(np.clip(ai_probability, 0.0, 1.0))

    # Provenance presence (hardware camera EXIF or C2PA digitalCapture)
    has_provenance = bool(meta_info.get('has_camera_exif') or meta_info.get('c2pa_verified_capture'))

    # Verdict
    if ai_probability > 0.6:
        verdict = "Likely AI-generated"
    elif ai_probability > 0.3:
        verdict = "Possibly AI-generated"
    elif has_provenance:
        verdict = "Likely Natural"
    else:
        verdict = "Inconclusive (No Camera EXIF)"

    # Confidence reflects signal consensus toward the verdict
    if meta_info.get('ai_tags_detected'):
        confidence = 0.95
    elif ai_probability <= 0.3:
        agreement = sum(1 for v in scores.values() if v < 0.3) / len(scores)
        if has_provenance:
            confidence = float(np.clip(0.5 + 0.45 * agreement - ai_probability * 0.4, 0.35, 0.95))
        else:
            # Without camera EXIF or C2PA capture provenance, low signal scores cannot confirm natural capture
            confidence = float(np.clip(0.25 + 0.20 * agreement - ai_probability * 0.3, 0.20, 0.45))
    elif ai_probability > 0.6:
        agreement = sum(1 for v in scores.values() if v > 0.45) / len(scores)
        confidence = float(np.clip(0.5 + 0.45 * agreement, 0.45, 0.95))
    else:
        confidence = float(np.clip(0.35 + abs(ai_probability - 0.45), 0.35, 0.70))

    contributing_factors = [
        {"factor": k, "score": v, "weight": weights[k], "contribution": weights[k] * v}
        for k, v in scores.items()
    ]
    contributing_factors.sort(key=lambda x: x['contribution'], reverse=True)

    return {
        "ai_probability": ai_probability,
        "verdict": verdict,
        "confidence": confidence,
        "contributing_factors": contributing_factors[:5],
        "all_scores": scores,
    }


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: forensic_analysis.py <image_path>"}))
        sys.exit(1)
    
    image_path = sys.argv[1]
    
    try:
        # Load and optimize
        image, original_size = load_image_optimized(image_path, max_dim=512)
        
        # Run analyses
        freq = analyze_frequency(image)
        ela = analyze_ela(image)
        noise = analyze_noise(image)
        jpeg = analyze_jpeg_artifacts(image_path)
        color = analyze_color(image)
        phash = compute_phash(image_path)
        dhash = compute_dhash(image_path)
        metadata_consistency = analyze_metadata_and_consistency(image_path, image, original_size)
        
        # Overall score
        overall = compute_overall_score(freq, ela, noise, jpeg, color, metadata_consistency)
        
        # Compile results
        result = {
            "overall": overall,
            "frequency": freq,
            "ela": ela,
            "noise": noise,
            "jpeg": jpeg,
            "color": color,
            "perceptual_hash": {
                "phash": phash,
                "dhash": dhash,
            },
            "metadata_consistency": metadata_consistency,
            "original_dimensions": original_size,
            "analysis_dimensions": image.size,
        }
        
        # Convert numpy types and guarantee strict JSON compliance
        result = numpy_to_python(result)
        print(json.dumps(result, allow_nan=False))
        
    except Exception as e:
        import traceback
        print(json.dumps({"error": str(e), "traceback": traceback.format_exc()}), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()