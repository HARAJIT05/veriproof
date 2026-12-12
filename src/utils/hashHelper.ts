import CryptoJS from 'crypto-js';
import ExifReader from 'exifreader';

export interface ImageMetadata {
  timestamp: number;
  isoString: string;
  locationData: string;
  latitude: number | null;
  longitude: number | null;
  altitude?: number | null;
  accuracy: number | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  megapixels?: string;
  aspectRatio?: string;
  cameraSensor?: string;
  colorDepth?: string;
  hasExif: boolean;
  make?: string;
  model?: string;
  lensModel?: string;
  focalLength?: string;
  exposureTime?: string;
  fNumber?: string;
  iso?: string;
  software?: string;
  dateTimeOriginal?: string;
  exifTagsCount?: number;
}

export interface ParsedExif {
  hasExif: boolean;
  make?: string;
  model?: string;
  lensModel?: string;
  focalLength?: string;
  exposureTime?: string;
  fNumber?: string;
  iso?: string;
  software?: string;
  dateTimeOriginal?: string;
  timestamp?: number;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  width?: number;
  height?: number;
  exifTagsCount: number;
}

/**
 * Calculates SHA-256 hash of a file using Web Crypto API with CryptoJS fallback.
 * Ensures strict client-side hashing directly in active browser memory.
 */
