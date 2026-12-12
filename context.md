# Veriproof — Media Provenance Protocol

## Project Overview

A Next.js 16 + React 19 application for image verification with two distinct flows:
1. **AI / Deepfake Detection** — Local forensic analysis (no external APIs)
2. **Blockchain Verification** — SHA-256 + Polygon Amoy smart contract lookup

**Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS, Recharts, Wagmi/Viem, Python (NumPy, SciPy, Pillow)

---

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Landing page |
| `/verify` | Verification portal (landing with two cards) |
| `/verify/ai-detection` | AI forensic analysis page |
| `/verify/blockchain` | Blockchain verification page |
| `/api/forensic` | POST endpoint → runs `scripts/forensic_analysis.py` |
| `/api/pinata` | IPFS upload (placeholder creds) |
| `/api/analyze` | Legacy endpoint |

---

## Forensic Analysis Pipeline

### Python Script: `scripts/forensic_analysis.py`

**Performance:** ~1.6s (optimized from ~107s via `find_objects`, larger stride, DCT pHash, downsampling)

**5 Detection Methods + Perceptual Hashing:**

| Method | Weight | What It Detects |
|--------|--------|-----------------|
| Frequency peaks (FFT) | 0.20 | GAN periodic artifacts |
| High-frequency energy | 0.15 | Synthetic texture excess |
| Noise inconsistency (PRNU) | 0.15 | Inconsistent sensor noise |
| ELA (Error Level Analysis) | 0.15 | Re-compression / manipulation |
| JPEG double compression (Benford) | 0.05 | Re-saving artifacts |
| Saturation variance | 0.03 | Color space anomalies |
| Channel correlation | 0.02 | Unnatural RGB relationships |

**Perceptual Hashing:**
- **pHash** (DCT-based): 64-bit, robust to resize/compression/color changes
- **dHash** (gradient-based): 64-bit, faster, sensitive to structure changes
- Hamming distance ≤ 5 = near-duplicate; ≤ 10 = similar; > 20 = different

**API Response:** `{ success: true, analysis: ForensicAnalysis }`

---

## Key Components

### `src/components/FileDropZone.tsx`
Reusable file upload with:
- Drag & drop (visual feedback)
- Paste support (Ctrl+V)
- Click to browse
- File validation (50MB, `image/*`)
- Keyboard accessible (Enter/Space)
- Preview + replace/remove
- **Important:** Children rendered as-is (not wrapped in button) to avoid nested `<button>` hydration errors

### `src/components/ForensicAnalysisSection.tsx`
Renders all forensic charts + spatial overlays:
- RadialProfileChart (FFT + peak markers)
- FrequencyEnergyChart (Low/Mid/High bands)
- BenfordChart (DCT coefficient distribution)
- NoiseConsistencyChart (block std deviation + mean line)
- HistogramChart (color/hue/saturation)
- ScoreGauge (per-signal probability)
- ELA overlay, Noise anomaly blocks, Frequency hotspots (toggleable legend)

### `src/components/ForensicCharts.tsx`
Recharts components with dark theme (`#0f0f10` bg, `#ededed` text, `#e5484d`/`#4cc38a` accents)

### `src/components/ForensicOverlay.tsx`
SVG overlay for spatial detection boxes on image preview

### `src/app/api/forensic/route.ts`
Multipart form → saves temp file → spawns Python → returns JSON → cleans up

---

## Blockchain Verification

**Contract:** `0x7F22b7d488914B02c01F54c33D62D2409540b641` (Polygon Amoy, chainId 80002)

**ABI:** `src/utils/contractAbi.json` — `getMedia(bytes32) → (address, string, uint256, string, bool)`

**Flow:**
1. User uploads image → SHA-256 computed client-side (Web Crypto API)
2. Query contract via `publicClient.readContract`
3. If `exists: true` → fetch IPFS metadata from `gateway.pinata.cloud/ipfs/{CID}/metadata.json`
4. Extract EXIF (ExifReader): camera, exposure, GPS, timestamp
5. Local mock ledger (`localStorage`) for offline demo

**Key utils:**
- `src/utils/hashHelper.ts` — SHA-256, EXIF extraction, IPFS metadata types
- `src/utils/web3Config.ts` — Wagmi config, contract config, local ledger, `OnChainRecord` interface

---

## TypeScript Types