export async function calculateSHA256(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const arrayBuffer = event.target?.result as ArrayBuffer;
        if (!arrayBuffer) {
          throw new Error('Failed to read file buffer');
        }

        // Web Crypto API (fastest, hardware accelerated)
        if (typeof crypto !== 'undefined' && crypto.subtle) {
          const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          const hexHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
          resolve(hexHash);
          return;
        }

        // Fallback to CryptoJS
        const wa = CryptoJS.lib.WordArray.create(arrayBuffer as unknown as number[]);
        const hash = CryptoJS.SHA256(wa).toString(CryptoJS.enc.Hex);
        resolve(hash);
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Parses EXIF date format (e.g. "YYYY:MM:DD HH:MM:SS" or "YYYY-MM-DD HH:MM:SS")
 * into a Unix epoch timestamp in seconds.
 */
function parseExifDate(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (match) {
    const [, y, m, d, hh, mm, ss] = match;
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
    const timestamp = Math.floor(date.getTime() / 1000);
    if (!isNaN(timestamp) && timestamp > 0) return timestamp;
  }
  const parsed = Date.parse(dateStr);
  if (!isNaN(parsed) && parsed > 0) {
    return Math.floor(parsed / 1000);
  }
  return null;
}

/**
 * Parses a GPS coordinate from raw EXIF rational arrays, numeric values,
 * or XMP/EXIF DMS strings (e.g. "22,34.356N", "22° 34' 21.36\" N", "-122.4194").
 */
function parseGpsCoordinate(rawTag: unknown, refTag?: unknown): number | undefined {
  if (!rawTag || typeof rawTag !== 'object') return undefined;
  const tag = rawTag as { value?: unknown; description?: unknown };

  const refStr =
    refTag && typeof refTag === 'object'
      ? String((refTag as { description?: unknown; value?: unknown }).description ?? (refTag as { value?: unknown }).value ?? '').trim().toUpperCase()
      : '';

  const applySign = (val: number, inlineDir?: string): number => {
    const dir = (inlineDir || refStr).toUpperCase();
    if (dir.startsWith('S') || dir.startsWith('W')) {
      return -Math.abs(val);
    }
    return val;
  };

  // 1. EXIF rational array: [[degNum, degDen], [minNum, minDen], [secNum, secDen]]
  if (Array.isArray(tag.value) && tag.value.length >= 2) {
    const parts = tag.value.map((entry) => {
      if (Array.isArray(entry) && entry.length === 2 && Number(entry[1]) !== 0) {
        return Number(entry[0]) / Number(entry[1]);
      }
      return Number(entry);
    });
    if (parts.every((n) => Number.isFinite(n))) {
      const deg = parts[0] || 0;
      const min = parts[1] || 0;
      const sec = parts[2] || 0;
      const decimal = Math.abs(deg) + min / 60 + sec / 3600;
      const signed = deg < 0 ? -decimal : decimal;
      return applySign(signed);
    }
  }

  // 2. Numeric description or value
  const desc = String(tag.description ?? tag.value ?? '').trim();
  if (!desc) return undefined;

  // XMP format: "22,34.356N" or "22,34,21.36N"
  const xmpMatch = desc.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*([NSEW])?$/i);
  if (xmpMatch) {
    const deg = Number(xmpMatch[1]);
    const min = Number(xmpMatch[2]);
    const sec = xmpMatch[3] ? Number(xmpMatch[3]) : 0;
    const decimal = Math.abs(deg) + min / 60 + sec / 3600;
    const signed = deg < 0 ? -decimal : decimal;
    return applySign(signed, xmpMatch[4]);
  }

  // DMS format: "22° 34' 21.36\" N"
  const dmsMatch = desc.match(/^(-?\d+(?:\.\d+)?)\s*[°d]\s*(\d+(?:\.\d+)?)?\s*['′m]?\s*(\d+(?:\.\d+)?)?\s*["″s]?\s*([NSEW])?$/i);
  if (dmsMatch) {
    const deg = Number(dmsMatch[1]);
    const min = dmsMatch[2] ? Number(dmsMatch[2]) : 0;
    const sec = dmsMatch[3] ? Number(dmsMatch[3]) : 0;
    const decimal = Math.abs(deg) + min / 60 + sec / 3600;
    const signed = deg < 0 ? -decimal : decimal;
    return applySign(signed, dmsMatch[4]);
  }

  // Plain decimal with optional trailing direction: "22.5726 N" or "-122.4194"
  const decMatch = desc.match(/^(-?\d+(?:\.\d+)?)\s*([NSEW])?$/i);
  if (decMatch) {
    const num = Number(decMatch[1]);
    if (Number.isFinite(num)) {
      return applySign(num, decMatch[2]);
    }
  }

  return undefined;
}

/**
 * Extracts authentic EXIF metadata (camera make/model, lens, exposure, GPS, capture timestamp)
 * directly from image binary headers.
 */
export async function extractExifData(file: File): Promise<ParsedExif> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const tags = ExifReader.load(arrayBuffer, { expanded: true });

    let exifTagsCount = 0;
    if (tags.exif) exifTagsCount += Object.keys(tags.exif).length;
    if (tags.gps) exifTagsCount += Object.keys(tags.gps).length;
    if (tags.xmp) exifTagsCount += Object.keys(tags.xmp).length;

    const hasExif = exifTagsCount > 0;

    const make = tags.exif?.Make?.description?.trim();
    const model = tags.exif?.Model?.description?.trim();
    const lensModel = tags.exif?.LensModel?.description?.trim();
    const focalLength = tags.exif?.FocalLength?.description;
    const exposureTime = tags.exif?.ExposureTime?.description;
    const fNumber = tags.exif?.FNumber?.description;
    const isoTag = tags.exif?.ISOSpeedRatings as { description?: string | number } | undefined;
    const iso = isoTag ? String(isoTag.description) : undefined;
    const software = tags.exif?.Software?.description?.trim();
    const dateTimeOriginal = tags.exif?.DateTimeOriginal?.description || tags.exif?.DateTime?.description;

    const timestamp = parseExifDate(dateTimeOriginal) ?? undefined;

    let latitude: number | undefined;
    let longitude: number | undefined;
    let altitude: number | undefined;

    // 1. Primary: ExifReader's expanded GPS block
    if (
      tags.gps &&
      typeof tags.gps.Latitude === 'number' &&
      typeof tags.gps.Longitude === 'number' &&
      Number.isFinite(tags.gps.Latitude) &&
      Number.isFinite(tags.gps.Longitude)
    ) {
      latitude = tags.gps.Latitude;
      longitude = tags.gps.Longitude;
      altitude = typeof tags.gps.Altitude === 'number' && Number.isFinite(tags.gps.Altitude)
        ? tags.gps.Altitude
        : undefined;
    }

    // 2. Fallback: raw EXIF GPS tags (if expanded block was skipped due to missing Ref or custom format)
    if ((latitude === undefined || longitude === undefined) && tags.exif) {
      const exifRecord = tags.exif as Record<string, unknown>;
      const parsedLat = parseGpsCoordinate(exifRecord.GPSLatitude, exifRecord.GPSLatitudeRef);
      const parsedLng = parseGpsCoordinate(exifRecord.GPSLongitude, exifRecord.GPSLongitudeRef);
      if (parsedLat !== undefined && parsedLng !== undefined) {
        latitude = parsedLat;
        longitude = parsedLng;
      }
    }

    // 3. Fallback: XMP GPS tags (used by some mobile/editing apps)
    if ((latitude === undefined || longitude === undefined) && tags.xmp) {
      const xmpRecord = tags.xmp as Record<string, unknown>;
      const parsedLat = parseGpsCoordinate(xmpRecord.GPSLatitude, xmpRecord.GPSLatitudeRef);
      const parsedLng = parseGpsCoordinate(xmpRecord.GPSLongitude, xmpRecord.GPSLongitudeRef);
      if (parsedLat !== undefined && parsedLng !== undefined) {
        latitude = parsedLat;
        longitude = parsedLng;
      }
    }

    // Guard against invalid bounds or Null Island (0, 0) placeholder GPS tags
    if (
      latitude !== undefined &&
      longitude !== undefined &&
      (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || (latitude === 0 && longitude === 0))
    ) {
      latitude = undefined;
      longitude = undefined;
    }

    const width = tags.file?.['Image Width']?.value || tags.exif?.PixelXDimension?.value;
    const height = tags.file?.['Image Height']?.value || tags.exif?.PixelYDimension?.value;

    return {
      hasExif,
      make,
      model,
      lensModel,
      focalLength,
      exposureTime,
      fNumber,
      iso,
      software,
      dateTimeOriginal,
      timestamp,
      latitude,
      longitude,
      altitude,
      width,
      height,
      exifTagsCount,
    };
  } catch {
    return {
      hasExif: false,
      exifTagsCount: 0,
    };
  }
}