**`src/utils/forensicTypes.ts`** — All forensic interfaces:
- `ELAResult`, `FrequencyResult`, `NoiseResult`, `JPEGResult`, `ColorResult`
- `ColorResult` uses `saturation_mean` (not `mean_saturation`) — matches Python output
- `PerceptualHashResult`, `OverallResult`, `ForensicAnalysis`
- `analyzeImageForensically(file: File): Promise<ForensicAnalysis>`

---

## Known Issues / Blockers

| Issue | Status |
|-------|--------|
| Pinata credentials are placeholders | IPFS uploads fail — add real keys to `.env.local` |
| Mirage model bundled locally | Stored in `model_mirage/` (`mirage.cact` + `bin/<platform>/libcactus.*`), no `pip install cactus` needed |
| Wallet connection on blockchain page | `ConnectWallet` component integrated in header and `/verify/blockchain` |
| Local ledger only | Demo only; no persistence across devices |

---

## Development Commands

```bash
# Start dev server (Turbopack)
npm run dev

# Production build
npm run build

# Type check only
npx tsc --noEmit

# Test forensic API
curl -X POST -F "file=@/tmp/test_image.jpg" http://localhost:3000/api/forensic

# Python script directly
python3 scripts/forensic_analysis.py /tmp/test_image.jpg
```

---

## Environment Variables (`.env.local`)

```env
NEXT_PUBLIC_CONTRACT_ADDRESS=0x7F22b7d488914B02c01F54c33D62D2409540b641
NEXT_PUBLIC_GATEWAY_URL=gateway.pinata.cloud
PINATA_JWT=your_pinata_jwt_here
PINATA_GATEWAY=your_gateway.mypinata.cloud
```

---

## File Structure Highlights

```
src/
├── app/
│   ├── verify/
│   │   ├── page.tsx                 # Landing with two cards
│   │   ├── ai-detection/page.tsx    # Forensic analysis page
│   │   └── blockchain/page.tsx      # Blockchain verification page
│   └── api/forensic/route.ts        # Python bridge
├── components/
│   ├── FileDropZone.tsx             # Reusable upload
│   ├── ForensicAnalysisSection.tsx  # Charts + overlays
│   ├── ForensicCharts.tsx           # Recharts components
│   ├── ForensicOverlay.tsx          # SVG spatial overlays
│   ├── ConnectWallet.tsx            # Wagmi connector
│   └── Providers.tsx                # Wagmi/React Query providers
├── utils/
│   ├── forensicTypes.ts             # All TS interfaces
│   ├── hashHelper.ts                # SHA-256, EXIF, IPFS types
│   ├── web3Config.ts                # Wagmi, contract, local ledger
│   └── contractAbi.json             # MediaRegistry ABI
scripts/
└── forensic_analysis.py             # Core detection logic
```

---

## Testing Checklist

- [ ] `/verify` loads with two navigation cards
- [ ] `/verify/ai-detection` — drag/drop/paste/click all select file
- [ ] "Run Analysis" button appears after selection
- [ ] Charts render: FFT, Energy, Benford, Noise, Histograms, Gauges
- [ ] Spatial overlays toggle (ELA/Noise/Freq) on image preview
- [ ] Perceptual hashes display (pHash/dHash hex)
- [ ] `/verify/blockchain` — upload → SHA-256 → on-chain lookup → EXIF
- [ ] Local ledger records persist in localStorage
- [ ] API returns `ai_probability` and `verdict` in ~1.6s

---

## Recent Fixes (Session Summary)

1. **Split verification into 3 pages** — `/verify`, `/verify/ai-detection`, `/verify/blockchain`
2. **Created `FileDropZone`** — unified upload with drag/paste/click/keyboard
3. **Optimized Python** — 67x speedup (107s → 1.6s)
4. **Fixed TypeScript errors** — contractResult tuple typing, null checks, Recharts props, interface mismatches
5. **Fixed nested `<button>` hydration error** — FileDropZone no longer wraps children in button
6. **Fixed `color.mean_saturation` → `color.saturation_mean`** — matches Python output
7. **Fixed `localLedger.get` → `localLedger.getRecord`**
8. **Fixed `href={string|null}` → `href={...??undefined}`**
9. **Fixed `gpsLatitude` → `latitude`** (ParsedExif interface)
10. **Added missing `AlertTriangle` import**