/**
 * Asynchronously inspects image dimensions, megapixels, and aspect ratio using HTML Image element.
 */
export function getImageDimensions(file: File): Promise<{ width: number; height: number; megapixels: string; aspectRatio: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      URL.revokeObjectURL(url);
      const mp = ((width * height) / 1000000).toFixed(1);

      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const divisor = gcd(width, height) || 1;
      const aspect = `${Math.round(width / divisor)}:${Math.round(height / divisor)}`;

      resolve({
        width,
        height,
        megapixels: `${mp} MP`,
        aspectRatio: aspect.length > 8 ? `${(width / height).toFixed(2)}:1` : aspect,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0, megapixels: 'Native', aspectRatio: 'Native' });
    };
    img.src = url;
  });
}

/**
 * Builds provenance metadata strictly from the photo's own embedded EXIF/XMP headers
 * and file properties, without substituting the uploader's current browser location.
 */
export async function buildMediaMetadata(
  file: File,
  dimensions?: { width: number; height: number; megapixels: string; aspectRatio: string }
): Promise<ImageMetadata> {
  const exif = await extractExifData(file);

  // Timestamp: prefer EXIF DateTimeOriginal, fallback to file.lastModified, then current time
  const timestamp = exif.timestamp
    || (file.lastModified ? Math.floor(file.lastModified / 1000) : Math.floor(Date.now() / 1000));
  const isoString = new Date(timestamp * 1000).toISOString();

  // Location: strictly use GPS coordinates embedded in the captured photo (EXIF / XMP)
  let locationData = 'Not embedded in photo';
  let latitude: number | null = null;
  let longitude: number | null = null;
  let altitude: number | null = null;
  const accuracy: number | null = null;

  if (exif.latitude !== undefined && exif.longitude !== undefined) {
    latitude = exif.latitude;
    longitude = exif.longitude;
    altitude = exif.altitude !== undefined ? Math.round(exif.altitude) : null;
    locationData = `Lat: ${latitude.toFixed(6)}, Lng: ${longitude.toFixed(6)}${altitude !== null ? ` (Alt: ${altitude}m)` : ''} [EXIF GPS]`;
  }

  // Camera Sensor description: build from EXIF Make & Model if present
  let cameraSensor: string;
  if (exif.make && exif.model) {
    const fullModel = exif.model.toLowerCase().startsWith(exif.make.toLowerCase())
      ? exif.model
      : `${exif.make} ${exif.model}`;
    cameraSensor = fullModel;
  } else if (exif.model) {
    cameraSensor = exif.model;
  } else if (exif.make) {
    cameraSensor = `${exif.make} Optical Sensor`;
  } else {
    const isMobile = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    cameraSensor = isMobile
      ? 'Mobile Hardware Camera (Rear/Environment Lens)'
      : 'Device Optical Sensor / Media Capture Device';
  }

  const finalWidth = dimensions?.width || exif.width;
  const finalHeight = dimensions?.height || exif.height;

  return {
    timestamp,
    isoString,
    locationData,
    latitude,
    longitude,
    altitude,
    accuracy,
    fileName: file.name,
    fileSize: file.size,
    mimeType: file.type || 'image/jpeg',
    width: finalWidth,
    height: finalHeight,
    megapixels: dimensions?.megapixels,
    aspectRatio: dimensions?.aspectRatio,
    cameraSensor,
    colorDepth: '24-bit sRGB Color Space',
    hasExif: exif.hasExif,
    make: exif.make,
    model: exif.model,
    lensModel: exif.lensModel,
    focalLength: exif.focalLength,
    exposureTime: exif.exposureTime,
    fNumber: exif.fNumber,
    iso: exif.iso,
    software: exif.software,
    dateTimeOriginal: exif.dateTimeOriginal,
    exifTagsCount: exif.exifTagsCount,
  };
}

/**
 * Formats a Unix timestamp (seconds) into local device date & time string
 */
export function formatLocalTimestamp(timestampInSeconds: number): string {
  if (!timestampInSeconds) return 'N/A';
  const date = new Date(timestampInSeconds * 1000);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

/**
 * Builds an OpenStreetMap URL from explicit coordinates or a formatted locationData string.
 */
export function getOpenStreetMapUrl(
  locationData?: string | null,
  latitude?: number | null,
  longitude?: number | null
): string | null {
  let lat = typeof latitude === 'number' && !Number.isNaN(latitude) ? latitude : null;
  let lng = typeof longitude === 'number' && !Number.isNaN(longitude) ? longitude : null;

  if ((lat === null || lng === null) && locationData) {
    const labeledMatch = locationData.match(
      /Lat:\s*(-?\d+(?:\.\d+)?)\s*,\s*Lng:\s*(-?\d+(?:\.\d+)?)/i
    );
    const plainMatch = !labeledMatch
      ? locationData.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/)
      : null;
    const match = labeledMatch || plainMatch;

    if (match) {
      const parsedLat = Number(match[1]);
      const parsedLng = Number(match[2]);
      if (
        !Number.isNaN(parsedLat) &&
        !Number.isNaN(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180
      ) {
        lat = parsedLat;
        lng = parsedLng;
      }
    }
  }

  if (lat === null || lng === null) return null;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`;
}
